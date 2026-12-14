# Runbook aktivasi durasi dan butir UKBI/TKA

Untuk pemilik. Agen tidak menjalankan SQL ini ke produksi dan tidak menggabungkan PR.

PR: https://github.com/dominikus02-source/bahasa-cerdas/pull/315

Cabang: `cursor/ukbi-tka-ujian-c73f`

## 0. Yang tidak dilakukan otomatis

- Jangan menggabungkan PR sebelum tinjauan selesai.
- Jangan menjalankan `prisma/migrations/manual/2026-12-07_tka_duration.sql` ke basis data produksi dari pipeline.
- Jangan menganggap `readyToActivate: true` sebagai persetujuan ahli. Status butir tetap `needs-review` sampai ahli mengubahnya.
- UTBK dan paket TKA Guru tidak diubah durasinya.

## 1. Gabungkan PR

Satu PR, dasar `main`. Tidak bergantung pada PR lain.

1. Tunggu CI pada kepala cabang hijau: build, smoke, dan Android visual QA.
2. Gabungkan `cursor/ukbi-tka-ujian-c73f` ke `main` lewat GitHub.
3. Deploy produksi mengikuti alur yang sudah ada (push `main` menjalankan deploy VPS). Kode baru belum mengubah durasi paket yang sudah tersimpan dan belum mengaktifkan butir baru.

Rollback: kembalikan commit gabungan di `main` (`git revert` pada commit gabungan, lalu push). Durasi dan butir di basis data belum berubah pada langkah ini, jadi tidak ada SQL balik.

## 2. Durasi paket TKA

Berkas: `prisma/migrations/manual/2026-12-07_tka_duration.sql`

Hanya paket `mode = SIMULASI`. `TKA_SD` dan `TKA_SMP` menjadi 60 menit, `TKA_SMA` menjadi 45 menit.

Dari pratinjau produksi 10 Desember 2026, yang berubah:

| Jenis | Mode | Durasi sekarang | Baris | Menjadi |
| --- | --- | --- | --- | --- |
| TKA_SMP | SIMULASI | 90 | 2 | 60 |
| TKA_SMA | SIMULASI | 120 | 2 | 45 |
| TKA_SD | SIMULASI | 60 | semua baris SD | tetap 60 |

Yang tidak diubah: latihan satu seksi `mode = LATIHAN` selama 35 menit (1 baris SMP, "Latihan TKA - SMP (Literasi Membaca)"; 1 baris SMA, "Latihan TKA - SMA (Literasi Membaca)"). UTBK tetap 120. Guru tetap 90. Perintah memakai `IS DISTINCT FROM`, jadi aman diulang.

1. Cadangkan baris yang akan berubah:

```sql
SELECT id, title, type, duration
FROM "PaketKompetensi"
WHERE type IN ('TKA_SD', 'TKA_SMP', 'TKA_SMA');
```

Simpan hasilnya.

2. Jalankan berkas SQL di editor SQL produksi.

3. Cek:

```sql
SELECT type, duration, COUNT(*)
FROM "PaketKompetensi"
WHERE type IN ('TKA_SD', 'TKA_SMP', 'TKA_SMA', 'TKA_UTBK', 'TKA_GURU')
GROUP BY type, duration
ORDER BY type, duration;
```

Simulasi penuh SD dan SMP harus 60. Simulasi penuh SMA harus 45. Dua latihan 35 menit harus tetap 35. UTBK dan Guru harus tetap seperti angka cadangan.

Rollback: kembalikan `duration` dari hasil cadangan, per `id`.

```sql
UPDATE "PaketKompetensi"
SET duration = <angka cadangan>, "updatedAt" = NOW()
WHERE id = '<id cadangan>';
```

Sesi yang sudah berjalan menyimpan `expiresAt` sendiri. Mengubah durasi tidak memendekkan sisa waktu sesi yang sudah dibuat.

## 3. Menanam butir yang sudah ditinjau

Butir baru ada di JSON dan berstatus `needs-review`. Seed biasa menulisnya dengan `isActive` false. Ujian hanya mengambil butir aktif, jadi butir itu tidak muncul.

Daftar dan catatan: `docs/TINJAUAN_BUTIR_UKBI_TKA_2026-12-09.md`

Jangan memakai `--include-needs-review` sebelum ahli manusia setuju. Tanda `readyToActivate` bukan persetujuan itu.

Setelah ahli setuju untuk satu berkas:

1. Ubah `status` butir yang disetujui dari `needs-review` menjadi `approved` di JSON. Biarkan yang ditolak tetap `needs-review`.
2. Cadangkan id yang akan berubah:

```sql
SELECT id, "isActive", "isVerified"
FROM "TKAQuestion"
WHERE id LIKE 'BC-TKA-%2026%' OR id LIKE 'BC-TKA-IX-ASLI-2026-%';

SELECT id, "isActive", "audioUrl"
FROM "UKBIQuestion"
WHERE id LIKE 'BC-UKBI-%-AUDIO-2026-%';
```

3. Tanam, tanpa mengaktifkan yang masih `needs-review`:

```bash
npx tsx scripts/seed-tka-all-tracks.ts --execute
npx tsx scripts/seed-ukbi-lean-bank.ts --execute
```

Butir `approved` menjadi aktif. Butir dengar tanpa `audioUrl` tetap nonaktif. Butir SMA yang masih `needs-review` tetap nonaktif.

Rollback butir: set `isActive` kembali ke nilai cadangan untuk id tersebut, atau jalankan seed lagi setelah JSON dikembalikan ke `needs-review`.

Audio Guru dan jenjang lain sudah berupa berkas `public/audio/ukbi/*.mp3`. Mengulang suara: `npm run audio:ukbi-listening` (butuh `pip install edge-tts`, tanpa kunci API). Jangan mengganti berkas itu dengan audio kosong.

## 4. Urutan yang disarankan

1. Gabungkan PR dan biarkan deploy selesai.
2. Jalankan SQL durasi, lalu cek hasilnya.
3. Setelah ahli menandatangani, ubah status JSON yang disetujui, lalu seed.

Langkah 2 dan 3 saling lepas. Durasi boleh diubah tanpa mengaktifkan butir baru.
