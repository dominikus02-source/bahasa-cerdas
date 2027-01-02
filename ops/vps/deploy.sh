#!/usr/bin/env bash
set -euo pipefail

# Ensure baca-deploy key is authorized for bcadmin (idempotent)
install -d -m 700 "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"
grep -qxF 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIVggSaa5UAAz8qWekq03T4wAU6CoYDF/pxRBAj8HMgb baca-deploy@bahasacerdas' "$HOME/.ssh/authorized_keys" || echo 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIVggSaa5UAAz8qWekq03T4wAU6CoYDF/pxRBAj8HMgb baca-deploy@bahasacerdas' >> "$HOME/.ssh/authorized_keys"

REPO_DIR="${REPO_DIR:-/opt/bahasacerdas/apps/bahasa-cerdas}"
CONFIG_DIR="${BC_CONFIG_DIR:-/opt/bahasacerdas/config}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"

exec 9>/tmp/bahasacerdas-deploy.lock
if ! flock -n 9; then
  echo "Another BahasaCerdas deploy is already running" >&2
  exit 1
fi

if [[ ! -d "$REPO_DIR/.git" ]]; then
  echo "Repository not found: $REPO_DIR" >&2
  exit 1
fi

if [[ ! -f "$CONFIG_DIR/stack.env" || ! -f "$CONFIG_DIR/web.env" ]]; then
  echo "Missing stack.env or web.env in $CONFIG_DIR" >&2
  exit 1
fi

cd "$REPO_DIR"
git fetch --prune origin
git checkout "$DEPLOY_BRANCH"
git pull --ff-only origin "$DEPLOY_BRANCH"

chmod +x ops/vps/prepare-runtime-envs.sh
./ops/vps/prepare-runtime-envs.sh
# Direktori snippet Caddy opsional (mis. JUMPA). Kosong = tidak ada situs
# tambahan; dibuat di sini agar bind mount caddy tidak pernah gagal.
install -d -m 755 "$CONFIG_DIR/caddy.d"

cd ops/vps
COMPOSE=(docker compose --env-file "$CONFIG_DIR/stack.env")
# shellcheck source=ops/vps/lib-buku-original-compose.sh
source "./lib-buku-original-compose.sh"
buku_original_compose "$CONFIG_DIR" "$REPO_DIR/ops/vps" || exit 1
# shellcheck source=ops/vps/lib-nalar-founder-compose.sh
source "./lib-nalar-founder-compose.sh"
nalar_founder_compose "$CONFIG_DIR" "$REPO_DIR/ops/vps" || exit 1
nalar_teacher_compose "$CONFIG_DIR" "$REPO_DIR/ops/vps" || exit 1

# Build → schema backup → migrate (before swap) → force-recreate → health →
# automatic rollback to the previous image. See deploy-web.sh.
BC_WEB_HANDOFF="${BC_WEB_HANDOFF:-1}" REPO_DIR="$REPO_DIR" BC_CONFIG_DIR="$CONFIG_DIR" bash ./deploy-web.sh

if [[ "${ENABLE_CRON:-0}" == "1" ]]; then
  echo "==> Building + starting VPS scheduler"
  "${COMPOSE[@]}" --profile scheduler build cron
  "${COMPOSE[@]}" --profile scheduler up -d cron
fi

if [[ "${ENABLE_REALTIME:-0}" == "1" ]]; then
  echo "==> Building + starting realtime game server"
  "${COMPOSE[@]}" --profile realtime build game
  "${COMPOSE[@]}" --profile realtime up -d game

  for i in {1..30}; do
    if curl -fsS --max-time 5 http://127.0.0.1:3001/health \
      | jq -e '.status == "ok" and .db == "up"' >/dev/null; then
      echo "Game health OK"
      break
    fi
    if [[ "$i" -eq 30 ]]; then
      echo "Game health check failed" >&2
      "${COMPOSE[@]}" --profile realtime ps
      exit 1
    fi
    sleep 2
  done
fi

