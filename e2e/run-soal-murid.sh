#!/usr/bin/env bash
# Uji ujung-ke-ujung Buat Soal → kuis murid.
# HANYA Postgres di localhost. Menolak URL lain sebelum proses apa pun.
set -euo pipefail
cd "$(dirname "$0")/.."

LOCAL_URL="postgresql://e2e:e2e-local-only@127.0.0.1:5432/bahasacerdas_e2e"
export DATABASE_URL="$LOCAL_URL"
export DIRECT_URL="$LOCAL_URL"
export E2E_LOCAL_AUTH=1
export NEXT_PUBLIC_E2E_LOCAL_AUTH=1
export E2E_LOCAL_AUTH_SECRET="e2e-local-secret-panjang-24"
export E2E_LOCAL_PASSWORD="e2e-sandi-lokal"
export NEXT_PUBLIC_SITE_URL="http://127.0.0.1:${E2E_PORT:-3017}"
export NODE_ENV=development
PORT="${E2E_PORT:-3017}"

host="$(node -e "console.log(new URL(process.env.DATABASE_URL).hostname)")"
if [ "$host" != "127.0.0.1" ] && [ "$host" != "localhost" ]; then
  echo "ABORT: uji ini hanya untuk Postgres lokal, bukan $host" >&2
  exit 2
fi

if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
  echo "ABORT: Postgres tidak jalan di 127.0.0.1:5432" >&2
  exit 2
fi

mkdir -p e2e/.tools e2e/artifacts /opt/cursor/artifacts
if [ ! -d e2e/.tools/node_modules/puppeteer-core ]; then
  npm install --prefix e2e/.tools --no-save --silent puppeteer-core@24.15.0
fi

npx prisma db push --skip-generate --accept-data-loss >/tmp/e2e-prisma.log

npx next dev -p "$PORT" -H 127.0.0.1 > /tmp/e2e-soal-server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 90); do
  if curl -sf -o /dev/null --max-time 3 "http://127.0.0.1:$PORT/login"; then break; fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "Server uji gagal. Ekor log:" >&2
    tail -30 /tmp/e2e-soal-server.log >&2
    exit 2
  fi
  sleep 1
done

export E2E_BASE="http://127.0.0.1:$PORT"
npx tsx e2e/soal-murid.ts
