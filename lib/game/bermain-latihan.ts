export type Mode = "susun" | "rumpang" | "pasangan" | "makna";
export type Level = "mudah" | "sedang" | "tantangan";

type Word = {
  word: string;
  hint: string;
  category: string;
  synonym?: string;
  antonym?: string;
};

const WORDS: Word[] = [
  ["PANAS", "Suhu yang tinggi, seperti air mendidih", "Sifat"],
  ["DINGIN", "Suhu yang rendah", "Sifat"],
  ["MUDA", "Belum berusia tua", "Sifat"],
  ["TUA", "Sudah berusia lanjut", "Sifat"],
  ["BARU", "Belum lama dibuat atau digunakan", "Sifat"],
  ["LAMA", "Sudah berlangsung sejak dahulu", "Waktu"],
  ["INDAH", "Sedap dipandang", "Sifat"],
  ["HEMAT", "Tidak boros menggunakan sesuatu", "Sifat"],
  ["SOPAN", "Bertingkah laku santun", "Sifat"],
  ["RAMAH", "Baik dan menyenangkan kepada orang lain", "Sifat"],
  ["TAKUT", "Merasa gentar terhadap sesuatu", "Perasaan"],
  ["GAGAH", "Tampak perkasa", "Sifat"],
  ["API", "Panas dan menyala", "Alam"],
  ["AIR", "Untuk minum dan mandi", "Alam"],
  ["AYAM", "Unggas yang berkokok atau berkotek", "Hewan"],
  ["BOLA", "Benda bulat yang ditendang ke gawang", "Benda"],
  ["BUKU", "Kumpulan halaman yang dijilid", "Sekolah"],
  ["BURUNG", "Hewan berbulu dan berparuh", "Hewan"],
  ["DAUN", "Bagian tumbuhan yang hijau", "Alam"],
  ["GULA", "Rasanya manis", "Makanan"],
  ["HUJAN", "Air yang turun dari langit", "Alam"],
  ["IKAN", "Hewan bersirip yang hidup di air", "Hewan"],
  ["JAM", "Menunjukkan waktu", "Benda"],
  ["KAKI", "Bagian tubuh yang memakai sepatu", "Tubuh"],
  ["KAPAL", "Kendaraan di air", "Kendaraan"],
  ["KUCING", "Hewan yang suka mengeong", "Hewan"],
  ["LAPAR", "Ingin makan", "Perasaan"],
  ["LILIN", "Bisa menyala saat gelap", "Benda"],
  ["MATA", "Untuk melihat", "Tubuh"],
  ["MEJA", "Tempat meletakkan barang", "Benda"],
  ["NASI", "Makanan pokok", "Makanan"],
  ["OBAT", "Dipakai saat sakit", "Kesehatan"],
  ["PAGI", "Waktu setelah malam", "Waktu"],
  ["PENA", "Untuk menulis", "Sekolah"],
  ["PISANG", "Buah berwarna kuning", "Makanan"],
  ["ROTI", "Makanan dari tepung", "Makanan"],
  ["SAPU", "Untuk membersihkan lantai", "Benda"],
  ["SEPATU", "Dipakai di kaki", "Pakaian"],
  ["SENANG", "Perasaan gembira", "Perasaan"],
  ["SIANG", "Saat matahari terang", "Waktu"],
  ["SUSU", "Minuman yang dapat berasal dari sapi", "Makanan"],
  ["TAS", "Tempat membawa buku", "Sekolah"],
  ["TELUR", "Bisa dimasak atau direbus", "Makanan"],
  ["TOPI", "Dipakai di kepala", "Pakaian"],
  ["ULAT", "Hewan kecil yang bisa jadi kupu-kupu", "Hewan"],
  ["WAKTU", "Terus berjalan setiap hari", "Waktu"],
  ["BESAR", "Berukuran lebih dari biasa", "Sifat"],
  ["CEPAT", "Lawan kata lambat", "Sifat"],
  ["CERDAS", "Pandai memahami sesuatu", "Sifat"],
  ["GELAP", "Lawan kata terang", "Sifat"],
  ["HALUS", "Tidak kasar", "Sifat"],
  ["KECIL", "Tidak besar", "Sifat"],
  ["KOTOR", "Ada noda atau debu", "Sifat"],
  ["KUAT", "Bertenaga, mampu mengangkat beban berat", "Sifat"],
  ["LAMBAT", "Bergerak tidak cepat", "Sifat"],
  ["MANIS", "Rasa seperti gula", "Sifat"],
  ["RAJIN", "Suka belajar dan bekerja", "Sifat"],
  ["RAMAI", "Banyak orang atau suara", "Sifat"],
  ["SEDIH", "Perasaan saat ingin menangis", "Perasaan"],
  ["TINGGI", "Lawan kata rendah", "Sifat"],
  ["TERANG", "Banyak cahaya", "Sifat"],
  ["TENANG", "Tidak gaduh", "Sifat"],
  ["BERSIH", "Tidak kotor", "Sifat"],
  ["BERANI", "Tidak takut menghadapi tantangan", "Sifat"],
  ["BUNGA", "Bagian tumbuhan yang indah", "Alam"],
  ["CERI", "Buah kecil berwarna merah", "Makanan"],
  ["DURIAN", "Buah berduri dengan aroma kuat", "Makanan"],
  ["GAJAH", "Hewan besar dengan belalai", "Hewan"],
  ["HUTAN", "Tempat banyak pohon", "Alam"],
  ["JERUK", "Buah yang kaya vitamin C", "Makanan"],
  ["KELINCI", "Hewan yang suka melompat", "Hewan"],
  ["MELATI", "Bunga kecil yang harum", "Alam"],
  ["MOBIL", "Kendaraan beroda empat", "Kendaraan"],
  ["MOTOR", "Kendaraan roda dua", "Kendaraan"],
  ["PAYUNG", "Dipakai saat hujan", "Benda"],
  ["PELANGI", "Muncul dengan banyak warna setelah hujan", "Alam"],
  ["PERAHU", "Kendaraan kecil di air", "Kendaraan"],
  ["SEKOLAH", "Tempat belajar", "Sekolah"],
  ["SEPEDA", "Kendaraan yang dikayuh", "Kendaraan"],
  ["TEMAN", "Orang yang kita sukai untuk bermain", "Sosial"],
  ["TAMAN", "Tempat dengan banyak tanaman", "Tempat"],
  ["BINTANG", "Benda langit yang tampak berkelap-kelip", "Alam"],
  ["BULAN", "Satelit alami Bumi yang tampak sabit atau bulat", "Alam"],
  ["MATAHARI", "Terbit pada pagi hari", "Alam"],
  ["KUPU-KUPU", "Serangga bersayap indah", "Hewan"],
  ["LAPANGAN", "Tempat luas untuk bermain", "Tempat"],
  ["PERPUSTAKAAN", "Tempat meminjam buku", "Sekolah"],
  ["PETUALANG", "Orang yang suka menjelajah", "Orang"],
  ["PELANGGAN", "Orang yang membeli barang", "Orang"],
  ["PERMAINAN", "Kegiatan yang dilakukan untuk bersenang-senang", "Kegiatan"],
].map(([word, hint, category]) => ({ word, hint, category }));

