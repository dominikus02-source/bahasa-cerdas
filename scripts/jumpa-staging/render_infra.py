#!/usr/bin/env python3
"""Render isolated staging files only. Never invokes Docker, DNS, or deployment."""
from __future__ import annotations

import argparse
import ipaddress
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

from preflight import PRODUCTION_IPS, canonical_ip, read_json, validate

HERE = Path(__file__).resolve().parent
SETTINGS = {"node_ip", "bind_ip", "turn_bind_ip", "turn_tls_directory", "redis_image", "egress_image"}
SECRET_NAMES = ("JUMPA_QA_LIVEKIT_API_KEY", "JUMPA_QA_LIVEKIT_API_SECRET", "JUMPA_QA_REDIS_PASSWORD")


def private_path(path, *, existing=False):
    path = Path(path)
    if not path.is_absolute() or ".." in path.parts:
        raise ValueError("Use an absolute path without parent traversal")
    for part in (path, *path.parents):
        if part.is_symlink():
            raise ValueError("Symlinks are not accepted for rendered or TLS paths")
    if existing and not path.exists():
        raise ValueError("Required local path does not exist")
    return path


def approved_address(value, allowed):
    address = canonical_ip(value)
    parsed = ipaddress.ip_address(address)
    if (address in PRODUCTION_IPS or address not in allowed or parsed.is_unspecified
            or parsed.is_loopback or parsed.is_multicast or parsed.is_link_local):
        raise ValueError("Infra IP must be an explicit approved non-production staging address")
    return address


def pinned_image(value, repository):
    if not isinstance(value, str):
        raise ValueError("Image must be an explicit pinned image reference")
    allowed_repo = rf"(?:docker\.io/)?{re.escape(repository)}"
    if repository == "redis":
        allowed_repo = r"(?:docker\.io/library/)?redis"
    digest = rf"{allowed_repo}@sha256:[0-9a-f]{{64}}"
    version = rf"{allowed_repo}:v?[0-9]+\.[0-9]+\.[0-9]+(?:[-.][A-Za-z0-9]+)*"
    if re.fullmatch(digest, value) is None and re.fullmatch(version, value) is None:
        raise ValueError(f"{repository} needs a full version tag or verified sha256 digest; latest is forbidden")
    return value


def expand(value, variables):
    if isinstance(value, dict):
        return {expand(key, variables): expand(item, variables) for key, item in value.items()}
    if isinstance(value, list):
        return [expand(item, variables) for item in value]
    if isinstance(value, str) and value.startswith("__") and value.endswith("__"):
        if value not in variables:
            raise ValueError("Unknown infrastructure template placeholder")
        return variables[value]
    return value


