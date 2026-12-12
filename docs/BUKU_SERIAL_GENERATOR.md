# Generator nomor seri buku

Tahap admin, terpisah dari indeks QR, penukaran serial, Buku Saya, hak akses PPT, dan tagihan.

- Satu alur untuk berbagai buku: kode produk (SKU/identitas edisi), judul/kelas, edisi, jumlah 1 sampai 10.000, serta pilihan manfaat. Banyak batch dapat dibuat untuk satu edisi. SKU diisi admin; belum disinkronkan dari katalog.
- Opsi manfaat dikunci pada saat batch dibuat: `BUKU_SAJA` atau `PREMIUM_1_BULAN`. Default operasi adalah Buku saja; pilot Kelas IV memilih Premium 1 bulan.
- Pratinjau hanya menampilkan rincian dan format contoh. Pembuatan menyimpan batch dan seluruh digest serial sebagai satu transaksi. Percobaan ulang dari pratinjau yang sama idempoten per operator.
- Nomor acak 16 karakter Base32 (80 bit) tidak sama dengan QR materi/ISBN. CSV disimpan terenkripsi AES-256-GCM; paket publik/daftar batch tidak pernah memuat kode lengkap. File unduhan CSV dari sesi admin adalah teks biasa; simpan privat dan bungkus dalam arsip terenkripsi sebelum diteruskan. Belum ada pengiriman atau pengemasan otomatis.
- Akses awal hanya super founder melalui pengaman yang sudah ada; tambahan validasi origin dan konfirmasi untuk aksi POST. Unduhan tidak dapat dicache dan melalui audit admin. Tidak ada jalur penukaran kode, perubahan Premium aktual, maupun pengiriman percetakan pada tahap ini.
- Rute /admin/buku-interaktif. Generator nonaktif bila `BC_BUKU_SERIAL_KEY_HEX` belum diatur. Jangan meletakkan kunci di repo/log; simpan privat dan siapkan pemulihan/rotasi sebelum produksi. Pastikan skema PostgreSQL privat dan di luar daftar schema yang diterbitkan melalui API. Verifikasi akses pemilik DB dan buktikan peran biasa ditolak di lingkungan uji. Jangan jalankan migrasi produksi sebagai bagian dari demo.
- Sebelum kode dicetak: hubungkan katalog master untuk mengunci SKU/edisi, uji autentikasi browser, konfirmasi cara ekspor aman dengan PIC, rekonsiliasi label, baru terapkan rilis batch dan penukaran tunggal dengan tes transaksi Premium yang melindungi masa aktif sebelumnya.

Lihat [pilot rilis dan klaim](BUKU_SERIAL_PILOT.md) untuk uji edisi Kelas IV yang terpisah dari produksi.
