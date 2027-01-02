#!/usr/bin/env bash
# All paths are pinned in production; tests may call the preflight function on fixtures.
# No mkdir, chown, configuration changes, or data writes.
nalar_mount_valid() {
  local marker="$1" root="$2" digest="$3" uid_expected="$4" gid_expected="$5"
  local uid gid mode got parent
  local marker_version="${7:-v07-40}" manifest_version="${8:-nalar-2027-01-02-v07-40}"
  parent="$(dirname "$root")"
  [[ -d "$parent" && ! -L "$parent" && "$(realpath -e "$parent")" == "$parent" ]] || return 1
  read -r uid gid mode < <(stat -c '%u %g %a' "$parent")
  [[ "$uid" == "$uid_expected" && "$gid" == "$gid_expected" && "$mode" == 700 ]] || return 1
  [[ -f "$marker" && ! -L "$marker" && "$(cat "$marker")" == "$marker_version" ]] || return 1
  [[ -d "$root" && "$(realpath -e "$root")" == "$root" && ! -L "$root" ]] || return 1
  read -r uid gid mode < <(stat -c '%u %g %a' "$root")
  [[ "$uid" == "$uid_expected" && "$gid" == "$gid_expected" && "$mode" == 755 ]] || return 1
  [[ -f "$root/manifest.json" && ! -L "$root/manifest.json" && -d "$root/dist" && ! -L "$root/dist" ]] || return 1
  read -r got _ < <(sha256sum "$root/manifest.json")
  [[ "$got" == "$digest" ]] || return 1
  [[ -z "$(find "$root" -type l -print -quit)" ]] || return 1
  python3 - "$root" "${6:-554}" "$manifest_version" <<'PYQA'
import hashlib,json,pathlib,re,sys
root=pathlib.Path(sys.argv[1]);count=int(sys.argv[2])
try:
    manifest=json.loads((root/'manifest.json').read_bytes())
    if manifest['version']!=sys.argv[3] or len(manifest['files'])!=count: raise ValueError()
    files={p.relative_to(root/'dist').as_posix() for p in (root/'dist').rglob('*') if p.is_file()}
    if files!=set(manifest['files']): raise ValueError()
    for name,row in manifest['files'].items():
        parts=pathlib.PurePosixPath(name).parts
        if not parts or any(not re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9_.-]{0,160}',x) or x in ('.','..') for x in parts): raise ValueError()
        file=root/'dist'/name
        if file.is_symlink() or file.resolve()!=file or file.stat().st_size!=row['size'] or row['size']<=0 or row['size']>12*1024*1024: raise ValueError()
        if hashlib.sha256(file.read_bytes()).hexdigest()!=row['sha256']: raise ValueError()
except Exception: sys.exit(1)
PYQA
}
nalar_founder_compose() {
  local config="$1" ops="$2" operation="${3:-deploy}"
  local marker="$config/nalar-founder.enabled"
  local root owner_home
  local digest=e2f4ec979f00015304d756f8542fa5a64789925777949150b7dd3800edcffaf7
  local arg base_present=0 uid_expected gid_expected
  [[ -e "$marker" || -L "$marker" ]] || return 0
  uid_expected="$(id -u bcadmin 2>/dev/null || true)"
  gid_expected="$(id -g bcadmin 2>/dev/null || true)"
  owner_home="$(getent passwd bcadmin | cut -d: -f6 || true)"
  root="$owner_home/nalar-founder-transfer-20270102-v07/mount-private-v07"
  if [[ -z "$owner_home" || "$owner_home" != /* || -z "$uid_expected" || -z "$gid_expected" ]] || ! nalar_mount_valid "$marker" "$root" "$digest" "$uid_expected" "$gid_expected"; then
    if [[ "$operation" == rollback ]]; then
      echo "NALAR disabled during rollback: private preview validation failed" >&2
      return 0
    fi
    echo "STOP: NALAR private preview validation failed; no web changes" >&2
    return 1
  fi
  for arg in "${COMPOSE[@]}"; do [[ "$arg" == "$ops/docker-compose.yml" ]] && base_present=1; done
  if [[ "$base_present" == 0 ]]; then COMPOSE+=(-f "$ops/docker-compose.yml"); fi
  export BC_NALAR_PILOT_HOST_ROOT="$root"
  COMPOSE+=(-f "$ops/compose.nalar-founder.yml")
}

nalar_teacher_compose() {
  local config="$1" ops="$2" operation="${3:-deploy}"
  local marker="$config/nalar-teacher.enabled"
  local root owner_home
  local digest=f5ae34ec538305e8226beb729def87a5de65108ed52480ad0b48795b70604779
  local arg base_present=0 uid_expected gid_expected
  [[ -e "$marker" || -L "$marker" ]] || return 0
  uid_expected="$(id -u bcadmin 2>/dev/null || true)"
  gid_expected="$(id -g bcadmin 2>/dev/null || true)"
  owner_home="$(getent passwd bcadmin | cut -d: -f6 || true)"
  root="$owner_home/nalar-teacher-transfer-20270102-v22/mount-private-v22-r2"
  if [[ -z "$owner_home" || "$owner_home" != /* || -z "$uid_expected" || -z "$gid_expected" ]] || ! nalar_mount_valid "$marker" "$root" "$digest" "$uid_expected" "$gid_expected" 560 v22-guru nalar-2027-01-02-v22-guru; then
    if [[ "$operation" == rollback ]]; then
      echo "NALAR teacher practice disabled during rollback: private mount validation failed" >&2
      return 0
    fi
    echo "STOP: NALAR teacher private mount validation failed; no web changes" >&2
    return 1
  fi
  for arg in "${COMPOSE[@]}"; do [[ "$arg" == "$ops/docker-compose.yml" ]] && base_present=1; done
  if [[ "$base_present" == 0 ]]; then COMPOSE+=(-f "$ops/docker-compose.yml"); fi
  export BC_NALAR_TEACHER_HOST_ROOT="$root"
  COMPOSE+=(-f "$ops/compose.nalar-teacher.yml")
}
