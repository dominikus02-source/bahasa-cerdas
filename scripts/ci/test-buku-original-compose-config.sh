#!/usr/bin/env bash
# CI-only config rendering; does not run services or create the host media bind.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/config" "$T/rekan"
for n in web game livekit worker cron; do
  printf 'CI_FIXTURE=synthetic\n' > "$T/config/$n.env"
done
cat > "$T/config/stack.env" <<ENV
BC_CONFIG_DIR=$T/config
BC_REKAN_HOST_DIR=$T/rekan
REDIS_PASSWORD=ci-fixture
ACME_EMAIL=test@example.invalid
APEX_DOMAIN=example.invalid
WEB_DOMAIN=www.example.invalid
GAME_DOMAIN=game.example.invalid
ENV
cd "$ROOT"
COMPOSE=(docker compose --env-file "$T/config/stack.env" --profile '*' -f ops/vps/docker-compose.yml)
"${COMPOSE[@]}" config --format json > "$T/base.json"
"${COMPOSE[@]}" -f ops/vps/compose.buku-original.yml config --format json > "$T/media.json"
python3 - "$T" <<'PY'
import json, sys
from pathlib import Path
root = Path(sys.argv[1])
base = json.loads((root / "base.json").read_text())
media = json.loads((root / "media.json").read_text())
web = media["services"]["web"]
orig = base["services"]["web"]
assert "BC_BUKU_ORIGINAL_MEDIA" not in orig["environment"]
assert "BC_BUKU_ORIGINAL_MEDIA_ROOT" not in orig["environment"]
assert web["environment"].pop("BC_BUKU_ORIGINAL_MEDIA") == "1"
assert web["environment"].pop("BC_BUKU_ORIGINAL_MEDIA_ROOT") == "/run/bc-buku-original"
assert web["environment"] == orig["environment"]
def index(volumes):
    return {v["target"]: v for v in volumes}
mounts = index(web["volumes"])
original_mounts = index(orig["volumes"])
extra = mounts.pop("/run/bc-buku-original")
assert extra["type"] == "bind" and extra["source"] == "/opt/bahasacerdas/private/buku-original"
assert not extra.get("read_only", False)
assert extra["bind"]["create_host_path"] is False
assert mounts == original_mounts
assert mounts["/run/rekan-materi"]["read_only"] is True
assert mounts["/run/rekan-materi"]["bind"]["create_host_path"] is False
web["volumes"] = orig["volumes"]
assert base == media, "unexpected changes outside the intended mount/flag"
print("Actual Compose config: only private original media mount/flags added; all other services unchanged.")
PY
