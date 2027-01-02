#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../../ops/vps/lib-nalar-founder-compose.sh"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
chmod 700 "$tmp"
mkdir -m755 "$tmp/private"
mkdir -m700 "$tmp/private/dist"
printf 'synthetic fixture' > "$tmp/private/dist/index.html"
python3 - "$tmp/private" <<'PYTEST'
import json,hashlib,pathlib,sys
root=pathlib.Path(sys.argv[1]);b=(root/'dist'/'index.html').read_bytes()
(root/'manifest.json').write_text(json.dumps({'version':'nalar-2027-01-02-v07-40','files':{'index.html':{'size':len(b),'sha256':hashlib.sha256(b).hexdigest()}}}))
PYTEST
printf 'v07-40\n' > "$tmp/nalar-founder.enabled"
digest=$(sha256sum "$tmp/private/manifest.json" | cut -d' ' -f1)
nalar_mount_valid "$tmp/nalar-founder.enabled" "$tmp/private" "$digest" "$(id -u)" "$(id -g)" 1
! nalar_mount_valid "$tmp/nalar-founder.enabled" "$tmp/private" deadbeef "$(id -u)" "$(id -g)" 1
ln -s "$tmp/private/manifest.json" "$tmp/private/dist/bad"
! nalar_mount_valid "$tmp/nalar-founder.enabled" "$tmp/private" "$digest" "$(id -u)" "$(id -g)" 1
rm "$tmp/private/dist/bad"
chmod 700 "$tmp/private"
! nalar_mount_valid "$tmp/nalar-founder.enabled" "$tmp/private" "$digest" "$(id -u)" "$(id -g)" 1
chmod 755 "$tmp/private"
mkdir "$tmp/no-marker"
COMPOSE=(docker compose --env-file fixture.env)
nalar_founder_compose "$tmp/no-marker" /fixture
[[ "${#COMPOSE[@]}" == 4 ]]
printf 'WRONG\n' > "$tmp/nalar-founder.enabled"
if nalar_founder_compose "$tmp" /fixture deploy; then exit 1; fi
nalar_founder_compose "$tmp" /fixture rollback
[[ "${#COMPOSE[@]}" == 4 ]]
echo 'NALAR compose opt-in, validation and rollback isolation tests PASS'

# Compose config has a real opt-in and read-only private volume; base remains closed.
tmpcfg=$(mktemp -d)
trap 'rm -rf "$tmp" "$tmpcfg"' EXIT
cat >"$tmpcfg/stack.env" <<'CONFIG'
REDIS_PASSWORD=ci-placeholder
ACME_EMAIL=ci@example.com
APEX_DOMAIN=example.com
WEB_DOMAIN=www.example.com
GAME_DOMAIN=game.example.com
CADDYFILE_PATH=./Caddyfile.cutover
CONFIG
printf 'DATABASE_URL=postgresql://user:pass@localhost:5432/db\n' > "$tmpcfg/web.env"
BC_CONFIG_DIR="$tmpcfg" docker compose --env-file "$tmpcfg/stack.env" -f ops/vps/docker-compose.yml config --format json > "$tmpcfg/default.json"
BC_NALAR_PILOT_HOST_ROOT="$tmp/private" BC_CONFIG_DIR="$tmpcfg" docker compose --env-file "$tmpcfg/stack.env" -f ops/vps/docker-compose.yml -f ops/vps/compose.nalar-founder.yml config --format json > "$tmpcfg/opt-in.json"
BC_NALAR_PILOT_HOST_ROOT="$tmp/private" BC_CONFIG_DIR="$tmpcfg" docker compose --env-file "$tmpcfg/stack.env" -f ops/vps/docker-compose.yml -f ops/vps/compose.buku-original.yml -f ops/vps/compose.nalar-founder.yml config --format json > "$tmpcfg/both.json"
python3 - "$tmpcfg" <<'PYCI'
import json,pathlib,sys
p=pathlib.Path(sys.argv[1])
a=json.loads((p/'default.json').read_text())['services']['web']
b=json.loads((p/'opt-in.json').read_text())['services']['web']
c=json.loads((p/'both.json').read_text())['services']['web']
assert a['environment']['NALAR_FOUNDER_PREVIEW_ENABLED']=='false'
assert not any(v['target']=='/run/nalar-private-v07' for v in a.get('volumes',[]))
for service in [b,c]:
 assert service['environment']['NALAR_FOUNDER_PREVIEW_ENABLED']=='true'
 vol=[v for v in service['volumes'] if v['target']=='/run/nalar-private-v07'];assert len(vol)==1 and vol[0]['read_only'] is True and vol[0]['bind']['create_host_path'] is False
assert any(v['target']=='/run/bc-buku-original' for v in c['volumes'])
print('Both private overlays coexist; NALAR default disabled; read-only mount with create_host_path=false')
PYCI

# A second independent overlay must coexist with founder/Buku original mounts.
BC_NALAR_PILOT_HOST_ROOT="$tmp/private" BC_NALAR_TEACHER_HOST_ROOT="$tmp/private" BC_CONFIG_DIR="$tmpcfg" docker compose --env-file "$tmpcfg/stack.env" -f ops/vps/docker-compose.yml -f ops/vps/compose.buku-original.yml -f ops/vps/compose.nalar-founder.yml -f ops/vps/compose.nalar-teacher.yml config --format json > "$tmpcfg/teacher.json"
python3 - "$tmpcfg" <<'PYCI'
import json,pathlib,sys
p=pathlib.Path(sys.argv[1])
a=json.loads((p/'default.json').read_text())['services']['web']
b=json.loads((p/'teacher.json').read_text())['services']['web']
assert a['environment']['NALAR_TEACHER_PRACTICE_ENABLED']=='false'
assert b['environment']['NALAR_TEACHER_PRACTICE_ENABLED']=='true'
assert b['environment']['NALAR_FOUNDER_PREVIEW_ENABLED']=='true'
v=[v for v in b['volumes'] if v['target']=='/run/nalar-teacher-v22']
assert len(v)==1 and v[0]['read_only'] is True and v[0]['bind']['create_host_path'] is False
for target in ['/run/nalar-private-v07','/run/bc-buku-original']:
 assert any(v['target']==target for v in b['volumes'])
PYCI
COMPOSE=(docker compose --env-file fixture.env)
nalar_teacher_compose "$tmp/no-marker" /fixture
[[ "${#COMPOSE[@]}" == 4 ]]
printf 'WRONG\n' > "$tmp/nalar-teacher.enabled"
if nalar_teacher_compose "$tmp" /fixture deploy; then exit 1; fi
nalar_teacher_compose "$tmp" /fixture rollback
[[ "${#COMPOSE[@]}" == 4 ]]
echo 'NALAR teacher default-off and independent fail-closed mount tests PASS'
