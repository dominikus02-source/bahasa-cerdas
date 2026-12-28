#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/config" "$T/private/buku-original"
chmod 700 "$T/private/buku-original"
# Isolated copy substitutes only fixed host path, never touches real /opt.
sed "s|/opt/bahasacerdas/private/buku-original|$T/private/buku-original|" "$ROOT/ops/vps/lib-buku-original-compose.sh" > "$T/helper"
source "$T/helper"
# Simulate stat UID:GID of runtime, not actual chown.
stat() {
  if [[ "$1" = "-f" ]]; then
    echo "${AVAILABLE:-4000000} 4096"
  else
    echo "1001 1001 ${MODE:-700}"
  fi
}
COMPOSE=(docker compose --env-file "$T/config/stack.env")
buku_original_compose "$T/config" "$ROOT/ops/vps"
[[ ${#COMPOSE[@]} == 4 ]]
printf '1\n' > "$T/config/buku-original.enabled"
buku_original_compose "$T/config" "$ROOT/ops/vps"
[[ ${#COMPOSE[@]} == 8 && "${COMPOSE[7]}" == */compose.buku-original.yml ]]
if MODE=755 buku_original_compose "$T/config" "$ROOT/ops/vps"; then exit 1; fi
if AVAILABLE=1 buku_original_compose "$T/config" "$ROOT/ops/vps"; then exit 1; fi
AVAILABLE=1 buku_original_compose "$T/config" "$ROOT/ops/vps" rollback
mv "$T/private/buku-original" "$T/private/other"
ln -s "$T/private/other" "$T/private/buku-original"
if buku_original_compose "$T/config" "$ROOT/ops/vps"; then exit 1; fi
printf 'wrong\n' > "$T/config/buku-original.enabled"
if buku_original_compose "$T/config" "$ROOT/ops/vps"; then exit 1; fi
echo "Media compose opt-in checks passed (synthetic host path, UID/mode/free-space fixture)."
