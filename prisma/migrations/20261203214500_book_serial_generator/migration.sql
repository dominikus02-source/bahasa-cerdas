CREATE SCHEMA IF NOT EXISTS bc_book_serial;
REVOKE ALL ON SCHEMA bc_book_serial FROM PUBLIC;

CREATE TABLE bc_book_serial.batch (
  id UUID PRIMARY KEY,
  actor TEXT NOT NULL,
  request_id UUID NOT NULL,
  kode_buku TEXT NOT NULL CHECK (kode_buku ~ '^[A-Z0-9][A-Z0-9-]{2,49}$'),
  judul TEXT NOT NULL CHECK (length(judul) BETWEEN 1 AND 120),
  edisi TEXT NOT NULL CHECK (length(edisi) BETWEEN 1 AND 50),
  jumlah INTEGER NOT NULL CHECK (jumlah BETWEEN 1 AND 10000),
  manfaat TEXT NOT NULL CHECK (manfaat IN ('BUKU_SAJA', 'PREMIUM_1_BULAN')),
  encrypted_csv BYTEA NOT NULL,
  dibuat TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (actor, request_id)
);

CREATE TABLE bc_book_serial.code (
  digest TEXT PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
  batch_id UUID NOT NULL REFERENCES bc_book_serial.batch(id) ON DELETE RESTRICT,
  label INTEGER NOT NULL CHECK (label BETWEEN 1 AND 10000),
  UNIQUE (batch_id, label)
);
ALTER TABLE bc_book_serial.batch ENABLE ROW LEVEL SECURITY;
ALTER TABLE bc_book_serial.code ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA bc_book_serial FROM PUBLIC;
