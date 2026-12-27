# Media asli buku — katalog editorial privat

Scope: 160 kode dengan kategori utama audio/video dalam indeks Buku Interaktif (108 SD + 52 SMP/SMA), bukan penerbitan file guru atau teks buku penuh. Barcode, folio, serial, entitlement PPT, Premium, persetujuan wali, serta 98 video pendamping tetap tidak berubah. Kategori gabungan Reader + Audio memakai slot audio; reader/e-book tetap jalur terpisah. Kode SD B6 yang mencetak Audio + Video tetap slot kategori utama audio, bukan klaim video kedua telah tersedia.

## Alur editorial
1. Founder/admin masuk lewat sesi aplikasi (termasuk gerbang MFA founder yang sudah berlaku) dan membuka **Konten & Buku → Media asli buku**. Pilih kode cetak yang persis ada, edisi U/K atau UK hanya jika kode benar-benar berlaku kedua edisi. Kode Jam Pasir Nenek Laras membutuhkan dua slot U dan K; opsi UK dilarang karena naskahnya berbeda.
2. Unggah berkas max 32 MiB. Video MP4; audio MP3, M4A/MP4 audio, atau WAV PCM. Untuk kompatibilitas pemutar disarankan H.264 + AAC dan MP3. Server memeriksa jumlah byte, SHA-256, media signature dan struktur dasar (bukan sertifikasi codec). Tidak menggunakan nama file dari browser, tidak menaruh berkas di public/ atau GitHub.
3. Versi baru **PENDING**, tidak dapat dilihat anggota. Peninjau admin/founder yang berbeda dari pengunggah memutar berkas secara penuh di pratinjau privat, memeriksa kode/isi, edisi, hak publikasi, privasi, dan kualitas; untuk UK harus memastikan isi kedua edisi benar-benar identik. Sertakan referensi pemeriksaan internal tanpa data personal. Baru menjadi **VERIFIED**.
4. Founder menayangkan setelah konfirmasi ketik KONFIRMASI. Penggantian versi tayang hanya pada slot kode+edisi persis, atomik. Konfirmasi mengikat versi tayang yang dilihat; jika berubah, tindakan kedua ditolak. Slot bersama UK tidak dapat berdampingan dengan U/K: hentikan publikasi yang konflik terlebih dahulu secara sadar. Versi sebelumnya tetap tayang selama calon versi menunggu tinjauan, lalu RETIRED saat penggantian berhasil.
5. Anggota memperoleh pemutar hanya untuk edisi yang mempunyai berkas PUBLISHED yang valid. Endpoint versi immutable mewajibkan sesi server yang sah dengan gerbang persetujuan wali yang sudah ada; akses guru/serial/Premium khusus tidak dilewati. GET/HEAD dan Range didukung, private no-store, same-origin. Jika media tidak ada/rusak/ditarik, pendamping lama tetap tersedia. Ini kontrol akses server, bukan DRM: anggota berizin masih bisa merekam layar atau menyalin respons.

## Infrastruktur (belum diaktifkan atau diterapkan)
Migrasi aditif `20261226213000_book_original_media_catalog` membuat skema privat `bc_book_media` dengan RLS tanpa kebijakan umum. Katalog memakai koneksi DB server, bukan upload publik `lib/upload.ts` (fungsi itu menyetel bucket public dan tidak aman untuk media belum tayang). Pola file mengikuti pemeriksaan path server-only pada `lib/buku/founder-runtime.ts`, tetapi volume writable baru harus terpisah dari mount buku dan PPT yang readonly.

Default **nonaktif**; fitur pendamping dan QR tetap dapat digunakan tanpa perubahan konfigurasi. Sebelum aktivasi, pemilik deployment yang berwenang harus menyiapkan direktori persisten khusus di luar web root dan jalur Caddy/static, mis. lokasi host terisolasi /opt/bahasacerdas/private/buku-original, dimiliki UID/GID runtime nextjs (Dockerfile.web: 1001/1001), mode 0700, bind mount hanya pada proses web yang sah sebagai /run/bc-buku-original. Jangan auto-create di deployment dan jangan menambah bucket/ACL umum. Pastikan kapasitas, cadangan serta izin volume; hanya jika sudah ada dan aman, tetapkan env runtime **BC_BUKU_ORIGINAL_MEDIA=1** dan **BC_BUKU_ORIGINAL_MEDIA_ROOT=/run/bc-buku-original**. Produksi menolak path lain, symlink, path buku/PPT/Rekan/public dan mode group/world-accessible. Tidak menyetel env, mount, atau kredensial produksi melalui perubahan ini. Gagal aman jika volume tidak ada, DB belum migrasi, integritas gagal, atau ruang tidak aman.

