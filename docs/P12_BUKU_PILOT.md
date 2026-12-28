# P12 Buku Interaktif — pilot Kelas IV
QR asli /b/KODE tidak berubah. Indeks draft #309 digunakan, 629 kode unik SD. Hanya konten Kelas IV disertakan dalam pilot: 10 konten pendamping (salah satunya contoh teks, bukan video), 6 rekaman belum tersedia, 613 kode belum tersedia. Tidak ada PPT/kunci jawaban/ujian atau klaim akses Premium, unggahan, grade, XP. Seluruh rute peserta wajib lolos getUser() yang berlaku.
 
QA wajib sebelum merge: CI/typecheck/build, login email/Google, pendaftaran dengan verifikasi email/consent aktif, founder MFA, expired session, unknown codes, cek semua 94 QR dan tampilan fisik Android. Uji tidak memakai akun/SMTP produksi, pembayaran, atau data riil. Provisioning/role/consent tidak berubah; handoff next dibatasi namespace dan pola kode valid. Hanya pilot, belum untuk rilis produksi.

### QA sintetis auth
`npm run test:auth-provisioning-security` (dipanggil oleh workflow CI; hasil fixture baru belum diverifikasi) mencakup handler callback dan complete-role asli dengan Supabase/DB buatan, guard keanggotaan asli, QR return, penolakan consent/kedaluwarsa/identitas Auth-only/dihapus, founder MFA, role, dan fallback. Kontrak halaman confirm/pilih-peran diperiksa statis; bukan browser E2E. Tidak membutuhkan akun, Supabase atau SMTP nyata. Hasil CI dan uji browser/HP tetap harus diperiksa sebelum merge.

### Gerbang browser terisolasi
Workflow `Student verification integration` menggunakan PostgreSQL dan GoTrue Docker yang sudah ada. `node scripts/qa-p12-buku.mjs` menjalankan Next dev nyata pada loopback dengan koneksi SDK lewat proxy auth lokal: semua akses browser eksternal diblokir, token signup admin dibuat tanpa mengirim email. Uji rute QR, password guru, konfirmasi dummy dan pemilihan peran murid, penolakan consent pending/cabut, fallback callback, UI 320/360/768 px. Ini bukan pengujian Google, SMTP, Android fisik atau jaringan produksi. Hasil belum lulus sampai workflow baru terbukti selesai.
