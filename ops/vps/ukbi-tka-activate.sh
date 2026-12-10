#!/usr/bin/env bash
# Aktivasi durasi TKA dan 68 butir yang sudah disetujui pemilik.
# Dipanggil dari GitHub Actions lewat SSH. Jangan set -x. Jangan cetak env.
set -euo pipefail

MODE="${MODE:-dry-run}"
REPO_DIR="${REPO_DIR:-/opt/bahasacerdas/apps/bahasa-cerdas}"
CONFIG_DIR="${BC_CONFIG_DIR:-/opt/bahasacerdas/config}"
WEB_CONTAINER="${BC_WEB_CONTAINER:-bahasacerdas-prod-web-1}"
DB_CONTAINER="${BC_DB_CONTAINER:-supabase-db}"
BACKUP_ROOT="${BC_ACTIVATE_BACKUP_ROOT:-/opt/bahasacerdas/backups/ukbi-tka-activate}"

die() { echo "STOP: $*" >&2; exit 1; }

case "$MODE" in
  dry-run|apply|rollback) ;;
  *) die "mode harus dry-run, apply, atau rollback" ;;
esac

if [[ "$MODE" == "rollback" ]]; then
  [[ "${BACKUP_PATH:-}" =~ ^/opt/bahasacerdas/backups/ukbi-tka-activate/[0-9]{8}-[0-9]{6}$ ]] \
    || die "backup_path tidak sah"
  [[ -f "$BACKUP_PATH/paket.csv" && -f "$BACKUP_PATH/tka.csv" && -f "$BACKUP_PATH/ukbi.csv" ]] \
    || die "berkas cadangan tidak lengkap"
fi

exec 9>/tmp/bahasacerdas-deploy.lock
flock -w 2400 9 || die "menunggu kunci deploy terlalu lama"

cd "$REPO_DIR"
echo "VPS commit: $(git -C "$REPO_DIR" rev-parse --short HEAD)"

db_url() {
  local env
  env="$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$WEB_CONTAINER" 2>/dev/null </dev/null || cat "$CONFIG_DIR/web.env")"
  { grep -m1 '^DIRECT_URL=' <<<"$env" || grep -m1 '^DATABASE_URL=' <<<"$env"; } \
    | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
}

