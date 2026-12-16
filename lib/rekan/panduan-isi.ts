/**
 * Isi "Panduan Rekan" (halaman /rekan/panduan, hanya rekan aktif dan admin).
 * Sumber: Buku Pegangan Agen & Rekan Kemitraan, Edisi 1.1 (16 Desember 2026, draf operasional)
 * dan Proposal Kemitraan Pendidikan 2027/2028.
 * Ubah teks di berkas ini saja. Angka hanya dari kedua sumber itu.
 * Yang belum disahkan direksi ditandai "belum" agar rekan tidak menjanjikannya.
 */

export type Blok =
  | { jenis: "teks"; isi: string }
  | { jenis: "kutipan"; isi: string }
  | { jenis: "daftar"; butir: string[] }
  | { jenis: "langkah"; butir: { judul: string; isi?: string }[] }
  | { jenis: "tabel"; kolom: string[]; baris: string[][] }
  | { jenis: "catatan"; isi: string }
  | { jenis: "tautan"; butir: { label: string; href: string; unduh?: boolean }[] };

export type BagianPanduan = {
  id: string;
  judul: string;
  ringkas?: string;
  blok: Blok[];
};

export const PANDUAN_META = {
  judul: "Panduan Rekan",
  subjudul: "Acuan agen dan rekan kemitraan · Tahun Ajaran 2027/2028",
  sumber: "Dari Buku Pegangan Agen & Rekan Kemitraan Edisi 1.1 dan Proposal Kemitraan Pendidikan.",
  status: "Draf operasional. Komisi dan pengecualian belum disahkan direksi.",
};

export const BERKAS_PANDUAN = [
  {
    kode: "proposal",
    label: "Proposal Kemitraan Pendidikan (PDF)",
    berkas: "proposal-kemitraan-pendidikan-2027-2028.pdf",
    unduhan: "Proposal-Kemitraan-Pendidikan-2027-2028.pdf",
    untuk: "Untuk sekolah dan yayasan.",
  },
  {
    kode: "pegangan",
    label: "Buku Pegangan Agen & Rekan (PDF)",
    berkas: "buku-pegangan-agen-rekan-1.1.pdf",
    unduhan: "Buku-Pegangan-Agen-Rekan-1.1.pdf",
    untuk: "Internal. Jangan dibagikan ke sekolah.",
  },
] as const;

export type KodeBerkasPanduan = (typeof BERKAS_PANDUAN)[number]["kode"];

