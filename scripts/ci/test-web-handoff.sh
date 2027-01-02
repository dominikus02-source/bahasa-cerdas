#!/usr/bin/env bash
# Disposable GitHub runner only. No production configuration, ports or volume.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
root="$PWD"
tmp=$(mktemp -d)
cd "$tmp"
mkdir -p ops/vps prisma/migrations/20261201 config
cp "$root"/ops/vps/{deploy-web.sh,lib-prev-image.sh,lib-buku-original-compose.sh,lib-nalar-founder-compose.sh,web_handoff.py} ops/vps/
touch prisma/migrations/20261201/migration.sql config/stack.env
cat > fakepsql <<'EOF'
#!/usr/bin/env bash
case "${*: -1}" in
 *to_regclass*) echo t ;;
 *"count(*)"*) echo 0 ;;
 *) echo 20261201 ;;
esac
EOF
chmod +x fakepsql
export BC_PSQL="$tmp/fakepsql" BC_PG_DUMP="echo schema" BC_DB_URL="postgresql://fixture:fixture@localhost/fixture"
export BC_WEB_HANDOFF=1 BC_CONFIG_DIR="$tmp/config" REPO_DIR="$tmp" BC_DEPLOY_BACKUP_DIR="$tmp/backup"
export BC_READY_TRIES=5 BC_READY_SLEEP=1
cd ops/vps
cat > Dockerfile <<'EOF'
FROM nginx:alpine
COPY default.conf /etc/nginx/conf.d/default.conf
EOF
cat > default.conf <<'EOF'
server {
  listen 3000;
  location / {return 200 'old';}
  location /api/health {return 200 '{"status":"ok","db":"up"}';}
}
EOF
cat > Caddyfile <<'EOF'
{
  auto_https disable_redirects
}
www.bahasacerdas.com {
  tls internal
  reverse_proxy bahasacerdas-prod-web-1:3000
}
bahasacerdas.com {
  tls internal
  reverse_proxy /api/payment/webhook bahasacerdas-prod-web-1:3000
}
EOF
cat > compose.yaml <<'EOF'
name: bahasacerdas-prod
services:
  web:
    image: bahasacerdas/web:local
    build: .
    ports: ["127.0.0.1:3000:3000"]
    healthcheck:
      test: ["CMD","wget","-qO-","http://127.0.0.1:3000/api/health"]
      interval: 1s
  redis:
    image: redis:alpine
  caddy:
    image: caddy:2-alpine
    ports: ["127.0.0.1:8443:443"]
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro"]
EOF
trap 'docker compose down --timeout 2; docker rm -f bc-web-handoff >/dev/null 2>&1 || true' EXIT
docker compose up -d --build --wait
docker exec bahasacerdas-prod-caddy-1 apk add --no-cache curl
docker exec bahasacerdas-prod-caddy-1 update-ca-certificates
check() { curl -ksSf --noproxy '*' --resolve www.bahasacerdas.com:8443:127.0.0.1 https://www.bahasacerdas.com:8443/ --max-time 4; }
[[ $(check) == old ]]
python3 web_handoff.py preflight
sed -i s/old/new/ default.conf
(
  while [[ ! -f done ]]; do
    value=$(check) || value=failed
    echo "$value" >> samples
    sleep 0.2
  done
) &
monitor=$!
bash deploy-web.sh
touch done
wait "$monitor"
[[ $(check) == new ]]
echo "Continuity samples"
sort samples | uniq -c
grep -qx old samples
grep -qx new samples
! grep -vxE 'old|new' samples || exit 1
sed -i 's/"up"/"down"/' default.conf
if bash deploy-web.sh; then echo 'bad health accepted'; exit 1; fi
[[ $(check) == new ]]
! docker inspect bc-web-handoff >/dev/null 2>&1 || exit 1
echo 'PASS handoff and unhealthy candidate'
# Reject only the primary after promotion. The bridge remains available until
# the prior web has returned, including while the primary port is unavailable.
sed -i 's/"down"/"up"/;s/new/reject/' default.conf
mkdir -p bin
cat >bin/curl <<'EOF'
#!/usr/bin/env bash
if [[ "${*: -1}" == http://127.0.0.1:3000/ ]] && [[ "$(/usr/bin/curl -fsS --max-time 4 http://127.0.0.1:3000/)" == reject ]]; then exit 22; fi
exec /usr/bin/curl "$@"
EOF
chmod +x bin/curl
if PATH="$PWD/bin:$PATH" bash deploy-web.sh >rollback.log 2>&1; then exit 1; fi
grep 'ROLLBACK OK' rollback.log || { tail -20 rollback.log; exit 1; }
[[ $(check) == new ]]
! docker inspect bc-web-handoff >/dev/null 2>&1 || exit 1
echo 'PASS primary failed and previous image restored'