if [[ "${ENABLE_JUMPA:-0}" == "1" ]]; then
  echo "==> Starting JUMPA media server (LiveKit)"
  if ! grep -q '^LIVEKIT_KEYS=' "$CONFIG_DIR/livekit.env" 2>/dev/null; then
    echo "LIVEKIT_API_KEY/LIVEKIT_API_SECRET missing in web.env — cannot start JUMPA" >&2
    exit 1
  fi
  # Fase 2 — TURN/TLS opsional (JUMPA_TURN_ENABLED=1 di stack.env).
  JUMPA_TURN="$(grep -m1 '^JUMPA_TURN_ENABLED=' "$CONFIG_DIR/stack.env" 2>/dev/null | cut -d= -f2- | tr -d "\"' " || true)"
  LK_COMPOSE=("${COMPOSE[@]}")
  if [[ "$JUMPA_TURN" == "1" || "$JUMPA_TURN" == "true" ]]; then
    echo "==> JUMPA TURN enabled — ensuring certificate"
    install -d -m 755 "$CONFIG_DIR/caddy.d"
    install -m 644 ./caddy/jumpa.caddy "$CONFIG_DIR/caddy.d/jumpa.caddy"
    install -m 644 ./caddy/jumpa-turn.caddy "$CONFIG_DIR/caddy.d/jumpa-turn.caddy"
    "${COMPOSE[@]}" up -d --force-recreate caddy
    if bash ./jumpa-turn-cert-sync.sh --wait 90 --no-restart; then
      BC_CONFIG_DIR="$CONFIG_DIR" bash ./render-livekit-config.sh
      if [[ "${#COMPOSE[@]}" == 4 ]]; then
        LK_COMPOSE=("${COMPOSE[@]}" -f docker-compose.yml -f docker-compose.jumpa-turn.yml)
      else
        LK_COMPOSE=("${COMPOSE[@]}" -f docker-compose.jumpa-turn.yml)
      fi
    else
      echo "WARNING: TURN certificate not ready — LiveKit starts WITHOUT TURN (cron cert sync will retry)" >&2
    fi
  else
    rm -f "$CONFIG_DIR/caddy.d/jumpa-turn.caddy"
  fi
  "${LK_COMPOSE[@]}" --profile jumpa pull livekit
  # Konfigurasi hasil render berubah → recreate (bind mount file tidak memicu
  # recreate otomatis). Tidak berubah → container berjalan tidak diganggu.
  LK_HASH="$(sha256sum "$CONFIG_DIR/livekit.yaml" | cut -d' ' -f1)-$JUMPA_TURN"
  if [[ "$(cat "$CONFIG_DIR/.livekit-applied" 2>/dev/null || true)" != "$LK_HASH" ]]; then
    "${LK_COMPOSE[@]}" --profile jumpa up -d --force-recreate livekit
    echo "$LK_HASH" > "$CONFIG_DIR/.livekit-applied"
  else
    "${LK_COMPOSE[@]}" --profile jumpa up -d livekit
  fi

  for i in {1..30}; do
    if curl -fsS --max-time 5 http://127.0.0.1:7880/ >/dev/null; then
      echo "LiveKit health OK"
      break
    fi
    if [[ "$i" -eq 30 ]]; then
      echo "LiveKit health check failed" >&2
      "${COMPOSE[@]}" --profile jumpa ps
      exit 1
    fi
    sleep 2
  done

  # Situs Caddy JUMPA hanya dipasang saat diaktifkan (hindari ACME untuk
  # domain yang DNS-nya belum siap).
  install -d -m 755 "$CONFIG_DIR/caddy.d"
  install -m 644 ./caddy/jumpa.caddy "$CONFIG_DIR/caddy.d/jumpa.caddy"
  # Recreate (bukan reload): Caddyfile di-bind-mount sebagai file tunggal, jadi
  # container lama tidak melihat isi baru hasil git pull maupun mount conf.d.
  "${COMPOSE[@]}" up -d --force-recreate caddy
fi

if [[ "${ENABLE_AGENT:-0}" == "1" ]]; then
  echo "==> Building + starting BC Agent"
  "${COMPOSE[@]}" --profile agent build agent
  "${COMPOSE[@]}" --profile agent up -d agent
fi

if [[ "${ENABLE_EDGE:-0}" == "1" ]]; then
  echo "==> Recreating Caddy with current edge config"
  "${COMPOSE[@]}" up -d --force-recreate caddy
fi

echo "==> Runtime status"
"${COMPOSE[@]}" --profile scheduler --profile realtime --profile agent --profile jumpa ps

echo "==> Production smoke"
# IPv4 + retry: dari VPS, sebagian rute IPv6 ke Cloudflare lambat (9–15 dtk),
# membuat smoke gagal padahal situs sehat (deploy 18 Okt 2026).
curl -4 -fsS --retry 3 --retry-all-errors --retry-delay 3 --max-time 15 https://www.bahasacerdas.com/api/health \
  | jq -e '.status == "ok" and .db == "up"' >/dev/null
if [[ "${ENABLE_REALTIME:-0}" == "1" ]]; then
  curl -fsS --max-time 15 https://game.bahasacerdas.com/health \
    | jq -e '.status == "ok" and .db == "up"' >/dev/null
fi

if [[ "${ENABLE_JUMPA:-0}" == "1" ]]; then
  # Retry: pada enable pertama, Caddy baru menerbitkan sertifikat jumpa.* (ACME)
  # beberapa detik setelah recreate → TLS alert sesaat (go-live 18 Okt 2026).
  curl -4 -fsS --retry 6 --retry-all-errors --retry-delay 5 --max-time 15 "https://${JUMPA_DOMAIN:-jumpa.bahasacerdas.com}/" >/dev/null
fi

echo "==> Trim build cache older than 7 days"
docker builder prune -af --filter until=168h >/dev/null || true

echo "==> Deploy complete"
