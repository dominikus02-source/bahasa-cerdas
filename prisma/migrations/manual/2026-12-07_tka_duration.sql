-- Durasi simulasi penuh TKA Bahasa Indonesia, Kepmendikdasmen 95/M/2025.
-- Hanya mode SIMULASI: SD dan SMP 60 menit, SMA 45 menit.
--
-- Yang berubah (pratinjau produksi 2026-12-10, tiga dry-run):
--   TKA_SMP mode SIMULASI, durasi 90, 2 baris  -> 60
--     salah satunya "Simulasi TKA - SMP (Kelas 9)"
--   TKA_SMA mode SIMULASI, durasi 120, 2 baris -> 45
--     salah satunya "Simulasi TKA - SMA (Kelas 12)"
--   TKA_SD mode SIMULASI sudah 60 -> 0 baris
--
-- Yang tidak diubah:
--   mode LATIHAN 35 menit, 1 baris SMP dan 1 baris SMA.
--   Itu latihan satu seksi ("Latihan TKA - SMP/SMA (Literasi Membaca)"),
--   bukan simulasi penuh. Jam 35 menit adalah batas seksi itu.
--   TKA_UTBK (120), TKA_GURU (90), TKA_GURU_SIMULASI, TKA_GURU_LATIHAN.
--
-- Idempoten: hanya baris SIMULASI yang durasinya masih beda.
-- Skrip VPS menyalin perintah ini ke dalam transaksi. Jangan ubah salah satu saja.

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