export const PANDUAN: BagianPanduan[] = [
  {
    id: "mulai",
    judul: "Mulai di sini",
    blok: [
      {
        jenis: "langkah",
        butir: [
          { judul: "Daftar", isi: "Masuk lewat publikasi.bahasacerdas.com, lalu ajukan akses rekan." },
          { judul: "Tunggu persetujuan", isi: "Mulai kegiatan resmi setelah status rekan aktif." },
          { judul: "Pelajari", isi: "Baca bagian produk sampai harga sebelum menghubungi sekolah." },
          { judul: "Kerjakan", isi: "Pakai alur kerja, demo, dan jawaban keberatan saat bertemu sekolah." },
          { judul: "Catat", isi: "Isi formulir kunjungan setelah setiap kunjungan." },
        ],
      },
    ],
  },
  {
    id: "kenal",
    judul: "Kenali BahasaCerdas",
    blok: [
      {
        jenis: "teks",
        isi: "PT Bahasa Cerdas Indonesia menghubungkan buku pelajaran Bahasa Indonesia, platform digital, serta perangkat ajar dan pelatihan guru.",
      },
      {
        jenis: "tabel",
        kolom: ["Pilar", "Isi"],
        baris: [
          ["Buku", "Materi SD, SMP, SMA"],
          ["Platform", "Audio, latihan interaktif, analitik nilai"],
          ["Guru", "Panduan, PPT, webinar dan workshop"],
        ],
      },
      {
        jenis: "kutipan",
        isi: "Kami membantu sekolah mengintegrasikan buku Bahasa Indonesia dengan pembelajaran digital dan dukungan guru. Siswa dapat berlatih melalui buku dan platform, sementara guru memperoleh perangkat ajar dan kesempatan pendampingan.",
      },
      {
        jenis: "teks",
        isi: "Peran rekan: mengenalkan solusi, menggali kebutuhan, mengatur demo, mencatat prospek, meneruskan pesanan, dan mendampingi komunikasi.",
      },
      {
        jenis: "catatan",
        isi: "Rekan tidak berwenang menandatangani kontrak atau menetapkan harga khusus tanpa mandat.",
      },
    ],
  },
  {
    id: "katalog",
    judul: "Katalog buku",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Jenjang", "Seri"],
        baris: [
          ["SD/MI", "Terang Kata"],
          ["SMP/MTs", "Jelajah Kata"],
          ["SMA/SMK", "Cakrawala Kata"],
        ],
      },
      {
        jenis: "daftar",
        butir: [
          "Tanyakan jenjang, kelas, edisi Umum atau Khusus, dan jumlah siswa.",
          "Pakai judul dan kode dari katalog terbaru.",
          "Pastikan spesifikasi tiap judul sebelum menjanjikan warna, kertas, lembar lepas, ISBN, atau tanggal terbit.",
        ],
      },
      { jenis: "catatan", isi: "Semua judul masih dalam persiapan terbit." },
      {
        jenis: "tautan",
        butir: [
          { label: "Rak Rekan", href: "/rekan" },
          { label: "Katalog publik", href: "https://publikasi.bahasacerdas.com/" },
        ],
      },
    ],
  },
  {
    id: "keunggulan",
    judul: "Keunggulan yang ditunjukkan",
    ringkas: "Tunjukkan buktinya saat demo.",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Keunggulan", "Bukti saat demo"],
        baris: [
          ["Empat keterampilan", "Aktivitas menyimak, berbicara, membaca, dan menulis"],
          ["Audio autentik", "Rekaman dari bab yang sudah diuji"],
          ["Asesmen variatif", "Contoh soal dan rubrik, tanpa menjamin kenaikan nilai"],
          ["Diferensiasi", "Tantangan Awal, Pijak, Tumbuh, Terbang pada judul yang sesuai"],
          ["Pedagogik genre", "Pemodelan, latihan bersama, produksi mandiri"],
          ["Karakter", "Cermin Hati dan refleksi kontekstual"],
          ["Hibrida", "Halaman buku yang terhubung ke aktivitas digital"],
        ],
      },
      {
        jenis: "catatan",
        isi: "Jangan merendahkan penerbit lain. Bandingkan contoh produk dan kebutuhan sekolah secara faktual.",
      },
    ],
  },
  {
    id: "pedagogi",
    judul: "Bahasa pedagogi",
    blok: [
      {
        jenis: "teks",
        isi: "Pembelajaran Mendalam menekankan pengalaman berkesadaran, bermakna, dan menggembirakan. Ini pendekatan, bukan kurikulum baru.",
      },
      {
        jenis: "tabel",
        kolom: ["Prinsip", "Contoh penjelasan"],
        baris: [
          ["Berkesadaran", "Siswa memahami tujuan dan merefleksikan cara belajar."],
          ["Bermakna", "Siswa memakai bahasa untuk konteks nyata, misalnya wawancara."],
          ["Menggembirakan", "Tantangan sesuai kemampuan dan aktivitas melibatkan siswa."],
        ],
      },
      {
        jenis: "catatan",
        isi: "Keselarasan pendekatan tidak berarti produk mendapat pengesahan pemerintah.",
      },
    ],
  },
  {
    id: "platform",
    judul: "Platform dan dukungan guru",
    blok: [
      {
        jenis: "daftar",
        butir: [
          "Siswa: audio menyimak, latihan interaktif, evaluasi, dan pemantauan progres sesuai fitur aktif.",
          "Guru: dashboard analitik nilai dan manajemen tugas sesuai hak akses.",
          "Perangkat ajar: panduan guru dan PPT satu tahun ajaran termasuk dalam penawaran.",
          "Pelatihan: webinar/workshop gratis untuk tim guru. Topik, jadwal, dan format dikoordinasikan dengan sekolah.",
        ],
      },
      {
        jenis: "catatan",
        isi: "Paket buku mencakup akses premium satu bulan untuk siswa dan guru. Jangan menyebut setahun. Aturan aktivasi, jumlah akun, dan masa berlaku dikonfirmasi tim produk.",
      },
      {
        jenis: "teks",
        isi: "Sebelum demo: uji login, audio, latihan, tampilan guru, koneksi, dan perangkat. Pakai akun demo tanpa data siswa nyata.",
      },
      { jenis: "catatan", isi: "Sertifikat, biaya perjalanan, dan pelatihan tambahan belum ditetapkan." },
    ],
  },
  {
    id: "harga",
    judul: "Harga dan diskon",
    ringkas: "Informasi internal. Sampaikan hanya lewat penawaran resmi.",
    blok: [
      {
        jenis: "teks",
        isi: "Harga dasar Rp150.000 per buku, termasuk akses premium siswa dan guru satu bulan, panduan guru dan PPT satu tahun ajaran, serta webinar/workshop guru sesuai koordinasi.",
      },
      {
        jenis: "tabel",
        kolom: ["Jumlah buku", "Nilai pesanan"],
        baris: [
          ["50", "Rp7.500.000"],
          ["100", "Rp15.000.000"],
          ["300", "Rp45.000.000"],
          ["500", "Rp75.000.000"],
          ["1.000", "Rp150.000.000"],
        ],
      },
      { jenis: "teks", isi: "Diskon reguler 5–15% disesuaikan dengan jumlah buku." },
      {
        jenis: "tabel",
        kolom: ["Diskon", "Potongan per buku", "Netto per buku"],
        baris: [
          ["5%", "Rp7.500", "Rp142.500"],
          ["10%", "Rp15.000", "Rp135.000"],
          ["15%", "Rp22.500", "Rp127.500"],
        ],
      },
      {
        jenis: "teks",
        isi: "Harga netto = Rp150.000 × (1 − persentase diskon). Total = jumlah buku × harga netto.",
      },
      {
        jenis: "daftar",
        butir: [
          "Diskon di atas 15% hanya dengan persetujuan tertulis direksi.",
          "Utamakan manfaat pendidikan, bukan diskon. Jangan menggabungkan diskon atau bonus tanpa izin.",
          "Informasi komersial yang tidak dipublikasikan adalah rahasia perusahaan.",
        ],
      },
      {
        jenis: "catatan",
        isi: "Batas jumlah buku untuk tiap tingkat diskon, pajak, ongkir, minimum pembelian, termin, retur, dan perpanjangan belum ditetapkan. Jangan menjanjikan harga akhir tanpa penawaran resmi.",
      },
    ],
  },
  {
    id: "sekolah",
    judul: "Pilih sekolah",
    blok: [
      {
        jenis: "teks",
        isi: "Prioritaskan sekolah yang perlu memperbarui buku Bahasa Indonesia, terbuka pada pembelajaran hibrida, punya jadwal pengadaan jelas, dan memberi akses ke pengambil keputusan.",
      },
      {
        jenis: "tabel",
        kolom: ["Pihak", "Fokus pembicaraan"],
        baris: [
          ["Yayasan / direktur", "Kesesuaian strategi, anggaran, tata kelola"],
          ["Kepala sekolah", "Mutu pembelajaran, kesiapan implementasi"],
          ["Kurikulum / guru BI", "Isi, pedagogi, perangkat ajar, demo"],
          ["Bendahara / pengadaan", "Jumlah, dokumen, prosedur, pembayaran"],
          ["Tim IT", "Akun, perangkat, jaringan, keamanan"],
        ],
      },
      {
        jenis: "teks",
        isi: "Catat kebutuhan, perkiraan jumlah, anggaran, pengambil keputusan, jadwal, dan proses pengadaan. Bila belum jelas, gali kebutuhan dulu, jangan langsung memberi diskon.",
      },
    ],
  },
  {
    id: "alur",
    judul: "Alur kerja rekan",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Tahap", "Kriteria untuk maju"],
        baris: [
          ["01 Prospek", "Sekolah dan kontak resmi teridentifikasi"],
          ["02 Kualifikasi", "Kebutuhan, jumlah, jadwal, PIC tercatat"],
          ["03 Pertemuan", "Agenda dan peserta disepakati"],
          ["04 Demo", "Contoh buku dan fitur relevan ditunjukkan"],
          ["05 Penawaran", "Harga dan syarat resmi disampaikan"],
          ["06 Negosiasi", "Pengecualian mendapat persetujuan"],
          ["07 Pesanan", "Dokumen pesanan diterima dan divalidasi"],
          ["08 Serah terima", "Buku, aktivasi, dan orientasi dikoordinasikan"],
          ["09 Retensi", "Masalah dicatat, tindak lanjut disepakati"],
        ],
      },
      { jenis: "catatan", isi: "Setiap tahap punya PIC dan tanggal tindak lanjut." },
    ],
  },
  {
    id: "percakapan",
    judul: "Membuka percakapan",
    blok: [
      { jenis: "teks", isi: "WhatsApp pertama:" },
      {
        jenis: "kutipan",
        isi: "Selamat pagi Bapak/Ibu [Nama]. Saya [Nama], rekan kemitraan PT Bahasa Cerdas Indonesia. Kami menawarkan buku Bahasa Indonesia yang terhubung dengan platform digital dan dukungan guru. Apakah Bapak/Ibu berkenan menerima booklet dan menjadwalkan demo singkat bersama tim kurikulum?",
      },
      { jenis: "teks", isi: "Pertanyaan kebutuhan:" },
      {
        jenis: "daftar",
        butir: [
          "Buku apa yang digunakan saat ini?",
          "Bagaimana kegiatan menyimak dan asesmen dilakukan?",
          "Apa kebutuhan perangkat ajar guru?",
          "Berapa kelas dan siswa yang direncanakan?",
          "Kapan keputusan pengadaan dibuat dan siapa yang terlibat?",
        ],
      },
      {
        jenis: "kutipan",
        isi: "Jadi prioritas sekolah adalah [kebutuhan] dengan jadwal [waktu], benar begitu? Kami akan menyiapkan contoh yang relevan.",
      },
      {
        jenis: "teks",
        isi: "Tindak lanjut: kirim ringkasan dan materi yang disepakati. Usulan ritme H+2 konfirmasi penerimaan, H+7 ajukan langkah berikutnya. Hormati permintaan berhenti dihubungi.",
      },
    ],
  },
  {
    id: "demo",
    judul: "Demo 20 menit",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Menit", "Agenda"],
        baris: [
          ["0–3", "Perkenalan dan konfirmasi kebutuhan"],
          ["3–8", "Buka sampel buku sesuai kelas, tunjukkan satu kegiatan"],
          ["8–13", "Putar audio dan coba latihan digital"],
          ["13–16", "Tampilkan dashboard demo dan perangkat ajar"],
          ["16–18", "Jelaskan harga dan masa akses secara jelas"],
          ["18–20", "Tanya tanggapan dan sepakati langkah berikutnya"],
        ],
      },
      {
        jenis: "teks",
        isi: "Bawa: booklet terbaru, surat pengantar, sampel buku, laptop, charger, internet cadangan, akun demo, materi offline, dan formulir kunjungan.",
      },
      {
        jenis: "catatan",
        isi: "Jika fitur gagal, jelaskan apa adanya, tampilkan materi cadangan berlabel rekaman/pratinjau, catat masalah, dan jadwalkan demo ulang.",
      },
      {
        jenis: "tautan",
        butir: [{ label: "Buka Rak Rekan untuk presentasi", href: "/rekan" }],
      },
    ],
  },
  {
    id: "keberatan",
    judul: "Menjawab keberatan",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Keberatan", "Respons yang disarankan"],
        baris: [
          ["Harga terlalu tinggi", "Mari bandingkan isi buku, perangkat ajar, akses digital, dan dukungan guru. Kami catat kebutuhan anggaran untuk ditinjau."],
          ["Premium hanya sebulan?", "Ya, paket dasar satu bulan. Opsi lanjutan dikonfirmasi tim resmi."],
          ["Internet terbatas", "Buku cetak tetap digunakan. Mari cek perangkat dan kebutuhan akses digital sebelum implementasi."],
          ["Sudah punya penerbit", "Kami dapat memberi sampel untuk evaluasi tanpa meminta keputusan langsung."],
          ["Apakah pasti meningkatkan nilai?", "Kami menawarkan sarana belajar dan pemantauan. Hasil bergantung pada implementasi."],
          ["Minta diskon / hadiah", "Saya catat permintaan resmi dan ajukan ke manajemen. Tidak ada janji pribadi."],
        ],
      },
    ],
  },
  {
    id: "negosiasi",
    judul: "Negosiasi dan pengadaan",
    blok: [
      {
        jenis: "daftar",
        butir: [
          "Rekan menawarkan diskon 5–15% sesuai jumlah buku dan ketentuan perusahaan. Di atas 15% perlu persetujuan tertulis direksi.",
          "Durasi tambahan, kontrak, dan komitmen layanan mengikuti persetujuan resmi.",
          "Tanyakan sumber dana dan prosedur pengadaan. Jangan menyatakan terdaftar di SIPLah atau bisa dibeli dengan dana tertentu sebelum diverifikasi.",
          "Siapkan surat pengantar, proposal terbaru, katalog, penawaran tertulis, data pesanan, dokumen legal yang diminta, invoice, dan bukti serah terima.",
          "Arahkan pembayaran hanya ke kanal resmi pada invoice tervalidasi. Jangan menerima uang titipan atau mengubah rekening sendiri.",
        ],
      },
    ],
  },
  {
    id: "pesanan",
    judul: "Pesanan sampai layanan",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Penanggung jawab", "Tindakan"],
        baris: [
          ["Rekan", "Kirim data sekolah, kode judul, edisi, jumlah, dan kebutuhan"],
          ["Admin penjualan", "Validasi katalog, stok, jadwal, dan penawaran"],
          ["Finance", "Terbitkan invoice, cocokkan pembayaran"],
          ["Logistik", "Konfirmasi alamat, pengiriman, dan jumlah diterima"],
          ["Tim produk / pelatihan", "Koordinasikan aktivasi, orientasi, dan jadwal guru"],
          ["Rekan", "Pastikan sekolah tahu kanal bantuan"],
        ],
      },
      {
        jenis: "catatan",
        isi: "Pesanan sah setelah dokumen dan persetujuan sesuai prosedur, bukan karena minat atau janji lisan. Jangan umumkan tanggal kirim sebelum konfirmasi logistik.",
      },
      {
        jenis: "daftar",
        butir: [
          "H+7 setelah serah terima: cek kelengkapan dan aktivasi.",
          "H+21: tanyakan pengalaman guru dan kebutuhan pendampingan.",
          "Menjelang akhir akses: informasikan masa berlaku dan arahkan ke opsi resmi bila ada.",
          "Keluhan: dengarkan, catat fakta, teruskan ke PIC. Jangan menjanjikan waktu layanan yang belum ditetapkan.",
          "Minta izin sebelum memakai testimoni.",
        ],
      },
      { jenis: "catatan", isi: "Jangan meminta kata sandi atau OTP sekolah." },
    ],
  },
  {
    id: "etika",
    judul: "Etika dan data pribadi",
    blok: [
      {
        jenis: "daftar",
        butir: [
          "Tidak memberi komisi tersembunyi kepada pengambil keputusan sekolah.",
          "Tidak membuat testimoni palsu atau menyatakan sertifikasi tanpa bukti.",
          "Tidak menyebarkan materi internal.",
          "Tidak mengumpulkan data anak, KTP, atau rekening lewat chat pribadi tanpa proses resmi.",
          "Tidak berbagi kata sandi atau kode aktivasi. Laporkan salah kirim atau perangkat hilang ke admin.",
          "Bila rekan juga guru, pengurus yayasan, atau pihak pengadaan, ungkapkan peran itu.",
        ],
      },
    ],
  },
  {
    id: "target",
    judul: "Target dan komisi",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Indikator", "Contoh target mingguan"],
        baris: [
          ["Prospek baru yang relevan", "10"],
          ["Percakapan berkualifikasi", "5"],
          ["Demo terjadwal", "2"],
          ["Penawaran resmi", "2"],
          ["Tindak lanjut tepat waktu", "100% dari yang jatuh tempo"],
        ],
      },
      {
        jenis: "teks",
        isi: "Konversi = pesanan sah / penawaran resmi × 100%. Nilai penjualan = jumlah buku × harga netto yang disetujui.",
      },
      { jenis: "catatan", isi: "Target ini contoh awal untuk diuji selama empat minggu." },
      {
        jenis: "catatan",
        isi: "Komisi rekan belum ditetapkan. Jangan menjanjikan nominal apa pun sebelum disahkan.",
      },
    ],
  },
  {
    id: "formulir",
    judul: "Formulir kunjungan",
    ringkas: "Catat setelah setiap kunjungan, simpan di sistem resmi perusahaan.",
    blok: [
      {
        jenis: "daftar",
        butir: [
          "Nama sekolah / yayasan",
          "PIC dan jabatan",
          "Kontak kerja / izin dihubungi",
          "Jenjang / kelas / edisi",
          "Jumlah buku perkiraan",
          "Kebutuhan utama",
          "Anggaran / sumber dana",
          "Pengambil keputusan",
          "Jadwal pengadaan",
          "Materi yang dikirim",
          "Tahap / hambatan",
          "Tindak lanjut / tanggal / PIC",
        ],
      },
      { jenis: "catatan", isi: "Jangan mencatat data siswa perorangan di formulir prospek." },
    ],
  },
  {
    id: "uji",
    judul: "Uji kesiapan",
    blok: [
      {
        jenis: "tabel",
        kolom: ["Pertanyaan", "Jawaban"],
        baris: [
          ["Berapa harga dasar?", "Rp150.000 per buku"],
          ["Berapa lama premium dalam paket?", "Satu bulan"],
          ["Berapa diskon reguler?", "5–15% sesuai jumlah buku"],
          ["Siapa menyetujui diskon di atas 15%?", "Direksi, secara tertulis"],
          ["Di mana rekan mendaftar?", "publikasi.bahasacerdas.com"],
        ],
      },
    ],
  },
  {
    id: "berkas",
    judul: "Berkas dan kontak",
    blok: [
      {
        jenis: "tautan",
        butir: BERKAS_PANDUAN.map((b) => ({
          label: b.label,
          href: `/api/rekan/panduan/${b.kode}`,
          unduh: true,
        })),
      },
      {
        jenis: "daftar",
        butir: BERKAS_PANDUAN.map((b) => `${b.label.replace(" (PDF)", "")}: ${b.untuk}`),
      },
      {
        jenis: "daftar",
        butir: [
          "Tim kemitraan: WhatsApp 085117272283",
          "Email: halo@bahasacerdas.com",
          "Situs: www.bahasacerdas.com",
        ],
      },
    ],
  },
];
