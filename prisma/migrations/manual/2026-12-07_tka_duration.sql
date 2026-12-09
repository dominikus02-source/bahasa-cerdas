-- Durasi TKA Bahasa Indonesia sesuai Kepmendikdasmen 95/M/2025.
-- SD dan SMP: 60 menit. SMA: 45 menit.
-- TKA_UTBK, TKA_GURU, TKA_GURU_SIMULASI, dan TKA_GURU_LATIHAN TIDAK diubah.
--
-- JANGAN dijalankan ke produksi dari agen ini.
-- Terapkan manual lewat SQL editor setelah tinjauan pemilik.
-- Idempoten: hanya baris yang durasinya masih beda.
-- Jam ujian memakai kolom duration (satu jam untuk seluruh paket).

UPDATE "PaketKompetensi"
SET duration = 60,
    "updatedAt" = NOW()
WHERE type IN ('TKA_SD', 'TKA_SMP')
  AND duration IS DISTINCT FROM 60;

UPDATE "PaketKompetensi"
SET duration = 45,
    "updatedAt" = NOW()
WHERE type = 'TKA_SMA'
  AND duration IS DISTINCT FROM 45;
