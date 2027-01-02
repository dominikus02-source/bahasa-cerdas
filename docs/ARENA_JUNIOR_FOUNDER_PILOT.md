# Arena Junior — kandidat pratinjau pendiri

## Batas kandidat
- Basis audit: main `d02f6057c6e464fc81e7f525e8049cb003bd6123`.
- Jalur uji baru `/junior/pratinjau` dan submenu. Kartu Beranda Guru serta penerusan `/junior?jenjang=...` hanya aktif apabila pengguna terautentikasi merupakan founder dan bendera server `ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED=true`. Bendera default tertutup. Peran, kebijakan MFA, entitlement, dan data produksi tidak diubah.
- Pratinjau kurikulum membaca metadata dan keberadaan soal yang valid dari database. Jika suatu jenjang tidak mempunyai baris, peta dari sumber kurikulum ditampilkan sebagai rencana; semua pelajaran diberi status belum siap. Tidak ada statistik murid/simulasi progres yang ditampilkan sebagai data nyata.
- Pelajaran pratinjau memakai pengacak, penyaring kunci, dan penilai server yang sudah tersedia; revisi diperiksa. Endpoint tersendiri hanya untuk founder, tanpa tulis progres, XP, koin, atau nilai. Pemutar menunggu konfirmasi eksplisit dan menahan tap beruntun. Jalur asli tetap dirawat terpisah.
- NALAR menuju jalur pilot resmi `/nalar`, tersedia hanya pada jenjang I–IV apabila bendera/pin NALAR juga aktif; tidak membuka NALAR bagi murid atau menyalin aset privat. NALAR bukan nilai sekolah; 40 tingkat paket pilot terpisah.
- Bermain Kata pada kandidat memakai mesin asli (delapan soal per permainan, tanpa penghitung waktu), tanpa localStorage, hadiah persisten, suara perangkat, atau data akun. K1 hanya susun dan rumpang; K2–3 sedang; K4–6 tantangan. Menu TK belum diaktifkan karena bank teks tidak cukup sesuai prabaca. PAUD 3+ bersama pendamping; di bawah 3 tahun aktivitas konkret tanpa layar. Pratinjau TK menunjukkan penyelesaian, bukan nilai numerik/bintang/XP; pemeriksaan server hanya sebagai uji internal tanpa penyimpanan.

## Temuan inventaris (kode sumber, bukan status database produksi)
1. `data/arena-junior/curriculum-map.json`: 7 jenjang × 6 unit × 3 pelajaran = 126 metadata.
2. `data/arena-junior/soal-tk.ts`: 6 × 15 soal; 18 pelajaran memiliki 90 soal sumber.
3. `data/arena-junior/soal-k1.ts`: 5 × 15 soal; 15 pelajaran memiliki 75 soal sumber. Satu unit "Dengarkan & Pilih" belum memiliki bank soal/audio.
4. K2–6 baru metadata, 90 pelajaran. Total bank yang ditemukan: 33/126 pelajaran, 165 soal, 93 pelajaran belum punya bank. Ketersediaan DB produksi dan kelayakan akademik tidak diklaim.
5. Tipe soal legacy hanya pilih-gambar, pilih-teks, pilih-kata. Asesmen menyimak yang sesungguhnya membutuhkan stimulus audio dan jenis interaksi yang teruji, bukan label saja.
6. Legacy /junior memiliki tautan ke tiga gim Arena umum, target koin tetap 0, tombol premium, dan jalur vertikal panjang. Kandidat menghapus elemen ini: fokus pada pemilihan jenjang, latihan pendek, ikon/mascot resmi, unit yang bisa dibuka, status eksplisit, bebas tekanan.

## QA lokal
- `node --import tsx --test scripts/test-arena-junior-pilot.test.ts`
- `node --test scripts/test-nalar-founder-preview.mjs`
- `npm run typecheck`
- `scripts/qa-arena-junior-pilot.mts` merupakan uji E2E sengaja hanya menerima DB lokal disposable pada port 55691, database junior_ui, app loopback 3169, dan autentikasi dev fixture bawaan. Uji menggunakan akun sintetis, sumber bank, Chromium, dan data dummy. Tidak boleh dipakai untuk produksi. Perlu PostgreSQL lokal kosong, skema `prisma db push` hanya pada DB uji, serta variabel E2E dev sesuai script. Hasil screenshot bukan aset produksi.

