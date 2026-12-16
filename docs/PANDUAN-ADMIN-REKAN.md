# Panduan admin · Program Rekan

Untuk admin penerbit. Teks ini bukan izin untuk menggabungkan ke `main` atau mengunggah berkas ke produksi.

## Apa yang hidup di mana

- Halaman publik "Keunggulan Buku BCI" ada di repo Publikasi-BC, folder `rekan/` dan salinannya `dist/rekan/`. Isinya file statis. Pengunjung hanya melihat cuplikan yang memang sudah ditayangkan.
- Masuk, rak, izin, dan berkas utuh ada di aplikasi BahasaCerdas, jalur `/rekan`.
- Identitas diambil dari sesi yang sudah ada (`getUser`). Tidak ada login baru.
- Master tetap di penyimpanan privat tim (bukan di git). Yang disajikan ke peramban adalah JPEG halaman atau slide, setelah server mengizinkan permintaan itu.
- Akar berkas lokal: variabel `REKAN_STORAGE_ROOT`. Alternatif belakangan: bucket privat Supabase `rekan-materi` dengan `REKAN_STORAGE=supabase`. Jangan membuat bucket atau mengunggah sebelum CEO menyetujui.

## Siapa boleh apa

| Pengguna | Rak dan buku siswa / PPT | Buku guru, kunci, catatan presenter |
|---|---|---|
| Tamu | Tidak | Tidak |
| Pengajuan menunggu atau dicabut | Tidak | Tidak |
| Rekan aktif | Boleh, varian bawaan Full Color | Hanya jika admin mencentang izinnya |
| Admin atau founder | Boleh mengizinkan dan membuka di mode kerja | Disembunyikan di mode presentasi |

Mode presentasi (`/rekan/saji?mode=klien`) menolak buku guru, kunci, dan catatan presenter meskipun izinnya ada. Penolakan ada di server, bukan hanya di tombol.

## Menyetujui rekan

1. Orang masuk ke `https://www.bahasacerdas.com/login?next=/rekan` lalu mengirim nama dan sekolah.
2. Admin membuka `/rekan`, bagian "Kelola rekan".
3. Setujui atau Cabut. Centang izin hanya bila orang itu memang boleh membawa buku guru, kunci jawaban, atau catatan presenter.
4. Status dicabut langsung menutup berkas pada permintaan berikutnya.

## Memasukkan berkas

1. Render halaman menjadi JPEG `001.jpg`, `002.jpg`, … (paling besar 4 MiB). Jangan menyalin PDF atau PPTX ke folder tayang. Alat render yang sudah ada: `scripts/render-founder-ppt-slides.py` dan pemeriksa `scripts/check-buku-reader-bundle.py`.
2. Siapkan manifest. Contoh kosong: `docs/contoh-manifest-rekan.json`.
3. Kolom: `judul`, `jenjang` (`sd`/`smp`/`sma`), `kelas`, `edisi` (`umum`/`kk`), `varian` (bawaan `full_color`), `bab`, `versi`, `sumber_id` (id berkas, bukan tautan), `status` (`siap`, `hilang`, `menunggu`, `ditolak`), `objek` (jalur relatif), `jumlah`, `judul_bab`, `pasangan`.
   - `halaman_bab` (opsional, khusus PPT): halaman awal bab itu di buku pasangan. Dipakai tombol "Ke PPT Bab N" dari buku dan "Ke buku" dari PPT.
   - PPT dipasangkan dengan Buku Siswa Full Color dari kelas dan edisi yang sama, jadi `varian` PPT `full_color`.
   - Slide berlabel "Khusus guru" tidak ikut folder PPT. Slide itu masuk aset `kunci_jawaban` (kode `...-PPT-NN-KUNCI`). Catatan pembicara masuk aset `catatan_presenter` (kode `...-PPT-NN-CATATAN`), satu gambar per slide klien. Keduanya ditolak server di mode presentasi.
   - Buku Guru SMA (Gabungan) memakai satu folder yang sama untuk baris `umum` dan `kk`.
4. `versi_manifest` harus `1`.
5. Cek tanpa menulis apa pun:

```sh
node --import tsx scripts/rekan-impor.mjs --manifest berkas.json
```

6. Menyalin JPEG ke akar lokal di luar repo, lalu memeriksa jumlahnya:

```sh
REKAN_STORAGE_ROOT=/jalur/privat node --import tsx scripts/rekan-impor.mjs --manifest berkas.json --salin-dari /jalur/render --periksa-berkas
```

7. Menulis baris ke basis data hanya boleh ke localhost:

```sh
node --import tsx scripts/rekan-impor.mjs --manifest berkas.json --execute
```

Jika host basis data bukan localhost, perintah berhenti. Tidak ada unggah ke bucket produksi di importer ini.

