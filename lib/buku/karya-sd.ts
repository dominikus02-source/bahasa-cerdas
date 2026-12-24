type PanduanKaryaSD = {
  judul: string;
  pengantar: string;
  langkah: readonly string[];
  contoh?: string;
  apresiasi?: string;
  catatan: string;
};

// Panduan pendamping Kelas IV, Bab 1, Buku Siswa Umum dan KK.
// Tidak menerima isian dan tidak menautkan tugas pribadi ke umpan publik.
export const PANDUAN_KARYA_SD: Readonly<Record<string, PanduanKaryaSD>> = {
  "BC-K4-B1-11": {
    "judul": "Rekam presentasi diri",
    "pengantar": "Siapkan presentasi singkat sesuai petunjuk di buku. Kamu boleh berlatih berbicara dahulu tanpa merekam.",
    "langkah": [
      "Pilih satu minat atau keterampilan yang ingin kamu ceritakan.",
      "Susun tiga bagian: salam, cerita singkat, dan penutup.",
      "Baca pelan-pelan sambil memeriksa apakah suaramu terdengar jelas. Jika guru meminta rekaman, ikuti petunjuk pengumpulan dari guru."
    ],
    "catatan": "Halaman ini tidak merekam atau menerima unggahan. Jangan menyebut alamat rumah, nomor telepon, atau informasi keluarga dalam presentasi."
  },
  "BC-K4-B1-12": {
    "judul": "Deskripsi Diriku",
    "pengantar": "Pakai panduan ini untuk menyunting deskripsi yang sudah kamu tulis di buku.",
    "langkah": [
      "Periksa dua paragraf: paragraf pertama menggambarkan rupa, paragraf kedua sifat dan kebiasaan. Tambahkan rincian yang nyaman kamu bagikan.",
      "Tandai sedikitnya lima kata sifat yang berbeda dan dua kata berimbuhan ber-. Jika belum cukup, sunting tulisanmu.",
      "Periksa huruf kapital pada awal kalimat, nama orang, dan nama tempat. Akhiri setiap kalimat deskripsi dengan tanda titik.",
      "Baca ulang pelan-pelan. Pastikan setiap paragraf punya satu gagasan utama dan tidak memuat informasi pribadi yang tidak ingin kamu bagikan."
    ],
    "contoh": "Ganti “Aku suka menggambar” dengan “Aku paling suka menggambar sepeda. Bagian yang paling lama kugambar adalah jari-jari rodanya.”",
    "apresiasi": "Jika guru mengadakan sesi berbagi di kelas, pilih satu karya yang rincian kalimatnya paling membantumu membayangkan sesuatu. Sebutkan bagian itu dan alasannya, misalnya: “Aku suka rincian jari-jari roda karena gambarnya langsung terbayang.”",
    "catatan": "Ini panduan latihan pribadi; jawaban tidak diunggah dan tidak menjadi nilai otomatis. Jika guru memberi tugas, ikuti petunjuk pengumpulan kelas. Jangan menambahkan alamat, nomor telepon, atau foto."
  },
  "BC-K4-B1-13": {
    "judul": "Kapsul Waktu",
    "pengantar": "Gunakan petunjuk di buku untuk menyiapkan pesan kepada dirimu pada masa depan. Kamu bisa memulai dengan menulis surat di kertas.",
    "langkah": [
      "Ceritakan satu hal yang kamu sukai saat ini.",
      "Tulis satu kebiasaan atau keterampilan yang ingin kamu latih.",
      "Simpan surat di amplop tertutup dan pilih kapan kamu akan membukanya kembali."
    ],
    "catatan": "Surat, rekaman suara, dan foto keluarga bersifat pribadi. Halaman ini tidak menerima unggahan. Jika guru meminta pengumpulan, gunakan cara yang sudah ditentukan guru dan tanyakan siapa yang dapat melihatnya."
  },
  "BC-K4-B1-14": {
    "judul": "Jurnal Membaca",
    "pengantar": "Setelah membaca, isi jurnal di buku. Catat apa yang menarik bagimu, bukan hanya apa yang terjadi dalam bacaan.",
    "langkah": [
      "Tulis judul bacaan dan pilih satu bagian yang ingin kamu ingat.",
      "Jelaskan mengapa bagian itu menarik. Gunakan satu rincian dari bacaan sebagai alasan.",
      "Akhiri dengan satu pertanyaan yang masih ingin kamu bahas."
    ],
    "catatan": "Isi jurnal di buku atau catatan pribadi. Halaman ini tidak menyimpan jawabanmu."
  }
};

export function cariPanduanKaryaSD(kode: string | null): PanduanKaryaSD | undefined {
  return kode && Object.hasOwn(PANDUAN_KARYA_SD, kode) ? PANDUAN_KARYA_SD[kode] : undefined;
}
