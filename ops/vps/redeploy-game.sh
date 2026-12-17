#!/usr/bin/env bash
# Rebuild and recreate ONLY the game container (profile realtime).
# Does not build web, run migrations, rewrite env files, or recreate Caddy.
# Arena rooms drop for the container swap (about a minute). Solo latihan
# served by the web container keeps running.
set -euo pipefail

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

cd "$REPO_DIR"
git fetch --prune origin
git checkout "$DEPLOY_BRANCH"
git pull --ff-only origin "$DEPLOY_BRANCH"
echo "Game source commit: $(git rev-parse --short HEAD)"

if [[ ! -f "$CONFIG_DIR/stack.env" || ! -f "$CONFIG_DIR/game.env" ]]; then
  echo "Missing stack.env or game.env in $CONFIG_DIR" >&2
  exit 1
fi

cd ops/vps
COMPOSE=(docker compose --env-file "$CONFIG_DIR/stack.env")

if docker image inspect bahasacerdas/game:local >/dev/null 2>&1; then
  docker tag bahasacerdas/game:local bahasacerdas/game:prev
  echo "Tagged bahasacerdas/game:local as bahasacerdas/game:prev"
else
  echo "No bahasacerdas/game:local image to back up"
fi

echo "==> Building game image only (web, Caddy, and database stay as they are)"
"${COMPOSE[@]}" --profile realtime build game

echo "==> Recreating game container only"
"${COMPOSE[@]}" --profile realtime up -d --no-deps --force-recreate game

game_logs() {
  local cid
  cid="$("${COMPOSE[@]}" --profile realtime ps -aq game 2>/dev/null | head -n 1 || true)"
  echo "==> docker logs --tail 100"
  if [[ -n "$cid" ]]; then
    docker logs --tail 100 "$cid" || true
  else
    docker logs --tail 100 bahasacerdas-prod-game-1 || true
  fi
}

rollback_game() {
  if docker image inspect bahasacerdas/game:prev >/dev/null 2>&1; then
    echo "==> Rolling back to bahasacerdas/game:prev"
    docker tag bahasacerdas/game:prev bahasacerdas/game:local
    "${COMPOSE[@]}" --profile realtime up -d --no-deps --force-recreate game || true
  else
    echo "Rollback unavailable: bahasacerdas/game:prev does not exist" >&2
  fi
}

for i in {1..30}; do
  if curl -fsS --max-time 5 http://127.0.0.1:3001/health \
    | jq -e '.status == "ok" and .db == "up"' >/dev/null; then
    echo "Game health OK"
    curl -fsS --max-time 5 http://127.0.0.1:3001/health
    break
  fi
  if [[ "$i" -eq 30 ]]; then
    echo "Game health check failed" >&2
    "${COMPOSE[@]}" --profile realtime ps game || true
    game_logs
    rollback_game
    exit 1
  fi
  sleep 2
done

echo "==> Game container"
"${COMPOSE[@]}" --profile realtime ps game

curl -fsS --max-time 15 https://game.bahasacerdas.com/health \
  | jq -e '.status == "ok" and .db == "up"' >/dev/null

echo "==> Game redeploy complete"