type MeaningKind = "sinonim" | "lawan";

type MeaningPair = {
  source: string;
  answer: string;
  kind: MeaningKind;
};

const MEANING_PAIRS: MeaningPair[] = [
  // Tantangan tambahan: pasangan kata sehari-hari, tanpa mengganti mode permainan.
  { source: "PANAS", answer: "DINGIN", kind: "lawan" },
  { source: "MUDA", answer: "TUA", kind: "lawan" },
  { source: "BARU", answer: "LAMA", kind: "lawan" },
  { source: "HEMAT", answer: "BOROS", kind: "lawan" },
  { source: "SOPAN", answer: "TIDAK SOPAN", kind: "lawan" },
  { source: "TAKUT", answer: "BERANI", kind: "lawan" },
  { source: "INDAH", answer: "ELOK", kind: "sinonim" },
  { source: "RAMAH", answer: "BERSAHABAT", kind: "sinonim" },
  { source: "GAGAH", answer: "PERKASA", kind: "sinonim" },
  { source: "BESAR", answer: "KECIL", kind: "lawan" },
  { source: "CEPAT", answer: "LAMBAT", kind: "lawan" },
  { source: "TERANG", answer: "GELAP", kind: "lawan" },
  { source: "BERSIH", answer: "KOTOR", kind: "lawan" },
  { source: "TINGGI", answer: "RENDAH", kind: "lawan" },
  { source: "SENANG", answer: "GEMBIRA", kind: "sinonim" },
  { source: "CERDAS", answer: "PINTAR", kind: "sinonim" },
  { source: "RAJIN", answer: "TEKUN", kind: "sinonim" },
  { source: "TENANG", answer: "DAMAI", kind: "sinonim" },
  { source: "SEDIH", answer: "GEMBIRA", kind: "lawan" },
  { source: "KUAT", answer: "LEMAH", kind: "lawan" },
  { source: "RAMAI", answer: "SEPI", kind: "lawan" },
  { source: "MANIS", answer: "PAHIT", kind: "lawan" },
  { source: "HALUS", answer: "KASAR", kind: "lawan" },
  { source: "BERANI", answer: "TAKUT", kind: "lawan" },
];

