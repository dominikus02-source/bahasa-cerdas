#!/usr/bin/env bash
# Add the media overlay only for the explicitly enabled, provisioned host.
# No mkdir, permission repair, settings changes, or storage deletion.
# Called before building/recreating any web container, including rollback.
buku_original_compose() {
  local config="$1" ops="$2" operation="${3:-deploy}"
  local marker="$config/buku-original.enabled"
  local root=/opt/bahasacerdas/private/buku-original
  local mode uid gid available blocksize
  if [[ ! -e "$marker" && ! -L "$marker" ]]; then return 0; fi
  if [[ ! -f "$marker" || -L "$marker" || "$(cat "$marker")" != "1" ]]; then
    echo "STOP: invalid book original media activation marker" >&2; return 1
  fi
  if [[ ! -d "$root" || "$(realpath -e "$root")" != "$root" ]]; then
    echo "STOP: private media directory missing or noncanonical" >&2; return 1
  fi
  read -r uid gid mode < <(stat -c '%u %g %a' "$root")
  if [[ "$uid" != 1001 || "$gid" != 1001 || "$mode" != 700 ]]; then
    echo "STOP: private media requires runtime UID:GID 1001:1001 and mode 0700" >&2; return 1
  fi
  # Existing image rollback must stay available even if disk is now low.
  # Runtime itself still refuses uploads below 12 GB.
  if [[ "$operation" == "deploy" ]]; then
    read -r available blocksize < <(stat -f -c '%a %S' "$root")
    if [[ ! "$available" =~ ^[0-9]+$ || ! "$blocksize" =~ ^[0-9]+$ ]] ||
       (( available * blocksize < 12000000000 )); then
      echo "STOP: insufficient space for private media" >&2; return 1
    fi
  fi
  COMPOSE+=(-f "$ops/docker-compose.yml" -f "$ops/compose.buku-original.yml")
}
