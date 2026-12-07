type LatihanTkaSD = { judul: string; bacaan: string; tanya: string; contoh: string };

// Bacaan rekaan pendamping kode Kelas VI Umum/KK, bukan paket TKA berskor.
// Pemindaian menampilkan materi ini saja, tanpa membuka sesi atau kuota.
export const LATIHAN_TKA_SD: Readonly<Record<string, LatihanTkaSD>> = {
  "BC-K6-B1-15": {
    "judul": "Menemukan bukti dalam teks informasi",
    "bacaan": "Perpustakaan sekolah membuka rak tukar buku pada Jumat. Sebanyak 18 murid membawa buku. Enam murid belum membawa buku, tetapi tetap boleh membaca di tempat.",
    "tanya": "Apakah semua murid harus membawa buku untuk dapat membaca? Tunjukkan satu bukti.",
    "contoh": "Tidak. Teks menyebut bahwa enam murid yang belum membawa buku tetap boleh membaca di tempat."
  },
  "BC-K6-B2-15": {
    "judul": "Menyimpulkan watak dari tindakan",
    "bacaan": "Reno menemukan kotak pensil di bangku taman. Ia menunggu beberapa menit, lalu menitipkannya kepada petugas taman agar pemiliknya mudah mengambilnya.",
    "tanya": "Sebutkan satu sifat Reno dan tindakan yang mendukung jawabanmu.",
    "contoh": "Reno dapat disebut bertanggung jawab karena ia menitipkan barang temuan kepada petugas agar barang itu bisa kembali kepada pemiliknya."
  },
  "BC-K6-B3-15": {
    "judul": "Menangkap ajakan dalam pidato",
    "bacaan": "Teman-teman, halaman sekolah sering penuh bungkus makanan setelah istirahat. Mulai besok, bawalah wadah makan yang bisa dipakai ulang. Dengan begitu, sampah kemasan kita bisa berkurang.",
    "tanya": "Kalimat mana yang berisi ajakan? Untuk apa ajakan itu disampaikan?",
    "contoh": "Ajakan terdapat pada kalimat kedua. Tujuannya mengurangi sampah kemasan."
  },
  "BC-K6-B4-15": {
    "judul": "Membedakan kutipan dalam wawancara",
    "bacaan": "Lina berkata, “Saya mulai memperbaiki sepeda sejak kelas enam.” Laporan itu juga menyebut bahwa Lina belajar dari kakaknya.",
    "tanya": "Bagian mana yang menyampaikan ucapan secara langsung? Ubah ucapan itu menjadi kutipan tidak langsung.",
    "contoh": "Ucapan di dalam tanda petik adalah kutipan langsung. Bentuk tidak langsungnya: Lina berkata bahwa ia mulai memperbaiki sepeda sejak kelas enam."
  },
  "BC-K6-B5-15": {
    "judul": "Menimbang alasan dalam teks pendapat",
    "bacaan": "Sari mengusulkan agar aula boleh dipakai untuk latihan musik sepulang sekolah. Menurutnya, murid dapat berlatih tanpa mengganggu pelajaran. Bayu setuju selama jadwal latihan tidak bertabrakan dengan klub lain.",
    "tanya": "Apa yang disepakati kedua tokoh dan syarat apa yang ditambahkan Bayu?",
    "contoh": "Keduanya mendukung penggunaan aula untuk latihan musik. Bayu menambahkan syarat: jadwalnya tidak boleh bertabrakan dengan jadwal klub lain."
  },
  "BC-K6-B6-15": {
    "judul": "Membaca data dalam laporan",
    "bacaan": "Selama dua pekan, kelas VI mengumpulkan 24 botol plastik dan 12 kaleng. Botol dan kaleng tersebut dipisahkan sebelum diserahkan ke bank sampah.",
    "tanya": "Apa yang didukung data: jumlah botol dua kali jumlah kaleng, atau seluruh sekolah mengumpulkan 36 kemasan? Jelaskan.",
    "contoh": "Jumlah botol dua kali jumlah kaleng: 24 dibandingkan dengan 12. Teks hanya memuat data kelas VI, bukan seluruh sekolah."
  },
  "BC-K6-S1-01": {
    "judul": "Membedakan bukti dan dugaan",
    "bacaan": "Pagi itu, langit masih gelap. Mira membawa payung ke sekolah. Saat tiba, bagian luar payungnya tetap kering.",
    "tanya": "Dari cerita tersebut, mana yang pasti: Mira membawa payung atau hujan turun sepanjang perjalanan?",
    "contoh": "Yang pasti, Mira membawa payung. Langit gelap tidak membuktikan hujan turun sepanjang perjalanan."
  },
  "BC-K6-S2-01": {
    "judul": "Membandingkan laporan dan usulan",
    "bacaan": "Laporan: “Selama April, 36 murid meminjam buku di pojok baca.” Usulan: “Pojok baca sebaiknya dibuka juga saat istirahat kedua agar lebih banyak murid sempat berkunjung.”",
    "tanya": "Mana hasil pengamatan dan mana usulan tindakan? Kata atau angka mana yang membantumu membedakannya?",
    "contoh": "Angka 36 melaporkan jumlah peminjam yang dicatat. Kata sebaiknya mengantar usulan menambah waktu buka, bukan melaporkan kegiatan yang sudah dilakukan."
  }
};

export function cariLatihanTkaSD(kode: string | null): LatihanTkaSD | undefined {
  return kode && Object.hasOwn(LATIHAN_TKA_SD, kode) ? LATIHAN_TKA_SD[kode] : undefined;
}
