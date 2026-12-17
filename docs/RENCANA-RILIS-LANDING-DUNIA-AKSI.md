# Rilis halaman publik Dunia AKSI

**Tujuan:** pengunjung paham manfaat BahasaCerdas dalam satu layar, bisa mencoba
latihan tanpa akun, dan cepat menemukan fitur, buku atau kemitraan yang relevan.
Fokus rilis adalah halaman publik utama. Desain login yang sudah tayang, dasbor,
data akun, katalog penerbit, pembayaran dan infrastruktur bukan bagian rilis.

| Bagian lama | Keputusan |
| --- | --- |
| Hero, statistik dan daftar ikon | Ganti dengan ilustrasi Tarikan Kata, latihan tamu, dan pintu ke ekosistem. Jangan mengartikan akun demo/terdaftar sebagai aktivitas. API statistik tetap tersedia untuk pemakai lain. |
| Deteksi sesi | Pertahankan pengalihan kanonis per peran. Halaman utama berbagi permintaan sesi yang sedang berjalan, tanpa cache lintas kunjungan atau perubahan aturan autentikasi. |
| Peran, produk, BIGT, AI | Peran setara, empat kelompok fitur, BIGT terlihat dan menaut ke simulasi. Alat guru tetap di aplikasi. ID lama dipertahankan. |
| Artikel, video, Toko Karya | Satu konten terbit tiap jenis, tanpa hitungan tonton yang menyesatkan. Saat sumber kosong/gagal, tautan indeks tetap tampil. |
| Promo, komunitas dan profil | Satu kabar aktif dengan tautan lama, tanpa carousel, tanpa menyalin harga promosi lama. Video tetap diatur admin; tidak menghubungi YouTube sebelum pengguna menekan Putar. Pertahankan media MGMP yang diatur admin dan tautan tim. |
| Buku dan kemitraan | Katalog penerbit dan kontak bisnis dipisah; tidak membuka akses materi atau mengubah penawaran. |
| FAQ, footer, metadata | Satu sumber pertanyaan yang terlihat dan data terstruktur. Footer navy lama, legal dan sosial dipertahankan; baris sosial tidak membungkus. |

## Urutan
1. Kerjakan di cabang terpisah. Jalankan pemeriksaan kode, audit alur akun, uji
   halaman asli dengan data uji dan simulasi gangguan.
2. Di pull request, cek HP sempit, tablet, desktop, orientasi lanskap, menu,
   keyboard, aset lokal, dan ketepatan semua jalur utama. Jangan pindahkan
   konten dummy ke halaman produksi sebagai data asli.
3. Bila CI hijau dan calon commit tetap sama, gabungkan lewat jalur rilis resmi.
   Baca SHA deploy dan status web; buka beranda, periksa artefak visual,
   tautan penting, serta cek layanan Arena terpisah tanpa mengubahnya.
4. Jika verifikasi gagal, hentikan rilis atau buat revert perubahan landing saja
   dengan pipeline resmi. Jangan ubah DNS, konfigurasi login, data, atau game.

Budget aset: satu WebP hero (sekitar 25 KB kecil atau 59 KB besar), ilustrasi
kartu sekitar 5–7 KB per berkas dengan lazy loading, font Manrope lokal.
Tidak mengklaim penghematan waktu muat pada perangkat fisik tanpa pengukuran.
