-- Program Rekan. Tabel tambahan saja.
-- File ini di folder manual supaya deploy VPS TIDAK menjalankannya.
-- Jangan dijalankan di produksi sebelum CEO menyetujui.
-- Setelah disetujui: psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/manual/2026-12-15_rekan_portal.sql

CREATE TABLE IF NOT EXISTS rekan_agen (
  id text PRIMARY KEY,
  "userId" text NOT NULL UNIQUE REFERENCES "User"(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'aktif', 'dicabut')),
  nama text NOT NULL CHECK (char_length(nama) BETWEEN 1 AND 120),
  sekolah text CHECK (sekolah IS NULL OR char_length(sekolah) BETWEEN 1 AND 160),
  "disetujuiPada" timestamptz,
  "dicabutPada" timestamptz,
  "disetujuiOleh" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rekan_izin (
  id text PRIMARY KEY,
  "agenId" text NOT NULL REFERENCES rekan_agen(id) ON DELETE CASCADE,
  izin text NOT NULL CHECK (izin IN ('buku_guru', 'kunci_jawaban', 'catatan_presenter')),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("agenId", izin)
);

CREATE TABLE IF NOT EXISTS rekan_aset (
  id text PRIMARY KEY,
  kode text NOT NULL UNIQUE CHECK (kode ~ '^[A-Z0-9][A-Z0-9-]{2,80}$'),
  judul text NOT NULL CHECK (char_length(judul) BETWEEN 1 AND 120),
  jenjang text NOT NULL CHECK (jenjang IN ('sd', 'smp', 'sma')),
  kelas integer NOT NULL CHECK (kelas BETWEEN 1 AND 12),
  edisi text NOT NULL CHECK (edisi IN ('umum', 'kk')),
  varian text NOT NULL CHECK (varian ~ '^[a-z0-9_]{1,32}$'),
  bab integer CHECK (bab IS NULL OR bab BETWEEN 1 AND 40),
  versi text NOT NULL CHECK (char_length(versi) BETWEEN 1 AND 40),
  jenis text NOT NULL CHECK (jenis IN ('buku_siswa', 'ppt', 'buku_guru', 'kunci_jawaban', 'catatan_presenter')),
  status text NOT NULL CHECK (status IN ('siap', 'hilang', 'menunggu', 'ditolak')),
  "sumberId" text CHECK (
    "sumberId" IS NULL OR (
      char_length("sumberId") BETWEEN 1 AND 128
      AND "sumberId" !~ '://'
      AND "sumberId" !~* 'drive\.google'
      AND "sumberId" !~* 'docs\.google'
    )
  ),
  objek text CHECK (
    objek IS NULL OR (
      objek !~ '\.\.'
      AND objek !~ '://'
      AND objek !~ '^/'
      AND objek ~ '^[a-z0-9][a-z0-9_./-]{0,180}$'
    )
  ),
  jumlah integer CHECK (jumlah IS NULL OR jumlah BETWEEN 1 AND 600),
  "judulBab" text CHECK ("judulBab" IS NULL OR char_length("judulBab") <= 160),
  pasangan text CHECK (pasangan IS NULL OR pasangan ~ '^[A-Z0-9][A-Z0-9-]{2,80}$'),
  "halamanBab" integer CHECK ("halamanBab" IS NULL OR "halamanBab" BETWEEN 1 AND 600),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (jenjang = 'sd' AND kelas BETWEEN 1 AND 6)
    OR (jenjang = 'smp' AND kelas BETWEEN 7 AND 9)
    OR (jenjang = 'sma' AND kelas BETWEEN 10 AND 12)
  ),
  CHECK (status <> 'siap' OR (objek IS NOT NULL AND jumlah IS NOT NULL))
);

-- Aman diulang bila tabel sudah ada dari versi sebelumnya.
ALTER TABLE rekan_aset ADD COLUMN IF NOT EXISTS "halamanBab" integer CHECK ("halamanBab" IS NULL OR "halamanBab" BETWEEN 1 AND 600);

CREATE INDEX IF NOT EXISTS rekan_agen_status_idx ON rekan_agen (status);
CREATE INDEX IF NOT EXISTS rekan_aset_saring_idx ON rekan_aset (jenjang, kelas, edisi, varian);

ALTER TABLE rekan_agen ENABLE ROW LEVEL SECURITY;
ALTER TABLE rekan_izin ENABLE ROW LEVEL SECURITY;
ALTER TABLE rekan_aset ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rekan_agen, rekan_izin, rekan_aset FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON rekan_agen, rekan_izin, rekan_aset FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON rekan_agen, rekan_izin, rekan_aset FROM authenticated';
  END IF;
END $$;
