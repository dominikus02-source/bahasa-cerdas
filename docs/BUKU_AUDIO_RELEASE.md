# Penerbitan audio buku

QR cetak menunjuk `/b/KODE` permanen. Beban latihan SD dimulai dari Kelas IV; lama-lama berkembang ke kelas SD lain setelah verifikasi. Daftar kode bukan daftar aset terbit.

## Dari naskah ke rilis

1. Cocokkan stimulus dengan butir dan acuan penilaian kedua edisi. Simpan naskah, bukti izin narator, dan catatan editor di area produksi privat. Gunakan narator bahasa Indonesia; naskah luring hanya calon, bukan pengganti otomatis rekaman QR.
2. Simpan master WAV dan turunan MP3 ber-versi, bersama catatan kode, kelas, edisi, versi naskah, durasi, checksum SHA-256, dan persetujuan. Untuk dialog, pisahkan penutur secara alami; cek angka, istilah lokal, jeda, suara latar dan sinkronitas jawaban.
3. Untuk tahap rilis, gunakan penyimpanan persisten terpisah dari image aplikasi pada server BahasaCerdas. Master dan naskah tidak boleh dapat diakses web. Pisahkan distribusi latihan dari ujian, termasuk akun proses dan direktori/bucket. Jangan gunakan direktori publik latihan untuk ujian. Buat cadangan terenkripsi di lokasi terpisah dan uji pemulihan sebuah berkas nyata dengan mencocokkan checksum.
4. Hanya salinan MP3 latihan yang disetujui boleh dibaca publik melalui jalur stabil aplikasi. Pasangkan kode dengan nama berkas versi yang telah diverifikasi, bukan URI dari input murid. Aset lama tidak ditimpa; revisi pindah ke versi baru tanpa mengganti QR. Jangan ubah status rekaman sebelum sumber MP3 putar benar. Ujian tetap privat dengan hak yang diperiksa setiap permintaan dan tidak disimpan dalam cache publik; jangan tautkan dari indeks QR.
5. Uji pada staging dahulu: perangkat Android dan iOS, scan cetak dari dua versi, volume, durasi, koneksi lambat, putar ulang, lompat waktu (HTTP Range), penanganan gagal, dan percobaan akses tanpa hak. Lakukan pemeriksaan ulang soal serta Buku Guru/PPT. Jika rilis ditarik, tandai rekaman belum tersedia di QR tanpa mengubah kode cetak.

Catatan draft: semua enam rekaman Kelas IV masih belum terbit. Panduan ini bukan bukti server sudah dikonfigurasi, audio direkam, backup ada, atau ujian sudah terlindungi.