Quota katalog 2 GiB termasuk riwayat/unggahan yang belum tuntas; setiap file maksimum 32 MiB. Saat produksi, upload ditolak jika ruang bebas setelah reservasi kurang dari 12 GB. Cadangkan metadata dan berkas immutable sebagai pasangan konsisten; uji restore dengan file sintetik. Versi RETIRED tetap ada privat, tidak dihapus otomatis. Jika UPLOADING tertinggal karena I/O/DB terputus, sistem tidak menayangkan/menghapus bytes tak pasti; operator meninjau ID, SHA-256, ukuran, status dan ruang disk dengan prosedur pemulihan yang disetujui. Jangan menghapus riwayat/berkas tanpa verifikasi dan persetujuan khusus.

## QA
- Fixture sintetik lokal: PGlite dengan migrasi sesungguhnya, query katalog dan handler GET/POST/PATCH/HEAD, private filesystem. Lulus: 160 kode persis, split U/K, MIME/signature, checksum/size, origin, auth facade (getUser null untuk sesi pending/revoked), no self-review, founder confirm, penayangan edisi tepat, stale/racing promotion CAS, Range/suffix/416, pinned immutable version, tamper sama ukuran, symlink, disabled fallback, RLS reader read/insert denied.
- Uji GitHub Actions `Buku media asli QA` menyiapkan PostgreSQL 16 loopback **bc_original_media_ci** disposable dan media sintetik (warna solid/audio hening), menerapkan hanya migrasi aditif, menjalankan fixture handler yang sama dan membuktikan RLS secara terisolasi. Tidak konek database produksi, tidak menayangkan rekaman sungguhan atau data murid.
- Pemutar pada browser/perangkat nyata, kualitas narasi asli bahasa Indonesia, bukti hak pakai, mount/backup/restore nyata serta smoke production tetap gate terpisah. Tidak klaim media asli yang belum direkam atau diproduksi sudah tayang.

## Jalur operator opt-in (belum diaktifkan)

Overlay `ops/vps/compose.buku-original.yml` dipakai hanya jika pemilik deployment
secara eksplisit menempatkan file reguler `$BC_CONFIG_DIR/buku-original.enabled`
berisi satu baris `1` (default konfigurasi /opt/bahasacerdas/config). Jangan taruh
flag ini di Git. Siapkan direktori host **tetap**
`/opt/bahasacerdas/private/buku-original` di luar jalur publik, mode 0700,
UID:GID 1001:1001 dan tanpa symlink. Parent directory harus dapat ditelusuri
operator yang berwenang; tidak boleh menyediakan akses ke isi media bagi publik.
Preflight deployment menolak marker tidak sah, mount hilang/tidak kanonik,
kepemilikan/mode salah, atau ruang bebas di bawah 12.000.000.000 byte. Compose
tidak membuat direktori. Tanpa marker, jalur deploy reguler tidak berubah.
Rollback menggunakan overlay yang sama bila marker aktif; kapasitas rendah
tidak menghalangi rollback image, namun aplikasi tetap menolak unggahan bila
ruang tidak aman. Jangan hapus marker atau volume saat deployment berlangsung.

**Gate sebelum memasang marker:** otorisasi operator, review konfigurasi normal
deployment (termasuk semua jalur recreate web dan salinan skrip rollback yang
terpasang; pastikan /usr/local/bin/bcrollback sudah diperbarui secara terpisah
sesuai BCROLLBACK.md sebelum aktivasi), mount dan UID diuji pada staging, kapasitas/backup disepakati, backup
dan restore berikut telah berhasil serta pengujian akses ditandatangani. Jalur
deploy bridge dan primary memakai array Compose yang sama; jangan mengganti
container dengan perintah ad hoc. Jalankan `docker compose config` hanya pada
fixture lokal dengan env contoh (render produksi dapat membocorkan rahasia).
Setelah deployment, cek mount private dan UID dari metadata yang terbatas,
kesehatan web/game/DB, fail-closed saat logout, dan upload/playback sintetis di
staging terlebih dahulu. Aktivasi tidak mengunggah atau menerbitkan media.
Jangan mengaktifkan sampai seluruh gate lulus. Untuk menonaktifkan, koordinasi
operator, tunggu semua upload dan penayangan editorial selesai, hapus marker
melalui tindakan terpisah, redeploy dengan prosedur resmi; jangan hapus metadata
atau file.

### Snapshot pasangan katalog + file immutable (prosedur operator/staging)