def write_private(path, text):
    # Exclusive creation plus O_NOFOLLOW: no replacing secrets or following links.
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(path, flags, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
        handle.write(text)
        handle.flush()
        os.fsync(handle.fileno())
    os.chmod(path, 0o600)


def render_infrastructure(config, settings, output, *, environ=None):
    """Offline validation and local file creation; output must not already exist."""
    result = validate(config, execute=False)
    if result["status"] != "PLAN_VALID":
        raise ValueError("Offline staging preflight blocked: " + "; ".join(result.get("errors", [])))
    if not isinstance(settings, dict) or set(settings) != SETTINGS:
        raise ValueError("Infra settings must explicitly provide node_ip, bind_ip, turn_bind_ip, turn_tls_directory, redis_image, egress_image")
    environment_id = config["environment_id"]
    if re.fullmatch(r"[a-z0-9][a-z0-9_-]{2,59}", environment_id) is None:
        raise ValueError("Compose environment_id must be lowercase and at most 60 characters")
    allowed = {canonical_ip(x) for x in config.get("allowed_ips", [])}
    addresses = {key: approved_address(settings[key], allowed) for key in ("node_ip", "bind_ip", "turn_bind_ip")}
    turn = urlsplit(config["endpoints"]["turn"])
    tls_port = turn.port or 5349
    if tls_port in (3478, 7880, 7881, 7882, 17880) or 30000 <= tls_port <= 30999:
        raise ValueError("TURN TLS port conflicts with a fixed QA media port")
    if tls_port == 443 and addresses["turn_bind_ip"] == addresses["bind_ip"]:
        raise ValueError("TURN TLS on 443 requires a separate bind IP from the HTTPS media ingress")
    tls_dir = private_path(settings["turn_tls_directory"], existing=True)
    if not tls_dir.is_dir() or ":" in str(tls_dir):
        raise ValueError("TURN TLS must be a dedicated local directory")
    for filename in ("fullchain.pem", "privkey.pem"):
        file = private_path(tls_dir / filename, existing=True)
        if not file.is_file() or file.stat().st_size == 0:
            raise ValueError("TURN certificate and private key files must be present and nonempty")
    images = {key: pinned_image(settings[key], repo) for key, repo in
              (("redis_image", "redis"), ("egress_image", "livekit/egress"))}
    env = os.environ if environ is None else environ
    secrets = {}
    for name in SECRET_NAMES:
        value = env.get(name)
        minimum = 3 if name.endswith("API_KEY") else 32
        if not isinstance(value, str) or not minimum <= len(value) <= 256 or re.fullmatch(r"[A-Za-z0-9_-]+", value) is None:
            raise ValueError(f"{name} is required and must be a dedicated staging credential of at least {minimum} safe characters")
        secrets[name] = value
    out = private_path(output)
    if out.exists():
        raise ValueError("Output already exists; refusing to overwrite infrastructure or secret files")
    if not out.parent.is_dir():
        raise ValueError("Output parent directory must already exist")
    uid, gid = os.getuid(), os.getgid()
    bind = addresses["turn_bind_ip"]
    relay_bind = f"[{bind}]" if ":" in bind else bind
    variables = {
        "__PROJECT__": f"jumpa-qa-{environment_id}",
        "__CONTAINER_USER__": f"{uid}:{gid}",
        "__NODE_IP__": addresses["node_ip"], "__BIND_IP__": addresses["bind_ip"],
        "__TURN_BIND_IP__": addresses["turn_bind_ip"],
        "__TURN_TLS_PORT__": tls_port, "__TURN_TLS_PORT_TEXT__": str(tls_port),
        "__TURN_DOMAIN__": turn.hostname,
        "__TURN_TLS_MOUNT__": f"{tls_dir}:/etc/jumpa-qa/turn-tls:ro",
        "__TURN_RELAY_MAPPING__": f"{relay_bind}:30000-30999:30000-30999/udp",
        "__REDIS_DATA__": str(out / "state" / "redis"),
        "__EGRESS_OUTPUT__": str(out / "recordings"),
        "__REDIS_IMAGE__": images["redis_image"], "__EGRESS_IMAGE__": images["egress_image"],
        "__API_KEY__": secrets["JUMPA_QA_LIVEKIT_API_KEY"],
        "__API_SECRET__": secrets["JUMPA_QA_LIVEKIT_API_SECRET"],
        "__REDIS_PASSWORD__": secrets["JUMPA_QA_REDIS_PASSWORD"],
        "__LIVEKIT_WS_URL__": config["endpoints"]["livekit"],
    }
    rendered = {name: expand(read_json(HERE / "infra" / f"{name}.template.json"), variables)
                for name in ("compose", "livekit", "egress")}
    # Validate every input and expand every template before creating any output.
    out.mkdir(mode=0o700)
    for directory in ("runtime", "state", "state/redis", "recordings"):
        (out / directory).mkdir(mode=0o700)
    write_private(out / ".gitignore", "*\n!.gitignore\n")
    write_private(out / "compose.json", json.dumps(rendered["compose"], indent=2) + "\n")
    for name in ("livekit", "egress"):
        write_private(out / "runtime" / f"{name}.yaml", json.dumps(rendered[name], indent=2) + "\n")
    password = secrets["JUMPA_QA_REDIS_PASSWORD"]
    write_private(out / "runtime" / "redis.conf",
                  "bind 0.0.0.0\nport 6379\nprotected-mode yes\n"
                  f"requirepass {password}\nappendonly yes\ndir /data\n")
    receipt = {"status": "RENDERED_NOT_DEPLOYED", "environment_id": environment_id,
               "project": variables["__PROJECT__"], "network_contact": "none",
               "api_listener": "127.0.0.1:17880", "rtc_bind_ip": addresses["bind_ip"],
               "turn_bind_ip": addresses["turn_bind_ip"], "turn_tls_port": tls_port,
               "certificate_validation": "presence only; chain, expiry and hostname not verified",
               "services_provisioned": [], "docker_started": False,
               "external_requirements": ["Dedicated HTTPS/WSS reverse proxy to loopback API",
                                          "Separate app/auth/database/storage and mail sink",
                                          "Host firewall and WebRTC egress policy",
                                          "Verified image digests and valid TURN TLS certificate"]}
    write_private(out / "render-report.json", json.dumps(receipt, indent=2) + "\n")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--infra", type=Path, required=True, help="Operator-reviewed infra/settings.example.json copy")
    parser.add_argument("--output", type=Path, required=True, help="New absolute directory on the intended staging host")
    args = parser.parse_args()
    try:
        receipt = render_infrastructure(read_json(args.config), read_json(args.infra), args.output)
    except (OSError, ValueError, TypeError) as error:
        print(json.dumps({"status": "BLOCKED", "reason": str(error)}))
        return 2
    print(json.dumps(receipt, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
