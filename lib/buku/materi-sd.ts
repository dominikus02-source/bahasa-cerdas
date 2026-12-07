import type { KodeBukuSD } from "./indeks-sd";

type Lema = { kata: string; makna: string; contoh: string };
type Soal = { tanya: string; pilihan: readonly string[]; benar: number; alasan: string };
type MateriSD = {
  judul: string;
  pengantar: string;
  jenis: Extract<KodeBukuSD["kategori"], "latihan" | "panduan">;
  edisi: KodeBukuSD["edisi"];
} & ({ lema: readonly Lema[]; soal?: never } | { soal: readonly Soal[]; lema?: never });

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
    judul: "Bandingkan dua catatan harian",
    pengantar: "Latihan tambahan Bab 1. Senin, Dira menyiram bibit dan menandai kotak jadwal. Rabu, Dira mengukur tinggi bibit, lalu menulis angkanya di buku.",
    jenis: "latihan", edisi: "UK",
    soal: [
      { tanya: "Apa yang sama dari kedua catatan Dira?", pilihan: ["Keduanya menceritakan cara membeli bibit.", "Keduanya mencatat kegiatan merawat bibit.", "Keduanya mencatat tinggi bibit."], benar: 1, alasan: "Pada Senin, Dira menyiram bibit. Pada Rabu, ia mengukur tingginya. Kedua tindakan itu bagian dari merawat dan mengamati bibit." },
      { tanya: "Apa yang baru dilakukan Dira pada Rabu?", pilihan: ["Menyiram bibit.", "Menandai kotak jadwal.", "Mengukur tinggi bibit."], benar: 2, alasan: "Tindakan mengukur dan mencatat angka hanya muncul pada catatan Rabu." },
      { tanya: "Kalimat mana yang berisi fakta dari catatan hari Senin?", pilihan: ["Dira menandai kotak jadwal pada Senin.", "Bibit Dira paling subur.", "Kegiatan Rabu pasti paling mudah."], benar: 0, alasan: "Menandai kotak jadwal tertulis pada catatan Senin. Dua pilihan lain tidak didukung teks." },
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
};

export function cariMateriSD(kode: string | null): MateriSD | undefined {
  return kode && Object.hasOwn(MATERI_SD, kode) ? MATERI_SD[kode] : undefined;
}