const contexts = [
  ["BUKU", "Aku membuka halaman pertama ... cerita."],
  ["PENA", "Aku mengisi ... dengan tinta biru."],
  ["SAPU", "Lantai berdebu. Aku mengambil ... lidi."],
  ["MATA", "Aku memejamkan ... sebelum tidur."],
  ["IKAN", "Di akuarium, ... berenang dengan siripnya."],
  ["AYAM", "Pagi tadi, ... jantan berkokok."],
  ["TAS", "Aku memasukkan bekal ke dalam ... sekolah."],
  ["JAM", "Jarum ... menunjuk pukul tujuh."],
  ["GULA", "Teh ini terlalu manis karena kebanyakan ... pasir."],
  ["HUJAN", "Tetes ... membasahi atap rumah."],
  ["PAYUNG", "Saat gerimis, Sari membuka ... agar tidak basah."],
  ["KELINCI", "... bertelinga panjang itu melompat ke kebun wortel."],
  ["SEPEDA", "Kakak mengayuh ... beroda dua."],
  ["LILIN", "Adik meniup ... di atas kue ulang tahunnya."],
  ["GAJAH", "... menyemprotkan air dengan belalainya."],
  ["KUCING", "... itu mengeong di depan pintu."],
  ["SEPATU", "Aku mengikat tali ... sebelum berlari."],
  ["PELANGI", "Setelah hujan, ... melengkung warna-warni di langit."],
  ["BINTANG", "Malam ini ribuan ... berkelap-kelip di langit."],
  ["PERPUSTAKAAN", "Di sekolah, kami meminjam buku dari ... ."],
  ["KUPU-KUPU", "Setelah menjadi kepompong, ulat berubah menjadi ... ."],
  ["LAPANGAN", "Kami berlomba lari mengelilingi ... sepak bola."],
  ["MATAHARI", "Pagi ini ... terbit dari timur."],
  ["SEKOLAH", "Kami mengenakan seragam untuk pergi ke ... ."],
];
export type Question = {
  prompt: string;
  key: string;
  answer: string;
  options: string[];
  why: string;
  hint: string;
  pattern?: string;
};
function mix<T>(xs: T[]) {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function lesson(mode: Mode, level: Level): Question[] {
  const limit = { mudah: 5, sedang: 7, tantangan: 12 }[level],
    count = level === "mudah" ? 3 : 4;
  const choices = (answer: string, all: string[]) =>
    mix([
      answer,
      ...mix([...new Set(all)].filter((v) => v !== answer)).slice(0, count - 1),
    ]);
  const pool = WORDS.filter((w) => w.word.length <= limit);
  if (mode === "pasangan") {
    const rows = contexts.filter(([word]) => word.length <= limit);
    return mix(rows)
      .slice(0, 8)
      .map(([key, prompt]) => ({
        prompt: prompt.replace("... .", "___.").replace("...", "___"),
        key,
        answer: key,
        options: choices(
          key,
          rows.map((x) => x[0]),
        ),
        why: prompt
          .replace("... .", "___.")
          .replace("...", "___")
          .replace("___", (_, offset) =>
            offset ? key.toLowerCase() : key[0] + key.slice(1).toLowerCase(),
          ),
        hint: pool.find((w) => w.word === key)!.hint,
      }));
  }
  if (mode === "makna") {
    const rows = MEANING_PAIRS.filter(
      (p) =>
        p.source.length <= limit && (level !== "mudah" || p.answer.length <= 6),
    );
    return mix(rows)
      .slice(0, 8)
      .map(({ source: key, answer, kind }) => {
        const relation = kind === "lawan" ? "Lawan kata" : "Persamaan kata";
        return {
          key,
          prompt: relation + " " + key,
          answer,
          options: choices(
            answer,
            rows
              .filter((v) => v.kind === kind && v.answer !== key)
              .map((v) => v.answer)
              .concat(
                ["RAPI", "LUAS", "KUNING", "BULAT"].filter((v) => v !== key),
              ),
          ),
          why:
            relation +
            " " +
            key.toLowerCase() +
            " adalah " +
            answer.toLowerCase() +
            ".",
          hint: "Jawabannya diawali huruf " + answer[0] + ".",
        };
      });
  }
  const words =
    level === "mudah"
      ? pool
      : pool.filter((w) => w.word.length >= (level === "sedang" ? 5 : 6));
  return mix(words)
    .slice(0, 8)
    .map(({ word: key, hint: prompt, category }) => {
      const why = key + " · " + prompt,
        hint =
          category +
          " · Diawali " +
          key[0] +
          ", diakhiri " +
          key[key.length - 1] +
          ".";
      if (mode === "susun") {
        const options = mix([...key].filter((c) => c !== "-"));
        if (options.join("") === key.split("-").join(""))
          options.push(options.shift()!);
        return { key, prompt, why, hint, answer: key, options };
      }
      const index = mix(
        [...key].map((_, i) => i).filter((i) => key[i] !== "-" && i > 0),
      )[0];
      const answer = key[index];
      return {
        key,
        prompt,
        why,
        hint:
          category +
          " · Cari huruf " +
          ("AEIOU".includes(answer) ? "vokal" : "konsonan") +
          ".",
        answer,
        pattern: key.slice(0, index) + "_" + key.slice(index + 1),
        options: choices(answer, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]),
      };
    });
}
