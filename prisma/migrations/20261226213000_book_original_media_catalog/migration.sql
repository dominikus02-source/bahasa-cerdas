-- Media asli siswa (QR): metadata saja; file tetap di volume aplikasi privat.
-- Tidak mengubah tabel produk, entitlement, serial, bucket, atau ACL produksi.
CREATE SCHEMA bc_book_media;
REVOKE ALL ON SCHEMA bc_book_media FROM PUBLIC;
CREATE TABLE bc_book_media.asset (
  id uuid PRIMARY KEY,
  kode text NOT NULL CHECK (kode ~ '^BC-[A-Z0-9-]{3,45}$'),
  edisi text NOT NULL CHECK (edisi IN ('U','K','UK')),
  media_kind text NOT NULL CHECK (media_kind IN ('audio','video')),
  mime text NOT NULL CHECK (
    (media_kind='video' AND mime='video/mp4') OR
    (media_kind='audio' AND mime IN ('audio/mpeg','audio/mp4','audio/wav'))
  ),
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 33554432),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'UPLOADING' CHECK (status IN ('UPLOADING','PENDING','VERIFIED','PUBLISHED','RETIRED','FAILED')),
  uploaded_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_by text,
  verified_at timestamptz,
  review_reference text CHECK (review_reference ~ '^[A-Za-z0-9_-]{6,80}$'),
  published_by text,
  published_at timestamptz,
  retired_by text,
  retired_at timestamptz,
  CHECK (status NOT IN ('VERIFIED','PUBLISHED') OR
    (verified_by IS NOT NULL AND verified_by <> uploaded_by AND verified_at IS NOT NULL AND review_reference IS NOT NULL)),
  CHECK (status <> 'PUBLISHED' OR (published_by IS NOT NULL AND published_at IS NOT NULL)),
  CHECK (status <> 'RETIRED' OR (retired_by IS NOT NULL AND retired_at IS NOT NULL))
);
CREATE INDEX bc_book_media_lookup ON bc_book_media.asset (kode,created_at DESC);
CREATE UNIQUE INDEX bc_book_media_published_slot ON bc_book_media.asset(kode,edisi) WHERE status='PUBLISHED';
ALTER TABLE bc_book_media.asset ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bc_book_media.asset FROM PUBLIC;
-- No public policy. Service DB owner only, same approach as existing private serial and guardian metadata.