## Gerbang kelulusan publik
- Lengkapi dan moderasi 93 pelajaran yang belum mempunyai bank; moderasi pula bank lama serta Bermain Kata, termasuk kualitas gambar dan suara; validasi CP serta instruksi menurut usia. Belum ada data efektivitas belajar anak.
- Moderasi independen audio Indonesia dan aksesibilitas alternatif untuk asesmen visual; uji fisik Android/iPad/Safari. Pratinjau bukan izin pengolahan data/profil anak.
- Integrasi student progress NALAR masih memerlukan API server-authoritative, verifikasi kelas/tahun ajaran dan consent, kebijakan idempotensi dan anti-manipulasi, serta uji lintas perangkat. Jangan menyamakan penyimpanan perangkat solo dengan nilai sekolah.
- Audit integritas jalur lama (akses prasyarat dan transaksi XP) dikerjakan terpisah. Jangan membuka akses murid atau menjalankan seed produksi hanya karena kandidat ini lulus tes teknis. Rilis internal/peran murid memerlukan persetujuan founder dan gerbang reproduksi di staging.

## Matriks pelepasan
| Jalur usia | Fokus | Otorisasi dan penilaian | Kesiapan |
|---|---|---|---|
| Di bawah 3 tahun | Kegiatan konkret dengan pendamping | Tanpa layar atau akun anak | Panduan saja |
| PAUD/TK, 3+ | Prabaca konkret, mengenal benda dan bunyi | Kegiatan pendamping; tidak ada skor, XP, bintang, atau profil adaptif anak | Pratinjau pendiri; jalur pendamping murid belum diimplementasikan |
| SD I–III | Dasar literasi, huruf, suku kata, kata, kalimat dan cerita | Kelas aktual terverifikasi server; penguatan jenjang di bawah; tidak boleh menaikkan kelas lewat URL | Pratinjau pendiri. Bank & media perlu kelulusan akademik |
| SD IV–VI | Membaca, menulis, dan bernalar dengan bukti | Kelas aktual terverifikasi; kemajuan per pengguna/pelajaran (bukan pilihan klien) | Pratinjau pendiri; bank dan persetujuan rilis belum selesai |
| SMP/SMA VII–XII | Arena reguler yang terpisah | Navigasi/entitlement Arena reguler | Tidak dimodifikasi oleh kandidat |

Pendiri dapat berpindah jenjang hanya dalam pratinjau agar dapat menelaah sumber. Untuk murid, kelas dan tahun ajaran aktual ditentukan di server, dan kemajuan penyelesaian per pengguna/pelajaran tetap berkelanjutan saat naik kelas, termasuk akses remedial pada jenjang di bawah. Tidak ada klaim bahwa persetujuan orang tua, verifikasi usia, semester, atau seluruh sekolah sudah siap. Validasi hak akses nyata, persetujuan wali, pemetaan semester, moderasi materi, serta uji fisik perangkat menjadi gerbang sebelum perluasan.

Soal menyimak/cerita gambar baru aktif bila identitas pelajaran sesuai, jenis stimulus sesuai, dan manifest/media privat lolos pemeriksaan yang sama di peta, halaman, dan endpoint. Audio diputar hanya atas tindakan pengguna; pilihan jawaban tersedia setelah selesai diputar. Storyboard seluruh frame harus termuat. Tidak ada transkrip teks pengganti, TTS perangkat, autoplay, atau klaim audio yang belum direkam. Status kehilangan media adalah belum siap, bukan lulus.

