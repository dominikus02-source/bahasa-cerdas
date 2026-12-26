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

Audit PDF: 534 simbol QR SMP pada 6 PDF versi Dua Tinta berhasil didekode; 6 PDF Full Color memiliki set kode teks dan posisi halaman yang sama. Seluruh 480 simbol QR SMA pada 12 PDF (4 varian per kelas) didekode dan cocok dengan kode cetak.

Kode kedua edisi yang sama disatukan, dengan folio masing-masing. QR video yang berulang di buku SMA tidak membuat entri tambahan. Indeks SD 629 tetap terpisah (pilot Kelas IV: 10 aktif, 6 menunggu rekaman). Total kode terindeks 1.006.

## Status materi
Semua 377 kode punya pendamping teks. Dari jumlah itu, 111 adalah panduan mandiri yang dapat digunakan, 52 menunggu media yang sesuai, dan 214 menunggu fitur/paket khusus (termasuk TKA/ujian, gim, dan AI). Tidak satu pun media diklaim tersedia tanpa aset terverifikasi. Ketiga angka adalah status pendamping pada kandidat, bukan hasil QA produksi.

## Perilaku dan batasan
- Pengunjung yang memindai QR masuk ke login dengan tujuan kode asli; akses member memakai gerbang yang sudah ada. Aturan persetujuan wali maupun serial/Premium/PPT guru tidak diubah.
- Setiap kode terindeks menampilkan seri, kelas, bagian, judul, edisi dan panduan teks yang relevan dengan bab serta aktivitas cetak. Panduan checklist tidak menyimpan identitas, progres, hasil, suara, foto, nilai atau status pengumpulan.
- Panduan teks bukan pengganti video, audio, paket gim, LKS digital, penilaian, AI, atau upload. Media dan paket khusus yang belum diverifikasi ditandai apa adanya. Tidak mengalihkan TKA A/B ke simulasi generik atau memberi kunci jawaban.
- Tidak mengklaim akses guru ke PPT/hak komersial baru. Tidak membuka kode naskah usang yang tidak terdapat pada PDF final.
- Uji unit: `npx tsx scripts/test-p12-buku-pilot.ts`, `npx tsx scripts/test-buku-menengah.ts`. Uji browser terisolasi di student-verification-integration, tanpa akun murid produksi. Pindai hardcopy di HP Android/iOS fisik tetap uji lapangan terpisah.