1. Jadwalkan jendela maintenance untuk **menghentikan semua penulis katalog dan
   volume**, termasuk bridge, primary, reviewer, worker dan tugas pemeliharaan.
   Lock deployment saja tidak menghentikan request. Verifikasi tidak ada
   `UPLOADING` atau file .part/orphan sebelum mengambil snapshot. Bila ada,
   hentikan, rekonsiliasi privat secara sadar; jangan menghapus. Jangan
   menjalankan prosedur produksi dengan user DB yang tidak berwenang.
2. Di lokasi backup privat yang terpisah dari volume/media dan jalur publik,
   buat satu direktori snapshot baru dengan umask 077; gunakan media/ mode 0700.
   Saat penulis masih berhenti, gunakan koneksi admin yang sudah terotorisasi
   (jangan catat URL/kredensial) untuk `pg_dump --format=custom --schema=bc_book_media`
   ke catalog.dump. Ekspor `catalog.json` sebagai satu array JSON dengan
   `SELECT COALESCE(json_agg(json_build_object('id', id, 'sha256', sha256,
   'size_bytes', size_bytes, 'status', status) ORDER BY id), '[]'::json)
   FROM bc_book_media.asset;` melalui psql -X -At dengan ON_ERROR_STOP.
   Dump metadata lengkap mengandung identitas internal; simpan hanya di backup
   terenkripsi berizin. Salin file .media reguler yang utuh ke media/ dengan mode
   0600, tanpa mengikuti symlink. Buat manifest.json berupa objek dua nama
   catalog.json dan catalog.dump dengan nilai SHA-256 masing-masing. Semua
   metadata/file harus mode 0600, direktori snapshot/media 0700. Jalankan
   `python3 ops/vps/verify-buku-original-snapshot.py SNAPSHOT_PATH`; skrip
   **baca-saja**, memeriksa pasangan inventaris, ukuran, checksum, mode serta
   menolak semua file di luar katalog lengkap. Tidak menganggap status FAILED
   memiliki file; jika berkas tersisa pipeline menolak. Tidak menyentuh DB.
3. Jangan nyatakan backup layak dari checksum saja. Restore catalog.dump ke DB
   staging disposable kosong yang terisolasi menggunakan role staging yang
   berwenang (jangan gunakan koneksi produksi atau opsi --clean pada DB
   existing). Verifikasi DDL/index/RLS serta ulangi query ekspor katalog di DB
   restore; bandingkan seluruh array JSON dengan katalog snapshot. Salin
   direktori media ke volume staging baru berizin dan ulangi verifikasi
   ukuran/hash setiap versi. Jalankan QA akses dan streaming. Jangan melakukan
   restore/aktivasi produksi atau overwrite arsip tanpa persetujuan tersendiri.
4. Catat timestamp, checksum, jumlah aset, bukti restore dan hasil akses tanpa
   mencatat identitas pengunggah. Simpan pasangan immutable secara off-host
   terenkripsi sesuai kebijakan cadangan; jangan menggantikan backup DB utama
   atau retention web, jangan menambah penghapusan otomatis. Lanjutkan penulis
   setelah snapshot konsisten. Snapshot gagal tidak mengubah sumber; keputusan
   recovery volume/DB harus merupakan tindakan operator yang eksplisit.

Uji sintetis tersedia: `bash scripts/ci/test-buku-original-compose.sh`,
`python3 scripts/ci/test-buku-original-snapshot.py`. Fixture menguji konfigurasi
default-off, marker, path, mode dan ruang, serta validasi integritas.
Restore DB nyata, mount Docker dan backup produksi masih gate operator.


### Audit jalur recreate

`deploy.sh` juga memilih overlay yang sama karena up cron/caddy dapat
menyertakan dependency web; jalur JUMPA setup yang recreate Caddy memakai
helper identik. `redeploy-game.sh` menggunakan --no-deps untuk game saja;
`jumpa-turn-cert-sync.sh` hanya mengubah LiveKit (tidak bergantung pada web).
`maintenance.sh` dan smoke-cutover hanya membaca status Compose.
Jangan gunakan Compose manual tanpa overlay saat marker aktif. Operator
wajib memverifikasi semua skrip eksternal atau cron yang tidak ada di repo,
terutama salinan bcrollback terpasang, sebelum marker; statusnya belum diperiksa.

CI tambahan menjalankan render `docker compose config --format json` dengan
env/peta privat sintetis dan membandingkan seluruh service, env, serta mounts
(base vs overlay), termasuk Rekan read-only; tidak menjalankan volume/service.
Fixture PostgreSQL Docker CI yang sepenuhnya disposable membuat satu row dan
file sintetis, pg_dump/restore ke DB terpisah, memeriksa RLS/index serta
checksum sebelum/sesudah. Bukan uji produksi atau bukti hak media.