## Bukti kandidat terintegrasi (2 Januari 2027)
- QA actual Next.js + PostgreSQL terisolasi + Chromium: **74/74 pemeriksaan lulus**. Enam viewport (320×740, 390×844, 844×390, 820×1180, 1180×820, 1440×900), tombol beranda minimal 44 px, tidak ada overflow atau exception halaman. Akun uji lokal mencakup founder/guru/murid/admin; tidak memakai akun produksi.
- Delapan soal Bermain Kata hingga layar hasil tanpa data localStorage, satu pelajaran asli 5/5 diperiksa di server tanpa XP/progres, pilihan tap tidak melompat. TK menampilkan penyelesaian tanpa skor/bintang. Murid sintetis tidak dapat memilih kelas lain lewat URL.
- Stimulus media: WAV hening dan dua gambar fixture privat untuk uji codec/rute saja, bukan rekaman atau stimulus pendidikan yang disetujui. Audio selesai, ulang, tap ganda, perpindahan dan unmount lulus. Storyboard: frame terverifikasi, error ketika frame hilang, dan retry memulihkan. Balapan event load saat hidrasi ditemukan pada pengujian nyata dan diperbaiki dengan memeriksa DOM image.complete/dimensi aktual pada hidrasi/retry. Tidak ada progres murid yang tercipta.
- Regresi: 5/5 pratinjau, 5/5 akses NALAR, 24/24 bank lama; pengujian backend independen 15/15 integritas progres + 7/7 media pada DB/HTTP terisolasi. Guard warna lulus. Tipe TypeScript seluruh aplikasi lulus. Build produksi default pada sandbox awal dihentikan oleh batas sumber daya (exit 137); bukan klaim build berhasil. Tes premium G6 yang menguji nav reguler gagal identik di basis sebelumnya (tidak terkait kandidat); F3 Junior kini secara eksplisit melarang ajakan bayar langsung pada anak.
- Media harus berasal dari mount privat read-only yang dikelola penerbit; hash file dibandingkan manifest serta diperiksa MIME/kind/revisi/akses. Manifest kini mendukung pin SHA-256 eksternal; wajibkan `ARENA_JUNIOR_MEDIA_REQUIRE_MANIFEST_PIN=true` dengan digest manifest persis untuk setiap penerapan yang diizinkan. Flag media dan fitur murid tetap tertutup hingga disetujui.
- Aspek teknis sampel bank kandidat privat juga diuji pada tiga pelajaran rencana yang identitasnya tepat (15 soal, tanpa menggunakan data murid): satu menyimak K1 memutar audio privat sampai selesai, satu storyboard K2 memuat keempat gambar privat dan membuka opsi, satu bacaan K6 tampil sebagai paragraf kiri tanpa overflow di 320 px. **5/5 pemeriksaan sampel lulus**; tidak ada progres/XP atau exception halaman. Ini uji decoding dan tampilan, bukan moderasi manusia, persetujuan rilis, atau validasi kualitas pengisi suara. Konten, kunci, audio, dan gambar kandidat tidak disalin ke repositori.

## Bukti lanjutan V2 — gambar pilihan terlindung
- Pemutar menunggu semua pilihan gambar privat selesai didekode, termasuk event load yang selesai sebelum hidrasi. Jawaban dan tombol lanjut tetap dikunci jika satu frame hilang; tombol muat ulang terpisah dari pilihan. Callback dilindungi scope soal/revisi/percobaan/ulang agar hasil pemuatan lama tidak membuka soal berikut.
- QA aktual dengan manifest synthetic wajib-pinned: **78/78 pemeriksaan lulus**, menambahkan uji dua gambar terlindung, kegagalan frame mengunci semua pilihan, pemulihan lewat retry, dan perpindahan soal tanpa melewati syarat media.
- Sampel persis bank privat V2 K1: **5/5 pemeriksaan lulus**. Pin manifest Nina-v2 cocok, pin salah ditolak, 20 referensi/18 gambar unik diverifikasi hash dan tipe. Semua 5 soal dimainkan di Chromium; seluruh 20 tampilan gambar/18 unik didekode dari rute privat (bukan pengoptimal gambar publik). Simulasi gambar gagal memblokir semua jawaban; retry memulihkan. Server menilai 5/5 tanpa menyimpan XP/progres dan tidak ada exception halaman. Tidak ada konten atau gambar/cuplikan kunci yang dikomit.
- Validasi server independen media termasuk pin/opsi: 10/10, bank lama 24/24. Build V1 kode sebelum tambahan opsi/pin berhasil pada fase kompilasi Turbopack (85 detik) setelah batas CPU; worker TypeScript build kemudian SIGKILL oleh kapasitas sandbox, walaupun pemeriksaan TypeScript mandiri sebelumnya lulus. Build lengkap final tetap menjadi gerbang CI; jangan menyatakan siap produksi berdasarkan smoke lokal.
