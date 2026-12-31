#!/usr/bin/env bash
# Terapkan migrasi absensi JUMPA di VPS produksi.
# Dipanggil dari GitHub Actions lewat SSH. Jangan set -x. Jangan cetak env.
set -euo pipefail

SQL_PATH="${SQL_PATH:-}"
REPO_DIR="${REPO_DIR:-/opt/bahasacerdas/apps/bahasa-cerdas}"
CONFIG_DIR="${BC_CONFIG_DIR:-/opt/bahasacerdas/config}"
WEB_CONTAINER="${BC_WEB_CONTAINER:-bahasacerdas-prod-web-1}"
DB_CONTAINER="${BC_DB_CONTAINER:-supabase-db}"
BACKUP_ROOT="${BC_ABSENSI_BACKUP_ROOT:-/opt/bahasacerdas/backups/jumpa-absensi}"

die() { echo "STOP: $*" >&2; exit 1; }

[[ -n "$SQL_PATH" && -f "$SQL_PATH" ]] || die "berkas SQL tidak ada"

# Hanya pernyataan aditif. Tolak perubahan yang menulis ulang data lama.
if grep -Eiq '^[[:space:]]*(DROP|TRUNCATE|DELETE|UPDATE|INSERT)[[:space:]]' "$SQL_PATH"; then
  die "SQL bukan aditif"
fi
grep -q 'CREATE TABLE IF NOT EXISTS "JumpaAttendanceOverride"' "$SQL_PATH" || die "SQL tidak membuat JumpaAttendanceOverride"
grep -q 'CREATE TABLE IF NOT EXISTS "JumpaAttendanceAudit"' "$SQL_PATH" || die "SQL tidak membuat JumpaAttendanceAudit"
echo "sql_additive=yes"

exec 9>/tmp/bahasacerdas-deploy.lock
flock -w 2400 9 || die "menunggu kunci deploy terlalu lama"

echo "VPS commit: $(git -C "$REPO_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"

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

[[ "$(sql "select to_regclass('public.\"JumpaRoom\"') is not null")" == "t" ]] || die "tabel JumpaRoom belum ada"
[[ "$(sql "select count(*) from information_schema.columns where table_schema='public' and table_name='JumpaParticipant' and column_name in ('firstJoinedAt','totalSeconds')")" == "2" ]] \
  || die "kolom kehadiran JumpaParticipant belum lengkap"

backup_table() {
  local table="$1" dir="$2"
  local exists
  exists="$(sql "select to_regclass('public.\"$table\"') is not null")"
  if [[ "$exists" != "t" ]]; then
    echo "backup_${table}=absent"
    return 0
  fi
  "${PSQL[@]}" -c "COPY (SELECT * FROM \"$table\") TO STDOUT WITH CSV HEADER" </dev/null > "$dir/${table}.csv"
  chmod 600 "$dir/${table}.csv"
  echo "backup_${table}_rows=$(($(wc -l < "$dir/${table}.csv") - 1))"
}

BACKUP_DIR="$BACKUP_ROOT/$(date -u +%Y%m%d-%H%M%S)"
install -d -m 700 "$BACKUP_ROOT" "$BACKUP_DIR"
backup_table JumpaAttendanceOverride "$BACKUP_DIR"
backup_table JumpaAttendanceAudit "$BACKUP_DIR"
echo "backup_path=$BACKUP_DIR"

"${PSQL[@]}" --single-transaction -f - < "$SQL_PATH" || die "migrasi gagal, transaksi dibatalkan"

verify_table() {
  local table="$1"
  local exists rls rows
  exists="$(sql "select to_regclass('public.\"$table\"') is not null")"
  [[ "$exists" == "t" ]] || die "tabel $table tidak ada setelah migrasi"
  rls="$(sql "select relrowsecurity from pg_class where relname = '$table'")"
  [[ "$rls" == "t" ]] || die "RLS $table tidak aktif"
  rows="$(sql "select count(*) from \"$table\"")"
  echo "table_${table}=ada rows=${rows} rls=aktif"
}

verify_table JumpaAttendanceOverride
verify_table JumpaAttendanceAudit

echo "kolom_JumpaAttendanceOverride=$(sql "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='JumpaAttendanceOverride'")"
echo "kolom_JumpaAttendanceAudit=$(sql "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='JumpaAttendanceAudit'")"

need_cols() {
  local table="$1" want="$2" got
  got="$(sql "select count(*) from information_schema.columns where table_schema='public' and table_name='$table' and column_name in ($want)")"
  echo "kolom_${table}_cocok=${got}"
}

need_cols JumpaAttendanceOverride "'id','roomId','userId','status','note','changedById','changedAt'"
need_cols JumpaAttendanceAudit "'id','roomId','userId','fromStatus','toStatus','changedById','createdAt'"

[[ "$(sql "select count(*) from information_schema.columns where table_schema='public' and table_name='JumpaAttendanceOverride' and column_name in ('id','roomId','userId','status','note','changedById','changedAt')")" == "7" ]] \
  || die "kolom JumpaAttendanceOverride tidak lengkap"
[[ "$(sql "select count(*) from information_schema.columns where table_schema='public' and table_name='JumpaAttendanceAudit' and column_name in ('id','roomId','userId','fromStatus','toStatus','changedById','createdAt')")" == "7" ]] \
  || die "kolom JumpaAttendanceAudit tidak lengkap"

echo "apply_selesai"
