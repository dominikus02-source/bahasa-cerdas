# Webinar Literasi Bernalar

Pendaftaran publik di `/webinar/literasi-bernalar`. Pembayaran Rp25.000 lewat Midtrans Snap yang sudah dipakai BahasaCerdas. Setelah lunas, peserta mendapat Premium 1 bulan pada akun yang sama.

## Yang dipakai ulang

- Akun: sesi yang sedang masuk, atau akun baru peran GURU lewat Supabase Auth (kunci layanan). Akun yang sudah ada wajib masuk dulu. Kata sandi akun lama tidak pernah diubah.
- Pembayaran: `createMidtransSnapTransaction`, tanda tangan `verifyMidtransSignature`, dan prosesor `processVerifiedMidtransNotification` di `/api/payment/webhook`.
- Premium: `User.isPremium`, `premiumPlan = PRO`, `premiumUntil` ditumpuk bila masih aktif. Guru mendapat 500 kredit AI bulan berjalan. Murid dan Umum tidak mendapat kredit AI.

## Migrasi

Jalankan di basis data produksi (idempoten hanya jika tabel belum ada):

`prisma/migrations/20261201140000_webinar_literasi_bernalar/migration.sql`

Tanpa migrasi ini, halaman publik tetap tampil, tetapi tombol bayar menjawab bahwa pendaftaran belum siap.

## Uji bayar sandbox sebelum 5 Desember

Jendela bawaan tertutup sampai 5 Desember 2026 pukul 00.00 WIB. Untuk satu uji sungguhan sebelum tanggal itu:

1. Set `MIDTRANS_IS_PRODUCTION=false` dan `NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION=false` bersama kunci sandbox (`SB-…`). Mode server dan klien harus sama.
2. Set `WEBINAR_REGISTRATION_OPENS_AT=2026-12-01T00:00:00+07:00` di lingkungan yang diuji, lalu muat ulang proses. Variabel ini menimpa tanggal di basis data. Cabut variabel itu setelah uji agar publik tetap tertutup sampai 5 Desember.
3. Buka `/webinar/literasi-bernalar`, isi formulir, bayar di Snap sandbox (QRIS, virtual account, atau dompet).
4. Webhook produksi/staging harus mengarah ke `https://www.bahasacerdas.com/api/payment/webhook` (bukan domain apex). Snap juga mengirim `X-Override-Notification` ke URL itu.
5. Halaman `/webinar/literasi-bernalar/konfirmasi` menarik status dari Midtrans bila webhook terlambat. Pesanan yang sama tidak membuat tagihan kedua.
6. Di admin `/admin/webinar` (pendiri atau ADMIN): cek status lunas, isi tautan ruang https, kode kehadiran, lalu kirim pengingat H-1.

Kartu uji Midtrans sandbox mengikuti dokumentasi Midtrans (misalnya QRIS simulator di halaman Snap). Jangan memakai kunci produksi untuk uji ini.

## Surel dan WhatsApp

Surel konfirmasi dan pengingat memakai API Resend bila `RESEND_API_KEY` terisi, atau bila `SMTP_USER=resend` dan `SMTP_PASS` adalah kunci Resend. Pengirim memakai `EMAIL_FROM`. Tanpa kunci, pembayaran tetap lunas dan status surel menjadi `SKIPPED_NO_PROVIDER`. Tombol admin "Kirim ulang konfirmasi" mengirim yang belum terkirim.

Tidak ada integrasi WhatsApp. Statusnya `PLACEHOLDER`. Pesan disiapkan di server dan tidak dikirim.

## Sertifikat

Model: pendaftaran lunas → kode kehadiran menandai hadir → formulir evaluasi → nomor `BC-WB-2026-……`. Formulir ada di `/webinar/literasi-bernalar/evaluasi`. Kode diatur di admin.

Pengembalian dana Midtrans mengubah status pendaftaran menjadi `REFUNDED` dan tidak mencabut Premium secara otomatis, karena masa bisa sudah ditumpuk dengan paket lain.
