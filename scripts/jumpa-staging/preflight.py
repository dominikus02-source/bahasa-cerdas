#!/usr/bin/env python3
"""Offline by default. Validate every staging dependency before any load starts."""
from __future__ import annotations

import argparse
import ipaddress
import json
import math
from pathlib import Path
import re
import socket
from urllib.parse import urlsplit

TARGETS = (50, 100, 150)
REQUIRED_ENDPOINTS = {"app", "livekit", "livekit_api", "auth", "storage", "database", "redis", "smtp", "turn"}
PRODUCTION_HOSTS = {"bahasacerdas.com", "www.bahasacerdas.com", "jumpa.bahasacerdas.com", "game.bahasacerdas.com", "finance.bahasacerdas.com", "publikasi.bahasacerdas.com", "bcbookstudio.bahasacerdas.com", "api.bahasacerdas.com", "auth.bahasacerdas.com", "storage.bahasacerdas.com", "supabase.bahasacerdas.com", "db.bahasacerdas.com", "redis.bahasacerdas.com"}
PRODUCTION_IPS = {"103.129.222.182", "103.146.202.77", "72.60.78.65"}
SAFE_ID = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{2,79}$")


def read_json(path):
    def unique_keys(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"duplicate JSON key: {key}")
            result[key] = value
        return result
    return json.loads(Path(path).read_text(), object_pairs_hook=unique_keys, parse_constant=lambda x: (_ for _ in ()).throw(ValueError(f"nonfinite JSON: {x}")))


def canonical_ip(address):
    """Treat IPv4-mapped IPv6 as the same destination as its IPv4 address."""
    if not isinstance(address, str) or not address or '%' in address:
        raise ValueError("IP must be an individual string address without a scope ID")
    parsed = ipaddress.ip_address(address)
    if isinstance(parsed, ipaddress.IPv6Address) and parsed.ipv4_mapped is not None:
        parsed = parsed.ipv4_mapped
    return str(parsed)


def canonical_host(host):
    if not isinstance(host, str) or not host:
        raise ValueError("host is required")
    normalized = host.lower().rstrip('.')
    try:
        return canonical_ip(normalized)
    except ValueError:
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?", normalized) or '..' in normalized:
            raise ValueError("invalid hostname")
        return normalized