DB_URL="$(db_url)"
[[ "$DB_URL" =~ ^postgres(ql)?:// ]] || die "DIRECT_URL/DATABASE_URL tidak ditemukan"
mapfile -t DBP < <(python3 -c 'import sys;from urllib.parse import urlparse,unquote;u=urlparse(sys.argv[1]);print(unquote(u.username or "postgres"));print(unquote(u.password or ""))' "$DB_URL" </dev/null)
DB_USER="${DBP[0]}"
export PGPASSWORD="${DBP[1]}"
unset DB_URL DBP
PSQL=(docker exec -i -e PGPASSWORD "$DB_CONTAINER" psql -X -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1)

sql() { "${PSQL[@]}" -Atc "$1" </dev/null; }
copy_out() { "${PSQL[@]}" -c "$1" </dev/null; }

PAKET_TYPES="'TKA_SD','TKA_SMP','TKA_SMA','TKA_UTBK','TKA_GURU','TKA_GURU_SIMULASI','TKA_GURU_LATIHAN'"
TKA_WHERE="id LIKE 'BC-TKA-%2026%' OR id LIKE 'BC-TKA-IX-ASLI-2026-%' OR id LIKE 'BC-TKA-SMP-SOALTKA-%' OR source = 'SOAL_TKA_KELAS_IX_DOCX'"
UKBI_WHERE="id LIKE 'BC-UKBI-%AUDIO-2026%'"

backup() {
  local dir="$BACKUP_ROOT/$(date -u +%Y%m%d-%H%M%S)"
  install -d -m 700 "$BACKUP_ROOT" "$dir"
  copy_out "COPY (SELECT id, type, title, duration FROM \"PaketKompetensi\" WHERE type IN ($PAKET_TYPES) ORDER BY type, title) TO STDOUT WITH CSV HEADER" \
    > "$dir/paket.csv"
  copy_out "COPY (SELECT id, \"isActive\", \"isVerified\", COALESCE(source, '') FROM \"TKAQuestion\" WHERE $TKA_WHERE ORDER BY id) TO STDOUT WITH CSV HEADER" \
    > "$dir/tka.csv"
  copy_out "COPY (SELECT id, \"isActive\", \"isVerified\", COALESCE(\"audioUrl\", '') FROM \"UKBIQuestion\" WHERE $UKBI_WHERE ORDER BY id) TO STDOUT WITH CSV HEADER" \
    > "$dir/ukbi.csv"
  chmod 600 "$dir"/*.csv
  echo "backup_path=$dir"
  echo "paket_rows=$(($(wc -l < "$dir/paket.csv") - 1))"
  echo "tka_rows=$(($(wc -l < "$dir/tka.csv") - 1))"
  echo "ukbi_rows=$(($(wc -l < "$dir/ukbi.csv") - 1))"
  BACKUP_DIR="$dir"
}

preview() {
  echo "---- durasi sekarang ----"
  copy_out "COPY (SELECT type, duration, COUNT(*) FROM \"PaketKompetensi\" WHERE type IN ($PAKET_TYPES) GROUP BY type, duration ORDER BY type, duration) TO STDOUT WITH CSV HEADER"
  echo "---- butir JSON approved ----"
  python3 - <<'PY'
import json, pathlib, sys
root = pathlib.Path("/opt/bahasacerdas/apps/bahasa-cerdas/data/question-bank")
files = [
    root/"tka/sd/membaca/set-bentuk-001.json",
    root/"tka/smp/membaca/set-bentuk-001.json",
    root/"tka/sma/membaca/set-bentuk-001.json",
    root/"tka/smp/soal-tka-ix/set-001.json",
    root/"ukbi/sd/mendengarkan/set-audio-001.json",
    root/"ukbi/smp/mendengarkan/set-audio-001.json",
    root/"ukbi/sma/mendengarkan/set-audio-001.json",
    root/"ukbi/guru/mendengarkan/set-audio-001.json",
]
n = 0
for f in files:
    data = json.loads(f.read_text())
    got = sum(1 for q in data["questions"] if q.get("status") == "approved")
    print(f"{f.name} approved={got} total={len(data['questions'])}")
    n += got
print(f"approved_total={n}")
if n != 68:
    sys.exit("JSON approved bukan 68")
PY
  echo "copied_ix_active=$(sql "SELECT COUNT(*) FROM \"TKAQuestion\" WHERE \"isActive\" = true AND (source = 'SOAL_TKA_KELAS_IX_DOCX' OR id LIKE 'BC-TKA-SMP-SOALTKA-%')")"
  echo "---- simulasi penuh yang akan diubah ----"
  copy_out "COPY (SELECT type, mode, title, duration FROM \"PaketKompetensi\" WHERE (type IN ('TKA_SD','TKA_SMP') AND mode = 'SIMULASI' AND duration IS DISTINCT FROM 60) OR (type = 'TKA_SMA' AND mode = 'SIMULASI' AND duration IS DISTINCT FROM 45) ORDER BY type, title) TO STDOUT WITH CSV HEADER"
  echo "---- latihan satu seksi yang tetap ----"
  copy_out "COPY (SELECT type, mode, title, duration FROM \"PaketKompetensi\" WHERE type IN ('TKA_SD','TKA_SMP','TKA_SMA') AND mode = 'LATIHAN' ORDER BY type, title) TO STDOUT WITH CSV HEADER"
}

verify() {
  echo "---- verifikasi durasi ----"
  copy_out "COPY (SELECT type, duration, COUNT(*) FROM \"PaketKompetensi\" WHERE type IN ($PAKET_TYPES) GROUP BY type, duration ORDER BY type, duration) TO STDOUT WITH CSV HEADER"
  local sd smp sma latihan
  sd="$(sql "SELECT COUNT(*) FROM \"PaketKompetensi\" WHERE type = 'TKA_SD' AND mode = 'SIMULASI' AND duration IS DISTINCT FROM 60")"
  smp="$(sql "SELECT COUNT(*) FROM \"PaketKompetensi\" WHERE type = 'TKA_SMP' AND mode = 'SIMULASI' AND duration IS DISTINCT FROM 60")"
  sma="$(sql "SELECT COUNT(*) FROM \"PaketKompetensi\" WHERE type = 'TKA_SMA' AND mode = 'SIMULASI' AND duration IS DISTINCT FROM 45")"
  [[ "$sd" == "0" && "$smp" == "0" && "$sma" == "0" ]] || die "durasi simulasi SD/SMP/SMA tidak sesuai"
  latihan="$(sql "SELECT COUNT(*) FROM \"PaketKompetensi\" WHERE type IN ('TKA_SMP','TKA_SMA') AND mode = 'LATIHAN' AND duration = 35")"
  [[ "$latihan" == "2" ]] || die "latihan 35 menit berubah"
  python3 - "$BACKUP_DIR/paket.csv" <<'PY'
import csv, sys
want = []
with open(sys.argv[1], newline="") as f:
    for row in csv.DictReader(f):
        if row["type"] in {"TKA_UTBK", "TKA_GURU", "TKA_GURU_SIMULASI", "TKA_GURU_LATIHAN"}:
            want.append((row["id"], row["type"], row["duration"]))
print(f"utbk_guru_backup_rows={len(want)}")
open("/tmp/ukbi-tka-utbk-guru.ids", "w").write("".join(f"{i}\t{t}\t{d}\n" for i, t, d in want))
PY
  while IFS=$'\t' read -r id typ dur; do
    [[ -n "${id:-}" ]] || continue
    id="${id//\'/\'\'}"
    now="$(sql "SELECT duration FROM \"PaketKompetensi\" WHERE id = '$id'")"
    [[ "$now" == "$dur" ]] || die "durasi $typ berubah dari cadangan"
  done < /tmp/ukbi-tka-utbk-guru.ids
  rm -f /tmp/ukbi-tka-utbk-guru.ids
  echo "tka_2026_active=$(sql "SELECT COUNT(*) FROM \"TKAQuestion\" WHERE \"isActive\" = true AND (id LIKE 'BC-TKA-%2026%' OR id LIKE 'BC-TKA-IX-ASLI-2026-%')")"
  echo "ukbi_audio_2026_active=$(sql "SELECT COUNT(*) FROM \"UKBIQuestion\" WHERE \"isActive\" = true AND id LIKE 'BC-UKBI-%AUDIO-2026%'")"
  echo "copied_ix_active=$(sql "SELECT COUNT(*) FROM \"TKAQuestion\" WHERE \"isActive\" = true AND (source = 'SOAL_TKA_KELAS_IX_DOCX' OR id LIKE 'BC-TKA-SMP-SOALTKA-%')")"
  local copied
  copied="$(sql "SELECT COUNT(*) FROM \"TKAQuestion\" WHERE \"isActive\" = true AND (source = 'SOAL_TKA_KELAS_IX_DOCX' OR id LIKE 'BC-TKA-SMP-SOALTKA-%')")"
  [[ "$copied" == "0" ]] || die "baris salinan lama masih aktif"
}

apply_sql() {
  # Salinan prisma/migrations/manual/2026-12-07_tka_duration.sql.
  # Dibawa skrip ini supaya apply tidak membaca berkas lama di checkout VPS.
  "${PSQL[@]}" <<'SQL'
BEGIN;
UPDATE "PaketKompetensi"
SET duration = 60,
    "updatedAt" = NOW()
WHERE type IN ('TKA_SD', 'TKA_SMP')
  AND mode = 'SIMULASI'
  AND duration IS DISTINCT FROM 60;

UPDATE "PaketKompetensi"
SET duration = 45,
    "updatedAt" = NOW()
WHERE type = 'TKA_SMA'
  AND mode = 'SIMULASI'
  AND duration IS DISTINCT FROM 45;
COMMIT;
SQL
}

seed_apply() {
  local net=()
  if docker inspect "$WEB_CONTAINER" >/dev/null 2>&1 </dev/null; then
    net=(--network "container:$WEB_CONTAINER")
  fi
  docker run --rm "${net[@]}" \
    --env-file "$CONFIG_DIR/web.env" \
    -e NPM_CONFIG_UPDATE_NOTIFIER=false \
    -v "$REPO_DIR":/src:ro \
    node:22-bookworm-slim \
    bash -lc 'apt-get update -y && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/* && mkdir -p /app && tar -C /src --exclude node_modules --exclude .next -cf - . | tar -C /app -xf - && cd /app && npm ci --ignore-scripts --include=dev && npx prisma generate && npx tsx scripts/seed-tka-all-tracks.ts --execute && npx tsx scripts/seed-ukbi-lean-bank.ts --execute' \
    </dev/null
}

retire_copied() {
  sql "UPDATE \"TKAQuestion\" SET \"isActive\" = false, \"updatedAt\" = NOW() WHERE \"isActive\" = true AND (source = 'SOAL_TKA_KELAS_IX_DOCX' OR id LIKE 'BC-TKA-SMP-SOALTKA-%')" >/dev/null
}

rollback() {
  local src="${BACKUP_PATH:-$BACKUP_DIR}"
  echo "rollback_from=$src"
  {
    echo "BEGIN;"
    echo "CREATE TEMP TABLE bc_paket (id text, type text, title text, duration int);"
    echo "COPY bc_paket FROM STDIN WITH CSV HEADER;"
    cat "$src/paket.csv"
    printf '%s\n' '\.'
    echo 'UPDATE "PaketKompetensi" p SET duration = b.duration, "updatedAt" = NOW() FROM bc_paket b WHERE p.id = b.id;'
    echo "CREATE TEMP TABLE bc_tka (id text, active boolean, verified boolean, source text);"
    echo "COPY bc_tka FROM STDIN WITH CSV HEADER;"
    cat "$src/tka.csv"
    printf '%s\n' '\.'
    echo 'UPDATE "TKAQuestion" q SET "isActive" = b.active, "isVerified" = b.verified, "updatedAt" = NOW() FROM bc_tka b WHERE q.id = b.id;'
    echo 'UPDATE "TKAQuestion" SET "isActive" = false, "updatedAt" = NOW() WHERE (id LIKE '\''BC-TKA-%2026%'\'' OR id LIKE '\''BC-TKA-IX-ASLI-2026-%'\'') AND id NOT IN (SELECT id FROM bc_tka);'
    echo "CREATE TEMP TABLE bc_ukbi (id text, active boolean, verified boolean, audio text);"
    echo "COPY bc_ukbi FROM STDIN WITH CSV HEADER;"
    cat "$src/ukbi.csv"
    printf '%s\n' '\.'
    echo 'UPDATE "UKBIQuestion" q SET "isActive" = b.active, "isVerified" = b.verified, "audioUrl" = NULLIF(b.audio, '\'''\''), "updatedAt" = NOW() FROM bc_ukbi b WHERE q.id = b.id;'
    echo 'UPDATE "UKBIQuestion" SET "isActive" = false, "updatedAt" = NOW() WHERE id LIKE '\''BC-UKBI-%AUDIO-2026%'\'' AND id NOT IN (SELECT id FROM bc_ukbi);'
    echo "COMMIT;"
  } | "${PSQL[@]}"
  echo "rollback_selesai"
}

case "$MODE" in
  dry-run)
    backup
    preview
    echo "dry-run: tidak ada penulisan basis data"
    ;;
  apply)
    backup
    preview
    if ! { apply_sql && seed_apply && retire_copied && verify; }; then
      echo "apply gagal, mengembalikan cadangan" >&2
      BACKUP_PATH="$BACKUP_DIR"
      rollback || true
      exit 1
    fi
    echo "apply_selesai backup_path=$BACKUP_DIR"
    ;;
  rollback)
    rollback
    ;;
esac
