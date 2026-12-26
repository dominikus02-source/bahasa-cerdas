# Koneksi QR Jelajah Kata dan Cakrawala Kata

## Sumber dan cakupan
Indeks ini diturunkan dari paket FINAL buku siswa BCI v2, edisi Umum dan Khusus, bukan dari tebakan pola kode atau daftar naskah lama PR #291. URL cetak dibiarkan utuh, `https://www.bahasacerdas.com/b/KODE`. Buku siswa, file cetak, barcode fisik dan ISBN tidak diubah.

| Kelas | Seri | Kode unik |
|---|---|---:|
| VII | Jelajah Kata | 97 |
| VIII | Jelajah Kata | 98 |
| IX | Jelajah Kata | 72 |
| X | Cakrawala Kata | 34 |
| XI | Cakrawala Kata | 37 |
| XII | Cakrawala Kata | 39 |
| Total | | 377 |

Audit PDF: 1.068 simbol QR SMP pada 12 PDF versi Dua Tinta dan Full Color berhasil didekode, set kode dan posisi halaman kedua versi sama. Seluruh 480 simbol QR SMA pada 12 PDF (4 varian per kelas) didekode dan cocok dengan kode cetak.

Kode kedua edisi yang sama disatukan, dengan folio masing-masing. QR video yang berulang di buku SMA tidak membuat entri tambahan. Indeks SD 629 tetap terpisah (pilot Kelas IV: 10 aktif, 6 menunggu rekaman). Total kode terindeks 1.006.

## Status materi
Semua 377 kode punya pendamping teks. Dari jumlah itu, 111 adalah panduan mandiri yang dapat digunakan, 52 menunggu media yang sesuai, dan 214 menunggu fitur/paket khusus (termasuk TKA/ujian, gim, dan AI). Tidak satu pun media diklaim tersedia tanpa aset terverifikasi. Ketiga angka adalah status pendamping pada kandidat, bukan hasil QA produksi.

## Perilaku dan batasan
- Pengunjung yang memindai QR masuk ke login dengan tujuan kode asli; akses member memakai gerbang yang sudah ada. Aturan persetujuan wali maupun serial/Premium/PPT guru tidak diubah.
- Setiap kode terindeks menampilkan seri, kelas, bagian, judul, edisi dan panduan teks yang relevan dengan bab serta aktivitas cetak. Panduan checklist tidak menyimpan identitas, progres, hasil, suara, foto, nilai atau status pengumpulan.
- Panduan teks bukan pengganti video, audio, paket gim, LKS digital, penilaian, AI, atau upload. Media dan paket khusus yang belum diverifikasi ditandai apa adanya. Tidak mengalihkan TKA A/B ke simulasi generik atau memberi kunci jawaban.
- Tidak mengklaim akses guru ke PPT/hak komersial baru. Tidak membuka kode naskah usang yang tidak terdapat pada PDF final.
- Uji unit: `npx tsx scripts/test-p12-buku-pilot.ts`, `npx tsx scripts/test-buku-menengah.ts`. Uji browser terisolasi di student-verification-integration, tanpa akun murid produksi. Pindai hardcopy di HP Android/iOS fisik tetap uji lapangan terpisah.

## Tahap dummy interaktif
- Aktivitas mandiri berjalan di browser, dengan kuis berumpan balik, susun kartu, pilah kategori, kamus mini, refleksi, dan checklist. Tidak ada penyimpanan hasil/identitas, tidak ada nilai guru.
- 98 video visual pendamping (47 SD, 36 SMP, 15 SMA), 960×540 H.264, tanpa narasi, sekitar 30 detik; total sekitar 9,84 MB. Contoh Felix Kelas IV yang sudah tayang tidak diubah. Ditayangkan hanya melalui endpoint server yang memeriksa anggota (termasuk consent) dan kode, tanpa URL PDF/Drive privat. Semua file dicek SHA256, format dan decode. Video bukan rekaman tur/model/suara asli; transkrip hemat kuota tersedia. Kode audio fantasi SMP serta 59 kode audio SD memiliki simakan rekaan dengan pilihan suara Bahasa Indonesia lokal jika perangkat memilikinya. Satu kode lagu SD tidak dibuat ulang. Naskah asli dari dua edisi tidak disimpan di repo publik; narasi manusia yang disetujui dan penyimpanan privat masih diperlukan. Pilihan suara sintetis tidak dianggap rekaman asli.
- NARA: kode aktivitas tepat mengisi draf topik; pengguna tetap memilih kirim, aturan AI/role/consent lama berlaku. Untuk Karya, murid menuju editor jenis karya yang sesuai tanpa unggahan otomatis. Panduan Guru untuk 15 kode BAB hanya ditautkan kepada guru/founder sesuai topik, bukan hak PPT/bonus. UJI/SUMATIF membuka latihan mandiri dan tautan Tugasku jika guru menugaskan; TKA A/B IX dan XII memiliki latihan simulasi pendamping baru BCI, 30 soal dan 75 menit per paket, bukan soal TKA pemerintah atau salinan paket asli tercetak.
- Penilaian guru, rekaman/original media, paket khusus CBT, multiplayer, aktivasi hak buku dan APK tidak diubah/diaktifkan otomatis. Sebelum dummy dinyatakan siap: pindai fisik dengan HP, uji akun murid berizin dan guru, cek rute yang benar serta data/hasil yang sungguh terhubung.

- Audit SD juga mencakup 24 PDF final v2 (2.470 simbol, 629 kode unik, apex dialihkan ke www; tidak mengubah QR). 619 pendamping tambahan (termasuk 18 materi draf yang cocok sumber) dan 10 materi aktif lama. Seluruh 1.006 kode UI punya panduan atau aktivitas pendamping; angka tersebut bukan jumlah tugas resmi, media asli, atau paket digital berskor yang sudah diverifikasi.

## Simulasi pendamping TKA IX/XII
Empat paket A/B masing-masing 30 butir, timer 75 menit, 12 PG + 10 PGK + 8 kategori Benar/Salah (masing-masing tiga pernyataan). 24 kelompok bacaan orisinal, 120 soal, pembahasan dan hasil mandiri setelah selesai. Penandaan ragu, navigasi, konfirmasi selesai, auto-finish pada waktu habis. Tidak memakai naskah soal/answer key asli, tidak mengirim jawaban atau nilai ke guru, tidak menyimpan hasil saat reload. Paket pemerintah atau CBT resmi yang persis disebut buku belum diverifikasi. Uji kunci, kategori, timer, dan browser sintetik sebelum rilis.