def validate(config, *, execute=False, resolver=socket.getaddrinfo):
    """No DNS/HTTP in planning mode. Never read inherited LIVEKIT_* credentials."""
    errors, notes, resolved = [], [], {}
    if not isinstance(config, dict):
        return {"status": "BLOCKED", "errors": ["config must be an object"]}
    if config.get("environment") != "staging":
        errors.append("environment must be staging")
    if not isinstance(config.get("environment_id"), str) or not SAFE_ID.fullmatch(config["environment_id"]):
        errors.append("environment_id is required")
    endpoints = config.get("endpoints", {})
    if not isinstance(endpoints, dict):
        endpoints = {}
    if set(endpoints) != REQUIRED_ENDPOINTS:
        errors.append("endpoints must explicitly include app, livekit, livekit_api, auth, storage, database, redis, smtp, turn")
    allow_hosts = config.get("allowed_hosts", [])
    if not isinstance(allow_hosts, list) or not allow_hosts or any(not isinstance(x, str) for x in allow_hosts):
        errors.append("allowed_hosts must be a nonempty list")
        allow_hosts = []
    normalized_hosts = set()
    for host in allow_hosts:
        try:
            normalized_hosts.add(canonical_host(host))
        except ValueError:
            errors.append("allowed_hosts contains an invalid hostname")
    allow_hosts = normalized_hosts
    allowed_ips = set()
    configured_ips = config.get("allowed_ips", [])
    if not isinstance(configured_ips, list):
        errors.append("allowed_ips must be a list of individual IP strings")
        configured_ips = []
    for address in configured_ips:
        try:
            address = canonical_ip(address)
            if address in PRODUCTION_IPS:
                errors.append("known production IP in allowed_ips")
            allowed_ips.add(address)
        except (ValueError, TypeError):
            errors.append("allowed_ips must contain individual IPs, not CIDRs")
    if execute and not allowed_ips:
        errors.append("execution requires exact allowed_ips (including service and ICE/TURN addresses)")
    parsed_endpoints = {}
    for role, value in endpoints.items():
        try:
            if not isinstance(value, str) or not value or any(c.isspace() for c in value):
                raise ValueError()
            parsed = urlsplit(value)
            host = canonical_host(parsed.hostname or "")
            # Access .port in planning mode too, so invalid ports cannot produce
            # PLAN_VALID. An empty username still indicates URL credentials.
            port = parsed.port
            if parsed.username is not None or parsed.password is not None or parsed.query or parsed.fragment:
                raise ValueError()
            parsed_endpoints[role] = (host, port)
            if host in PRODUCTION_HOSTS or host in PRODUCTION_IPS or host not in allow_hosts:
                errors.append(f"{role}: target not allowed or is production")
            if parsed.scheme not in {"https", "wss", "postgresql", "redis", "rediss", "smtp", "turns"}:
                errors.append(f"{role}: unsupported/insecure scheme")
            expected_schemes = {"app": {"https"}, "livekit": {"wss"}, "livekit_api": {"https"}, "auth": {"https"}, "storage": {"https"}, "database": {"postgresql"}, "redis": {"redis", "rediss"}, "smtp": {"smtp"}, "turn": {"turns"}}
            if role in expected_schemes and parsed.scheme not in expected_schemes[role]:
                errors.append(f"{role}: incorrect scheme")
            if execute and (host.endswith((".invalid", ".example", ".test")) or host in {"localhost", "example.com"}):
                errors.append(f"{role}: placeholder is not executable")
        except (ValueError, TypeError, OSError):
            errors.append(f"{role}: invalid or unresolved endpoint (omit credentials)")
    if 'livekit' in parsed_endpoints and 'livekit_api' in parsed_endpoints:
        if parsed_endpoints['livekit'][0] != parsed_endpoints['livekit_api'][0]:
            errors.append("livekit and livekit_api must identify the same isolated host")
    assertions = config.get("isolation", {})
    if not isinstance(assertions, dict):
        errors.append("isolation must be an object")
        assertions = {}
    for key in ("dedicated_hosts", "separate_credentials", "empty_test_database", "separate_auth_storage", "mail_sink_only", "egress_firewall_installed"):
        if assertions.get(key) is not True:
            errors.append(f"isolation.{key} must be verified before execution" if execute else f"isolation.{key} remains unverified")
    if any(not isinstance(assertions.get(key), str) or not assertions[key].strip() for key in ('reviewer', 'evidence')):
        errors.append("isolation reviewer and evidence path required")
    if execute:
        try:
            artifact = Path(assertions.get("evidence", ""))
            complete = artifact.is_file() and artifact.stat().st_size > 0
        except (ValueError, TypeError, OSError):
            complete = False
        if not complete:
            errors.append("isolation evidence file missing or empty")
    # Fail before DNS if local validation already found a blocked target/config.
    # Exact normalized addresses must match both the allowlist and denylist.
    if execute and not errors:
        default_ports = {'database': 5432, 'redis': 6379, 'smtp': 25, 'turn': 5349}
        for role, (host, port) in parsed_endpoints.items():
            try:
                ips = {canonical_ip(row[4][0]) for row in resolver(host, port or default_ports.get(role, 443), type=socket.SOCK_STREAM)}
                resolved[role] = sorted(ips)
                if not ips or not ips.issubset(allowed_ips) or ips.intersection(PRODUCTION_IPS):
                    errors.append(f"{role}: DNS differs from approved IP allowlist")
            except (ValueError, TypeError, OSError, IndexError):
                errors.append(f"{role}: invalid or unresolved endpoint (omit credentials)")
    notes.append("DNS allowlisting is a preflight check, not a firewall. Operator must independently enforce network egress for WebRTC ICE and all staging services.")
    return {"status": "BLOCKED" if errors else "READY_FOR_EXPLICIT_EXECUTION" if execute else "PLAN_VALID", "errors": errors, "notes": notes, "resolved": resolved, "network_contact": "DNS only" if execute else "none"}


