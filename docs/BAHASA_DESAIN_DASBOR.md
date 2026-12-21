# Bahasa desain dasbor BahasaCerdas

Pedoman pendamping PANDUAN_DESAIN_BC.md untuk guru dan murid. Acuan visualnya halaman “Berawal dari satu kata”. Pengguna perlu mengenali BahasaCerdas saat berpindah dari situs publik ke ruang belajar. Di dalam dasbor, pekerjaan pengguna mendapat ruang paling besar.

## Riset sebelum mengubah layar

Sebelum setiap perubahan, tuliskan tugas yang ingin diselesaikan, periksa alur saat ini di akun uji, lalu bandingkan sedikitnya dua produk yang menangani tugas serupa. Simpan tautan sumber resmi, tanggal, keputusan yang diambil dan alasan menolak alternatif di PR. Catat jika bukti hanya berasal dari dokumentasi. Jangan gunakan nama atau data murid dalam contoh, rekaman, dan gambar PR.

### Perbandingan awal, 21 Desember 2026

| Produk dan sumber | Pola yang diamati dari dokumentasi | Keputusan untuk BahasaCerdas |
| --- | --- | --- |
| [Google Classroom](https://support.google.com/edu/classroom/answer/6020284?hl=en) | Tugas lintas kelas yang akan jatuh tempo terlihat di beranda. | Sediakan akses tugas dekat aksi belajar. Tampilkan tenggat terdekat hanya jika urutan dan kelengkapan data terjamin. |
| [Khan Academy](https://support.khanacademy.org/hc/en-us/articles/360031122951-How-do-I-use-the-Assignments-report) | Laporan berada dalam konteks kelas dan membedakan tahapan pengerjaan. | Buka kelas langsung dari sapaan guru. Pada laporan, beri label teks pada setiap status. |
| [Wayground](https://help.wayground.com/support/solutions/articles/158000404058-reports-on-wayground) | Akurasi dan penyelesaian ditampilkan terpisah, dengan penyaring sesi. | Pisahkan ketuntasan dan ketepatan saat menampilkan nilai. Hindari mencampur XP dan hasil akademik. |
| [Duolingo](https://blog.duolingo.com/new-duolingo-home-screen-design/) | Urutan pelajaran dan pengulangan memberi arah untuk langkah berikutnya. | Satu tindakan belajar utama sesuai keadaan murid. Tugas kelas tetap mudah dijangkau. |
| [Ruangguru](https://app.ruangguru.com/ruangbelajar/find/adaptox) | Pencarian membedakan materi, video, kuis, dan bank soal. | Gunakan nama kebutuhan sehari-hari di samping merek fitur. Letakkan pilihan rinci di halaman tujuan. |
| [Book Creator](https://bookcreator.com/2020/06/using-book-creator-for-writing-workshop/) | Menulis, meninjau, merevisi, dan menerbitkan merupakan rangkaian kegiatan. | Arah pengembangan Karya adalah membuka tulisan sendiri, menerima masukan, lalu merevisi. Publikasi harus merupakan pilihan sadar penulis. |

Keputusan di tabel mencakup arah pengembangan. Uji setiap alur sebelum menandainya selesai. Perbandingan ini belum membuktikan keunggulan produk.

## Aturan tampilan

- Pakai Manrope Aksi pada pengantar dasbor. Judul utama 26–36 px, bobot 800, jarak huruf −0,04 em. Isi 14–16 px, tinggi baris sekitar 1,5. Pertahankan ruang untuk nama panjang dan pembesaran teks.
- Gunakan permukaan netral, tinta utama, dan aksen biru dari token halaman depan. Terapkan `--bc-aksi-accent` pada kata penting dan `--bc-aksi-cta` pada satu aksi utama. Pertahankan kontras teks biasa minimal 4,5 banding 1 dalam tema terang dan gelap.
- Tampilkan merek sekali pada setiap ukuran layar. Gunakan ilustrasi lokal Dunia Aksi yang sesuai dengan kegiatannya. Sisakan kolom terpisah untuk teks agar tetap terbaca. Gambar dekoratif memakai alt kosong.
- Gunakan jarak 8, 12, 16, 24, atau 32 px. Tombol utama berbentuk kapsul, tombol pendamping dibatasi garis tipis. Gunakan ukuran sentuh minimal 44 × 44 px untuk kontrol utama dan fokus papan ketik yang terlihat.
- Guru perlu akses kelas dan bahan mengajar. Murid perlu langkah berikutnya dan tugas. Pertemuan yang sedang berlangsung tetap mendapat prioritas. Letakkan promosi setelah aktivitas utama.
- Gunakan sapaan sekali. Pilih kata kerja yang menyebut tujuan, seperti “Buka kelas” dan “Lihat tugas”. Tampilkan periode pada angka. Bedakan sedang memuat, kosong, gagal, dan berhasil. Jangan tampilkan nol untuk data yang gagal dimuat.

## Cara menilai hasil

Uji pada 320, 360, 430, 768 dan 1440 px, tema terang dan gelap, keyboard, serta teks 130%. Periksa urutan fokus, nama panjang, judul tugas panjang, data kosong dan jaringan lambat. Pastikan tujuan tetap berfungsi dengan dan tanpa akses pendiri.

Catat jumlah ketukan, waktu sampai pengguna berhasil dan salah pilih sebelum dan sesudah perubahan. Target awal dari beranda adalah satu ketukan ke daftar kelas guru, bank soal, dan daftar tugas murid. Bandingkan waktu pada tugas yang sama dengan pengguna yang setara sebelum menyebut desain lebih mudah.

## Audit alur lanjutan, 21 Desember 2026

Peninjauan menggunakan akun pendiri untuk dua tampilan peran. Pembandingan memakai dokumentasi publik. Cakupan berikut menyangkut navigasi dan penggunaan layar, tanpa perubahan pada mesin penilaian atau media rapat.

| Alur | Temuan dan pilihan desain | Pemeriksaan |
| --- | --- | --- |
| Kelasku | [Classroom](https://support.google.com/edu/classroom/answer/16643267?hl=en) dan [Khan Academy](https://support.khanacademy.org/hc/en-us/articles/360031122951-How-do-I-use-the-Assignments-report) membedakan status pekerjaan. Sediakan penyaring yang bisa dipadukan dengan judul. Tugas dengan sebagian jawaban dapat muncul di kedua filter. Jumlah nilai dan rata-rata memakai satuan berbeda. | Cari judul, ganti status, hapus filter, pindah kelas. Periksa judul panjang dan tombol pengumpulan pada layar sempit. |
| NARA guru | [Khanmigo](https://support.khanacademy.org/hc/en-us/articles/14799047733645-What-teacher-tools-are-available-on-Khanmigo) dan [Gemini untuk guru](https://edu.google.com/resources/ai-for-k-12-educators/) membantu persiapan kelas. Berikan contoh dengan topik, tingkat kelas, dan hasil yang diharapkan. Pemilihan hanya mengisi draf. | Pilih contoh dan edit. Pastikan tidak ada pengiriman sampai pengguna memutuskan mengirim. |
| AKSARA dan Karya | Pencarian berdasarkan jenis bahan di Ruangguru dan pengelompokan tulisan di [Medium](https://help.medium.com/hc/en-us/articles/214993247-Create-and-manage-lists) mendukung penemuan bacaan. Bedakan hasil publik dan koleksi pribadi. Cari tulisan sendiri dalam kumpulan terbaru yang sudah dimuat. | Uji judul, penulis, kata tanpa hasil dan pemulihan. Jangan kirim kueri pribadi ke pencarian publik. |
| Arena | [Kahoot](https://support.kahoot.com/hc/en-us/articles/360039890713-Kahoot-join-How-to-join-a-Kahoot-game) dan [Wayground](https://help.wayground.com/support/solutions/articles/158000404920-create-and-share-a-join-code) memakai kode sesi. Bedakan masuk dengan PIN dari memilih gim mandiri. | Uji tautan ke pilihan permainan, papan juara, dan jalur PIN. |
| JUMPA | [Google Meet](https://support.google.com/meet/answer/9303069?hl=en) dan [Zoom](https://support.zoom.com/hc/id/article?id=zm_kb&sysparm_article=KB0062765) memisahkan persiapan dan masuk. Validasi format langsung pada kolom undangan. Status format tidak menyatakan ruang tersedia. | Coba kode pendek, kode lengkap dan tautan. Uji tanpa membuat atau memasuki ruang aktif. |
