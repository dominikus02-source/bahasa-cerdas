"""Change only the two BC web destinations in Caddy's live configuration."""
import json
import subprocess
import sys
import time

EDGE = "bahasacerdas-prod-caddy-1"
WEB = "bahasacerdas-prod-web-1:3000"
BRIDGE = "bc-web-handoff:3000"
ADMIN = "http://127.0.0.1:2019/config/apps/http/servers"
SITE = "www.bahasacerdas.com"


def edge(*args, data=None):
    return subprocess.run(["docker", "exec", "-i", EDGE, "curl", "-fsS",
                           "--noproxy", "*", "--max-time", "25", *args],
                          input=data, capture_output=True, check=True, timeout=35).stdout


def config():
    headers, body = edge("-D", "-", ADMIN).split(b"\r\n\r\n", 1)
    etag = next((h.split(b":", 1)[1].strip().decode() for h in headers.splitlines()
                 if h.lower().startswith(b"etag:")), None)
    if not etag or not etag.startswith('"/config/apps/http/servers '):
        raise RuntimeError("Caddy ETag unavailable")
    return json.loads(body), etag


def destinations(servers):
    found = {}
    def visit(node, hosts):
        if isinstance(node, list):
            for child in node:
                visit(child, hosts)
        elif isinstance(node, dict):
            if any("host" in m for m in node.get("match", [])):
                hosts = [h for m in node["match"] for h in m.get("host", [])]
            if node.get("handler") == "reverse_proxy":
                for upstream in node.get("upstreams", []):
                    if upstream.get("dial") in (WEB, BRIDGE):
                        if len(hosts) != 1 or len(node["upstreams"]) != 1 or hosts[0] in found:
                            raise RuntimeError("ambiguous web route")
                        found[hosts[0]] = upstream
            for value in node.values():
                visit(value, hosts)
    visit(servers, [])
    if set(found) != {SITE, "bahasacerdas.com"}:
        raise RuntimeError("unexpected web domains")
    return list(found.values())


def probe(address):
    headers = ["-H", "Host: " + SITE, "-H", "X-Forwarded-Proto: https"]
    data = json.loads(edge(*headers, "http://" + address + "/api/health"))
    if data.get("status") != "ok" or data.get("db") != "up":
        raise RuntimeError("web or database unavailable")
    if not edge(*headers, "http://" + address + "/"):
        raise RuntimeError("empty homepage")


def public():
    data = json.loads(edge("--resolve", SITE + ":443:127.0.0.1",
                           "https://" + SITE + "/api/health"))
    if data.get("status") != "ok" or data.get("db") != "up":
        raise RuntimeError("edge health failed")


def quiet():
    # Reloading Caddy can disconnect upgraded connections. Defer during calls.
    rows = subprocess.check_output(["docker", "exec", EDGE, "cat", "/proc/net/tcp",
                                    "/proc/net/tcp6"], text=True, timeout=10)
    return not any(cols[3] == "01" and int(cols[2].split(":")[1], 16) in (7880, 7883, 3001)
                   for cols in map(str.split, rows.splitlines()) if len(cols) >= 4)


def switch(source, target):
    servers, etag = config()
    routes = destinations(servers)
    if not all(r["dial"] == source for r in routes):
        raise RuntimeError("unexpected active web destination")
    probe(target)
    if not quiet():
        raise RuntimeError("active media or game connections, try later")
    for route in routes:
        route["dial"] = target
    edge("-X", "PATCH", "-H", "If-Match: " + etag, "-H", "Content-Type: application/json",
         "--data-binary", "@-", ADMIN, data=json.dumps(servers, allow_nan=False).encode())
    verify(target)


def verify(target):
    if not all(r["dial"] == target for r in destinations(config()[0])):
        raise RuntimeError("web destination not confirmed")
    public()


def main(action):
    if action == "preflight":
        verify(WEB)
        probe(WEB)
    elif action == "bridge":
        switch(WEB, BRIDGE)
    elif action == "restore":
        for _ in range(12):
            if quiet():
                switch(BRIDGE, WEB)
                return
            time.sleep(5)
        raise RuntimeError("busy edge, keep bridge running")
    elif action == "safe-to-stop":
        verify(WEB)
    else:
        raise ValueError("unknown action")


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Exception as error:
        print("Web handoff failed:", type(error).__name__,
              str(error) if isinstance(error, RuntimeError) else "", file=sys.stderr)
        sys.exit(1)