def make_plan(target=50, *, run_id="jumpa-qa-50", source_sha="", environment_id="jumpa-staging", start_ms=None, duration_s=600, interval_s=5, shards=5):
    if type(target) is not int or target not in TARGETS or not isinstance(run_id, str) or not SAFE_ID.fullmatch(run_id):
        raise ValueError("target must be 50/100/150 and run_id must be a safe unique identifier")
    if type(shards) is not int or shards < 1 or shards > target:
        raise ValueError("invalid shards")
    if any(type(v) not in (int, float) or not math.isfinite(v) or v <= 0 for v in (duration_s, interval_s)):
        raise ValueError("invalid timing")
    if duration_s < 20 * interval_s:
        raise ValueError("steady state needs at least 20 intervals")
    if start_ms is not None and (type(start_ms) not in (int, float) or not math.isfinite(start_ms) or start_ms <= 0):
        raise ValueError("invalid start_ms")
    participants = [f"qa-{i + 1:03d}" for i in range(target)]
    # Generous ramp for browser setup. A shared future timestamp coordinates shards.
    ramp_ms = max(120_000, target * 1_000)
    steady_start = start_ms + ramp_ms if start_ms is not None else None
    steady_end = steady_start + duration_s * 1000 if steady_start is not None else None
    reconnect_budget = (math.ceil(target / shards) + 1) * 60_000 + 60_000
    return {"schema_version": 1, "run_id": run_id, "scope": "staging", "target": target, "scenario": "baseline-and-sdk-full-reconnect", "start_ms": start_ms, "end_ms": steady_end + reconnect_budget if steady_end is not None else None,
            "expected_identities": participants, "manifest": {"interval_ms": interval_s * 1000, "steady_start_ms": steady_start, "steady_end_ms": steady_end, "source_sha": source_sha, "environment_id": environment_id, "expected_host_ids": ["sfu-staging-01"]},
            "workload": {"camera": target // 5, "audio_including_camera": target * 4 // 5, "subscribe_only": target // 5, "max_video_subscriptions": 9, "join_per_second": 5, "shards": shards, "room_name": f"jumpa-qa-{run_id}", "sdk_reconnect_timeout_ms": 60_000},
            "metrics": [], "join": [], "reconnect": [], "checks": {k: {"status": "NOT_RUN", "reviewer": "", "evidence": []} for k in ("isolation", "admission", "recording", "android", "sustained_roster", "network_reconnect")},
            "limitations": ["No staging run has been performed by generating this plan.", "SDK full reconnect is not a physical network outage test.", "100/150 are experimental SFU profiles; app admission and Android extra media connections need separate verification."]}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--config")
    p.add_argument("--manifest", help="evidence plan for stage and metadata validation")
    p.add_argument("--previous", help="previous verified report required above 50")
    p.add_argument("--execute", action="store_true", help="DNS allowlist validation only; does not start a load test")
    p.add_argument("--plan", help="write an empty evidence plan; no traffic")
    p.add_argument("--target", type=int, choices=TARGETS, default=50)
    p.add_argument("--run-id", default="jumpa-qa-50")
    p.add_argument("--source-sha", default="")
    p.add_argument("--environment-id", default="jumpa-staging")
    p.add_argument("--start-ms", type=int)
    p.add_argument("--shards", type=int, default=5)
    a = p.parse_args()
    if a.plan:
        plan = make_plan(a.target, run_id=a.run_id, source_sha=a.source_sha, environment_id=a.environment_id, start_ms=a.start_ms, shards=a.shards)
        out = Path(a.plan)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("x") as f:
            json.dump(plan, f, indent=2)
            f.write("\n")
        print(json.dumps({"status": "NOT_RUN", "plan": str(out), "target": a.target, "network_contact": "none"}))
        return 0
    if not a.config:
        p.error("--config or --plan required")
    config = read_json(a.config)
    result = validate(config, execute=a.execute)
    if a.manifest:
        from qa import metadata_check, progression_check
        plan = read_json(a.manifest)
        if not isinstance(plan, dict):
            raise ValueError('execution manifest must be an object')
        progress = progression_check(plan, Path(a.previous) if a.previous else None)
        result['progression'] = progress
        if progress['status'] != 'PASS':
            result['errors'].append('previous stage has not passed revalidation')
        if a.execute:
            meta = metadata_check(plan)
            result['metadata'] = meta
            if meta['status'] != 'PASS':
                result['errors'].append('execution plan metadata incomplete/invalid')
            manifest = plan.get('manifest')
            if not isinstance(manifest, dict) or not isinstance(config, dict) or plan.get('scope') != 'staging' or manifest.get('environment_id') != config.get('environment_id'):
                result['errors'].append('scope or environment_id mismatch')
        if result['errors']:
            result['status'] = 'BLOCKED'
    print(json.dumps(result, indent=2))
    return 2 if result["errors"] else 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValueError, OSError) as exc:
        print(json.dumps({"status": "BLOCKED", "error": str(exc)}))
        raise SystemExit(2)
