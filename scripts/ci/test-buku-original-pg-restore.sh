#!/usr/bin/env bash
# CI-only: disposable local Postgres, synthetic catalog and file. No host DB access.
set -euo pipefail
[[ "${CI:-}" == true && "${GITHUB_ACTIONS:-}" == true ]] || { echo "CI-only fixture"; exit 1; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
T="$(mktemp -d)"
NAME="bc-media-restore-ci-$RANDOM-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
umask 077
mkdir "$T/media"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=synthetic -e POSTGRES_DB=source_db postgres:16 >/dev/null
# The official postgres image first starts a Unix-socket-only bootstrap
# server, then shuts it down and starts the final TCP-listening server.
# Check an authenticated query over TCP, not pg_isready on the socket.
for i in {1..60}; do
  if ready="$(timeout 5s docker exec -e PGPASSWORD=synthetic -e PGCONNECT_TIMEOUT=2 "$NAME" \
    psql -h 127.0.0.1 -U postgres -d source_db -X -At -v ON_ERROR_STOP=1 \
    -c 'SELECT 1;' 2>"$T/ready.log")" && [[ "$ready" == 1 ]]; then
    break
  fi
  if [[ "$i" == 60 ]]; then
    echo "Disposable PostgreSQL did not accept authenticated TCP queries." >&2
    cat "$T/ready.log" >&2
    docker logs --tail 80 "$NAME" >&2 || true
    exit 1
  fi
  sleep 1
done
rm -f "$T/ready.log"
psql_db() { docker exec -i "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d "$1" "${@:2}"; }
psql_db source_db < "$ROOT/prisma/migrations/20261226213000_book_original_media_catalog/migration.sql" >/dev/null
id=00000000-0000-4000-8000-000000000001
printf synthetic > "$T/media/$id.media"
sha="$(sha256sum "$T/media/$id.media" | cut -d' ' -f1)"
psql_db source_db -c "INSERT INTO bc_book_media.asset(id,kode,edisi,media_kind,mime,size_bytes,sha256,status,uploaded_by) VALUES ('$id','BC-K4-SYNTH','UK','audio','audio/mpeg',9,'$sha','PENDING','fixture-only');" >/dev/null
QUERY="SELECT COALESCE(json_agg(json_build_object('id',id,'sha256',sha256,'size_bytes',size_bytes,'status',status) ORDER BY id),'[]'::json) FROM bc_book_media.asset;"
psql_db source_db -Atc "$QUERY" > "$T/catalog.json"
docker exec "$NAME" pg_dump -U postgres -d source_db --format=custom --schema=bc_book_media > "$T/catalog.dump"
python3 - "$T" <<'PY'
from pathlib import Path
import hashlib,json,sys
p=Path(sys.argv[1])
(p/"manifest.json").write_text(json.dumps({n:hashlib.sha256((p/n).read_bytes()).hexdigest() for n in ("catalog.json","catalog.dump")}))
PY
python3 "$ROOT/ops/vps/verify-buku-original-snapshot.py" "$T"
psql_db source_db -c 'CREATE DATABASE restored_db;' >/dev/null
docker exec -i "$NAME" pg_restore --exit-on-error -U postgres -d restored_db < "$T/catalog.dump"
psql_db restored_db -Atc "$QUERY" > "$T/restored.json"
cmp "$T/catalog.json" "$T/restored.json"
[[ "$(psql_db restored_db -Atc "SELECT relrowsecurity FROM pg_class WHERE oid='bc_book_media.asset'::regclass;")" == t ]]
[[ "$(psql_db restored_db -Atc "SELECT count(*) FROM pg_indexes WHERE schemaname='bc_book_media' AND indexname='bc_book_media_published_slot';")" == 1 ]]
mkdir "$T/restored"
cp -a "$T/catalog.json" "$T/catalog.dump" "$T/manifest.json" "$T/media" "$T/restored/"
python3 "$ROOT/ops/vps/verify-buku-original-snapshot.py" "$T/restored"
echo "Actual PostgreSQL isolated catalog pg_dump/pg_restore and media snapshot verifier passed."
