import type { KodeBukuSD } from "./indeks-sd";

type Lema = { kata: string; makna: string; contoh: string };
type Soal = { tanya: string; pilihan: readonly string[]; benar: number; alasan: string };
type MateriSD = {
  judul: string;
  pengantar: string;
  jenis: Extract<KodeBukuSD["kategori"], "latihan" | "panduan">;
  edisi: KodeBukuSD["edisi"];
} & (
  { lema: readonly Lema[]; soal?: never; tabel?: never }
  | { soal: readonly Soal[]; lema?: never; tabel?: { judul: string; kolom: readonly string[]; baris: readonly (readonly string[])[] } }
);

export const MATERI_SD: Readonly<Record<string, MateriSD>> = {
  "BC-K1-B1-13": {
    judul: "Kenali huruf vokal",
    pengantar: "Latihan tambahan Bab 1. Ucapkan kata pelan-pelan, lalu pilih huruf yang kamu dengar.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Huruf apa yang terdengar di awal kata “ubi”?", pilihan: ["a", "i", "u"], benar: 2, alasan: "Kata ubi dimulai dengan bunyi u." },
      { tanya: "Kata mana yang dimulai dengan huruf i?", pilihan: ["ikan", "apel", "obat"], benar: 0, alasan: "Dengarkan bunyi awal saat mengucapkan kata ikan." },
      { tanya: "Huruf apa yang hilang dari kata b _ l a agar terbaca “bola”?", pilihan: ["e", "o", "a"], benar: 1, alasan: "Huruf o melengkapi kata bola." },
    ],
  },
  "BC-K2-B1-07": {
    judul: "Kamus kata perasaan",
    pengantar: "Kamus pendamping Bab 1. Buka satu kata dan perhatikan apa yang membuat tokohnya merasa begitu.",
    jenis: "panduan", edisi: "UK",
    lema: [
      { kata: "senang", makna: "merasa gembira", contoh: "Aku senang saat teman mengajakku bermain." },
      { kata: "sedih", makna: "merasa susah hati", contoh: "Rani sedih melihat tanaman kesayangannya layu." },
      { kata: "marah", makna: "merasa kesal atau tidak suka karena sesuatu terjadi", contoh: "Danu marah karena ada yang merobek gambarnya." },
      { kata: "takut", makna: "merasa khawatir ketika menduga ada bahaya", contoh: "Wira takut mendengar suara keras di luar." },
      { kata: "malu", makna: "merasa tidak nyaman karena diperhatikan orang lain", contoh: "Sinta malu saat semua orang menoleh kepadanya." },
      { kata: "bangga", makna: "merasa senang karena suatu usaha atau keberhasilan", contoh: "Aku bangga bisa mengikat tali sepatuku sendiri." },
      { kata: "kecewa", makna: "merasa sedih karena sesuatu tidak terjadi seperti yang diharapkan", contoh: "Tari kecewa karena kegiatan melukis dibatalkan." },
      { kata: "lega", makna: "merasa tenang setelah kekhawatiran berkurang", contoh: "Nisa lega ketika menemukan kembali buku pinjamannya." },
    ],
  },
  "BC-K3-B1-08": {
    judul: "Kamus persahabatan",
    pengantar: "Kamus pendamping Bab 1. Coba pakai satu kata dalam kalimat tentang sahabatmu.",
    jenis: "panduan", edisi: "UK",
    lema: [
      { kata: "sahabat", makna: "teman yang dekat dengan kita", contoh: "Sejak pindah rumah, aku sering berkirim surat dengan sahabatku." },
      { kata: "setia", makna: "tetap mendukung atau menemani meskipun keadaan berubah", contoh: "Dina tetap setia menemani Sari berlatih meski hujan turun." },
      { kata: "menepati", makna: "melakukan sesuatu sesuai janji", contoh: "Beni menepati janji untuk datang lebih awal." },
      { kata: "menyalin", makna: "menulis kembali isi tulisan lain", contoh: "Rima menyalin jadwal piket ke buku kecilnya." },
      { kata: "kabar", makna: "berita tentang keadaan seseorang atau sesuatu", contoh: "Aku bertanya kabar Nenek melalui surat." },
      { kata: "rindu", makna: "ingin sekali bertemu atau merasakan kembali sesuatu", contoh: "Mila rindu bermain dengan teman lamanya." },
      { kata: "menengok", makna: "datang untuk melihat keadaan seseorang", contoh: "Seusai belajar, kami menengok teman yang sedang sakit." },
      { kata: "kampung halaman", makna: "tempat asal seseorang atau keluarganya", contoh: "Saat libur, kami pulang ke kampung halaman Ibu." },
    ],
  },
  "BC-K4-B1-06": {
    judul: "Bandingkan catatan dan tabel",
    pengantar: "Latihan pendamping Bab 1 dengan contoh rekaan, bukan kuis asli dalam buku. Dira merawat bibit di kelas. Ia menyiram bibit pada Senin dan Rabu. Pada Jumat, Dira mengajak temannya ikut merawat. Bacalah juga tabel catatan tinggi bibit.",
    jenis: "latihan", edisi: "UK",
    tabel: {
      judul: "Catatan tinggi bibit Dira",
      kolom: ["Hari", "Tinggi"],
      baris: [["Senin", "8 cm"], ["Rabu", "10 cm"], ["Jumat", "11 cm"]],
    },
    soal: [
      { tanya: "Apa kegiatan Dira yang sama pada Senin dan Rabu menurut bacaan?", pilihan: ["Mengajak teman.", "Menyiram bibit.", "Membeli bibit."], benar: 1, alasan: "Bacaan menyebut bahwa Dira menyiram bibit pada kedua hari itu." },
      { tanya: "Pada hari apa tinggi bibit mencapai 10 cm menurut tabel?", pilihan: ["Senin", "Rabu", "Jumat"], benar: 1, alasan: "Baris Rabu pada tabel mencatat tinggi 10 cm." },
      { tanya: "Kesimpulan mana yang didukung oleh bacaan dan tabel?", pilihan: ["Dira merawat bibit beberapa hari dan tinggi bibit bertambah.", "Dira membeli bibit baru setiap hari.", "Bibit tidak tumbuh meskipun dirawat."], benar: 0, alasan: "Bacaan menceritakan perawatan selama beberapa hari; tabel memperlihatkan catatan tinggi dari 8 cm menjadi 11 cm." },
    ],
  },
  "BC-K5-B1-07": {
    judul: "Kamus autobiografi dan jati diri",
    pengantar: "Kamus pendamping Bab 1. Pilih sebuah kata untuk membantu kamu menulis kisah tentang pengalamanmu.",
    jenis: "panduan", edisi: "UK",
    lema: [
      { kata: "autobiografi", makna: "riwayat hidup yang ditulis oleh orang yang mengalaminya", contoh: "Dalam autobiografinya, Mira menceritakan pengalaman pindah sekolah." },
      { kata: "orientasi", makna: "bagian pembuka yang mengenalkan tokoh atau latar", contoh: "Pada bagian orientasi, Aka menceritakan di mana ia tumbuh." },
      { kata: "reorientasi", makna: "bagian penutup yang meninjau kembali pengalaman atau menyampaikan kesan", contoh: "Dalam reorientasi, Kiki menjelaskan pelajaran yang ia dapat." },
      { kata: "jati diri", makna: "sifat dan pengalaman yang membantu seseorang mengenali dirinya", contoh: "Mengenali kebiasaan dan minatku membantuku memahami jati diri." },
      { kata: "keunikan", makna: "hal khas yang membedakan seseorang atau sesuatu dari yang lain", contoh: "Keunikan Nara adalah caranya menemukan pola dalam gambar." },
      { kata: "merantau", makna: "pergi dan tinggal di daerah lain, misalnya untuk belajar atau bekerja", contoh: "Kakak merantau ke Padang untuk belajar." },
    ],
  },
  "BC-K6-B1-09": {
    judul: "Sunting kalimat agar efektif",
    pengantar: "Latihan tambahan Bab 1. Pilih kalimat yang ringkas tanpa menghilangkan maknanya.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Perbaiki kalimat: “Banyak warga-warga ikut kerja bakti.”", pilihan: ["Banyak warga ikut kerja bakti.", "Warga dia ikut kerja bakti.", "Banyak warga-warga dia ikut kerja bakti."], benar: 0, alasan: "Kata banyak sudah menunjukkan jumlah lebih dari satu sehingga warga tidak perlu diulang." },
      { tanya: "Manakah versi yang efektif dari “Rini turun ke bawah dari panggung”?", pilihan: ["Rini turun ke bawah sekali dari panggung.", "Rini turun dari panggung.", "Rini dia turun ke bawah panggung."], benar: 1, alasan: "Kata turun sudah menyatakan arah ke bawah." },
      { tanya: "Perbaiki kalimat: “Mereka saling bantu-membantu menata buku.”", pilihan: ["Mereka saling bantu-membantu semua buku.", "Mereka saling bersama menata buku.", "Mereka saling membantu menata buku."], benar: 2, alasan: "Kata saling sudah menyatakan hubungan timbal balik; tidak perlu bentuk ulang bantu-membantu." },
    ],
  },
  "BC-K1-B2-11": {
    judul: "Membaca suku kata di rumah",
    pengantar: "Latihan tambahan Bab 2. Baca setiap potongan pelan-pelan, lalu satukan bunyinya.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Gabungkan ba dan ju. Kata apa yang terbaca?", pilihan: ["baju", "buku", "bola"], benar: 0, alasan: "Ba dan ju membentuk kata baju." },
      { tanya: "Kata mana yang dimulai dengan suku kata bu?", pilihan: ["baju", "buku", "biola"], benar: 1, alasan: "Kata buku dibaca bu-ku." },
      { tanya: "Mana pasangan suku kata yang membentuk kata “batu”?", pilihan: ["bi-tu", "bu-ta", "ba-tu"], benar: 2, alasan: "Batu dibaca ba-tu: ba diikuti tu." },
    ],
  },
  "BC-K2-B2-14": {
    judul: "Pilih ungkapan yang tepat",
    pengantar: "Latihan tambahan Bab 2. Bayangkan kamu sedang berbicara dengan teman. Apa yang kamu katakan?",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Gelas milik Sita tersenggol olehmu. Apa yang tepat kamu katakan?", pilihan: ["Tolong carikan gelasku.", "Maaf, gelasmu tersenggol.", "Terima kasih atas gelasnya."], benar: 1, alasan: "Kamu meminta maaf karena gelas Sita tersenggol olehmu." },
      { tanya: "Ari meminjamkanmu penghapus. Apa jawabanmu setelah menerimanya?", pilihan: ["Terima kasih, Ari.", "Maaf, aku tidak tahu.", "Tolong pinjamkan lagi."], benar: 0, alasan: "Ucapan terima kasih menunjukkan bahwa kamu menghargai bantuan Ari." },
      { tanya: "Buku di rak terlalu tinggi untukmu. Apa yang bisa kamu katakan kepada kakak?", pilihan: ["Maaf, bukuku tertinggal.", "Terima kasih sudah membaca.", "Kak, tolong ambilkan buku itu."], benar: 2, alasan: "Kata tolong tepat dipakai saat kamu meminta bantuan." },
    ],
  },
  "BC-K3-B2-08": {
    judul: "Kamus musyawarah",
    pengantar: "Panduan Bab 2. Buka kata yang ingin kamu kenali, lalu coba pakai saat berdiskusi di kelas.",
    jenis: "panduan", edisi: "UK",
    lema: [
      { kata: "usul", makna: "gagasan yang diajukan untuk dipertimbangkan", contoh: "Rina mengajukan usul untuk menata ulang pojok baca." },
      { kata: "pendapat", makna: "pikiran atau penilaian seseorang tentang sesuatu", contoh: "Bimo menyampaikan pendapatnya sebelum kelompok mengambil keputusan." },
      { kata: "musyawarah", makna: "pembicaraan bersama untuk mencari keputusan", contoh: "Kami bermusyawarah sebelum memilih kegiatan kelas." },
      { kata: "mufakat", makna: "kesepakatan yang dicapai bersama", contoh: "Kelompok kami mencapai mufakat setelah mendengarkan semua usul." },
    ],
  },
  "BC-K4-B2-06": {
    judul: "Kenali alat, bahan, dan takaran",
    pengantar: "Latihan pendamping Pojok Kata Bab 2. Baca kalimat perintah dan perhatikan fungsi tiap kata.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Dalam “Aduk adonan dengan sendok kayu”, apa yang disebut alat?", pilihan: ["adonan", "sendok kayu", "mengaduk"], benar: 1, alasan: "Sendok kayu dipakai untuk mengaduk. Itulah alatnya." },
      { tanya: "Pada perintah “Masukkan dua sendok makan gula”, apa yang menunjukkan takaran?", pilihan: ["masukkan", "gula", "dua sendok makan"], benar: 2, alasan: "Dua sendok makan menyatakan seberapa banyak gula yang diperlukan." },
      { tanya: "Mana kalimat yang memberi perintah untuk menuang?", pilihan: ["Tuang air ke dalam mangkuk.", "Aduk air dan tepung.", "Cuci mangkuk dengan air."], benar: 0, alasan: "Tuang berarti memindahkan cairan dari satu wadah ke wadah lain." },
    ],
  },
  "BC-K5-B2-06": {
    judul: "Mengenali sinopsis yang menarik",
    pengantar: "Latihan tambahan Bab 2. Bayangkan buku tentang Nisa yang menemukan peta lama di perpustakaan. Ia berusaha mencari tempat yang ditandai pada peta itu.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Kalimat mana yang cocok untuk membuka sinopsis cerita itu?", pilihan: ["Buku ini berisi 88 halaman.", "Nisa menemukan peta lama dan penasaran dengan tanda di sudutnya.", "Nisa menyelesaikan pencarian di halaman terakhir."], benar: 1, alasan: "Kalimat itu memperkenalkan tokoh dan pemicu cerita tanpa membocorkan akhir." },
      { tanya: "Apa yang sebaiknya dimasukkan ke dalam sinopsis singkat cerita ini?", pilihan: ["Kelanjutan setiap bab secara lengkap.", "Harga buku dan alamat toko.", "Tokoh utama dan masalah yang ia hadapi."], benar: 2, alasan: "Tokoh dan masalah utama membantu pembaca memahami gambaran cerita." },
      { tanya: "Setelah menulis sinopsis, mana yang perlu dicek lebih dulu?", pilihan: ["Apakah ringkasan sesuai isi cerita?", "Apakah semua nama tokoh sudah masuk?", "Apakah ringkasan sudah sepanjang satu bab?"], benar: 0, alasan: "Sinopsis harus setia pada isi buku. Tidak semua rincian perlu dimasukkan." },
    ],
  },
  "BC-K6-B2-06": {
    judul: "Bedakan tindakan, watak, dan amanat",
    pengantar: "Latihan pendamping Pojok Kata Bab 2. Baca kisah singkat ini: Wawan menemukan kantong koin di dekat sumur. Ia menyerahkannya kepada penjaga desa agar bisa dikembalikan kepada pemiliknya.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Tindakan apa yang menunjukkan Wawan tidak ingin mengambil milik orang lain?", pilihan: ["Ia lewat di dekat sumur.", "Ia menyerahkan kantong koin kepada penjaga desa.", "Ia melihat kantong koin."], benar: 1, alasan: "Menyerahkan kantong agar dikembalikan menunjukkan pilihan yang dibuat Wawan." },
      { tanya: "Watak apa yang paling jelas dari tindakan itu?", pilihan: ["tergesa-gesa", "mudah marah", "jujur"], benar: 2, alasan: "Wawan tidak menyimpan koin yang bukan miliknya." },
      { tanya: "Apa amanat yang paling sesuai dengan kisah itu?", pilihan: ["Jika menemukan barang orang lain, berusahalah mengembalikannya.", "Jangan pernah berjalan dekat sumur.", "Semua orang harus menyimpan uang di kantong."], benar: 0, alasan: "Amanat diambil dari pilihan Wawan untuk mengembalikan barang yang ia temukan." },
    ],
  },
};

export function cariMateriSD(kode: string | null): MateriSD | undefined {
  return kode && Object.hasOwn(MATERI_SD, kode) ? MATERI_SD[kode] : undefined;
}