Bila `status` bukan `siap`, atau berkasnya tidak ada, layar menampilkan status itu. Edisi lain tidak dipakai sebagai pengganti.

## Uji lokal

```sh
npm run test:rekan
node --import tsx scripts/rekan-pratinjau.mjs
```

Buka `http://127.0.0.1:4177/rekan`. Pilih Aktif, cari judul, buka buku, pindah halaman, buka PPT pasangan, lalu Mode Presentasi. Berkas di pratinjau adalah gambar uji, bukan master.

Pratinjau dengan master asli (basis data lokal dan JPEG hasil render di luar repo). Login tetap disimulasikan:

```sh
REKAN_PRATINJAU_ASLI=1 DATABASE_URL=postgresql://postgres@127.0.0.1:54329/rekan_lokal \
REKAN_STORAGE_ROOT=/jalur/privat/storage node --import tsx scripts/rekan-pratinjau.mjs
```

Perintah berhenti bila basis data bukan localhost atau `REKAN_STORAGE_ROOT` ada di dalam repo.

Tabel produksi belum dibuat. SQL ada di `prisma/migrations/manual/2026-12-15_rekan_portal.sql` supaya deploy VPS tidak menjalankannya sendiri.

## Produksi (VPS)

- Berkas tayang: folder privat `/opt/bahasacerdas/data/rekan-materi` di VPS (di luar jalur Caddy, tidak bisa dibaca pengguna lain). Compose memasangnya baca saja ke `/run/rekan-materi` dan mengisi `REKAN_STORAGE_ROOT`. Folder wajib ada sebelum deploy; bila tidak, container baru gagal naik dan deploy kembali ke image lama.
- Impor baris: buat SQL dari manifest tanpa koneksi basis data, uji dengan ROLLBACK, lalu COMMIT lewat `psql` di container basis data:

```sh
node --import tsx scripts/rekan-impor.mjs --manifest berkas.json --sql-keluar /jalur/privat/uji.sql --akhir rollback
node --import tsx scripts/rekan-impor.mjs --manifest berkas.json --sql-keluar /jalur/privat/impor.sql
```

  SQL hanya berisi upsert ke `rekan_aset` per kode, tanpa DELETE. Simpan berkas SQL dan sha256-nya sebagai jejak audit, di luar git.
- Penampil buku: gaya flipbook. Layar lebar menampilkan dua halaman (sampul sendiri), ponsel satu halaman. Balik halaman dengan geser, seret, klik sisi halaman, atau panah. Bila pengguna memilih gerak dikurangi, halaman bergeser tanpa lipatan 3D. Hanya halaman di sekitar posisi yang diambil dari server.

## Rilis

Belum. Menggabungkan ke `main` memicu deploy VPS. Jangan gabung, jangan jalankan SQL di produksi, dan jangan unggah JPEG sebelum CEO menyetujui. Halaman publik Publikasi juga belum dirilis ke domain; GitHub tidak menayangkan Sites.

## Aturan keras

- Jangan taruh buku utuh, PPT utuh, kunci jawaban, catatan presenter, atau tautan Drive di git atau `dist/`.
- Setiap gambar lewat pemeriksaan server. Menyembunyikan tombol bukan pengamanan.
- Jangan menjanjikan bahwa tangkapan layar bisa dicegah.
- Jangan mengubah pembayaran, inti auth, atau tabel lama. Tambahan hanya tabel rekan.

## Panduan Rekan

- Halaman `/rekan/panduan` dan unduhan PDF `/api/rekan/panduan/<proposal|pegangan>` hanya untuk rekan aktif dan admin. Tamu diarahkan ke login; pengajuan menunggu atau dicabut ditolak di server.
- Isi halaman ada di `lib/rekan/panduan-isi.ts`. Ubah teks di sana.
- PDF tidak disimpan di git. Letakkan di folder privat di luar repo dan di luar jalur publik:
  - `<REKAN_STORAGE_ROOT>/panduan/proposal-kemitraan-pendidikan-2027-2028.pdf`
  - `<REKAN_STORAGE_ROOT>/panduan/buku-pegangan-agen-rekan-1.1.pdf`
  - Atau folder lain lewat `REKAN_PANDUAN_ROOT` (folder `panduan` di dalamnya).
- Di VPS, akar berkas tayang adalah `/opt/bahasacerdas/data/rekan-materi`. Menyalin PDF ke sana adalah penulisan ke produksi dan perlu persetujuan CEO. Sebelum PDF ada, tombol unduh menjawab "Berkas belum tersedia."
- Pratinjau lokal: `REKAN_STORAGE_ROOT=/jalur/privat node --import tsx scripts/rekan-panduan-pratinjau.tsx`. Uji: `node --import tsx --test scripts/test-rekan-panduan.mjs`.
