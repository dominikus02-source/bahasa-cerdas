type SoalGimBuku = { tanya: string; pilihan: readonly string[]; benar: number; alasan: string };

export type GimBukuSD = {
  judul: string;
  petunjuk: string;
  soal: readonly [SoalGimBuku, ...SoalGimBuku[]];
};

// Tumbuh Besar, Bab 1 Terang Kata IV (Umum/KK): contoh asli mengikuti materi buku.
export const GIM_BUKU_SD: Readonly<Record<string, GimBukuSD>> = {
  "BC-K4-B1-08": {
    "judul": "Tebak Kata: Tumbuh Besar",
    "petunjuk": "Baca petunjuknya, lalu pilih kata yang cocok.",
    "soal": [
      {
        "tanya": "Tetap berusaha meskipun mengalami kesulitan.",
        "pilihan": [
          "tangguh",
          "lantang",
          "mandiri"
        ],
        "benar": 0,
        "alasan": "Orang yang tangguh tidak mudah menyerah ketika menghadapi kesulitan."
      },
      {
        "tanya": "Suaranya jelas terdengar sampai ke barisan belakang.",
        "pilihan": [
          "mandiri",
          "lantang",
          "tangguh"
        ],
        "benar": 1,
        "alasan": "Lantang menggambarkan suara yang jelas dan nyaring."
      },
      {
        "tanya": "Melakukan apa yang sudah dijanjikan.",
        "pilihan": [
          "berubah",
          "mengingat",
          "menepati"
        ],
        "benar": 2,
        "alasan": "Menepati berarti melakukan sesuai janji atau aturan."
      },
      {
        "tanya": "Kalender di meja membantu Tio mengingat jadwal latihan. Kalender itu menjadi …",
        "pilihan": [
          "kebiasaan",
          "pengingat",
          "kelebihan"
        ],
        "benar": 1,
        "alasan": "Pengingat membantu kita mengingat sesuatu, misalnya jadwal."
      },
      {
        "tanya": "Tanda khas yang membantu kita mengenali sesuatu.",
        "pilihan": [
          "ciri",
          "watak",
          "kebiasaan"
        ],
        "benar": 0,
        "alasan": "Ciri adalah tanda khas yang membedakan sesuatu dari yang lain."
      }
    ]
  },
  "BC-K4-B1-09": {
    "judul": "Benar–Salah: Bahasa Tumbuh Besar",
    "petunjuk": "Tentukan apakah pernyataan tentang bahasa berikut benar atau salah.",
    "soal": [
      {
        "tanya": "Kalimat “Rani tinggal di Pulau Sumba.” memakai huruf kapital dengan tepat.",
        "pilihan": [
          "Benar",
          "Salah"
        ],
        "benar": 0,
        "alasan": "Pulau Sumba adalah nama tempat. Kata Pulau ikut diawali huruf kapital."
      },
      {
        "tanya": "Kata “Hijau” pada kalimat “Raka membawa tas Hijau.” perlu huruf kapital.",
        "pilihan": [
          "Benar",
          "Salah"
        ],
        "benar": 1,
        "alasan": "Hijau hanya menyatakan warna. Tulis hijau dengan huruf kecil."
      },
      {
        "tanya": "Kalimat “Tolong bantu aku, Kak.” memakai huruf kapital yang tepat pada kata “Kak”.",
        "pilihan": [
          "Benar",
          "Salah"
        ],
        "benar": 0,
        "alasan": "Kak adalah kata sapaan langsung di kalimat itu sehingga diawali huruf kapital."
      },
      {
        "tanya": "Kata “ramah” dalam “Tia ramah kepada teman baru.” menjelaskan warna.",
        "pilihan": [
          "Benar",
          "Salah"
        ],
        "benar": 1,
        "alasan": "Ramah adalah kata sifat yang menggambarkan watak, bukan warna."
      },
      {
        "tanya": "Kalimat “Mereka berenang di sungai.” sudah tepat karena “sungai” tidak diikuti nama tempat.",
        "pilihan": [
          "Benar",
          "Salah"
        ],
        "benar": 0,
        "alasan": "Nama jenis tempat tanpa nama diri ditulis dengan huruf kecil."
      },
      {
        "tanya": "Kalimat “Keluarga Mira bekerja sama merapikan rak buku.” memakai kata berimbuhan dari ber- dan kerja dengan tepat.",
        "pilihan": ["Benar", "Salah"],
        "benar": 0,
        "alasan": "Bentuk yang tepat adalah bekerja, bukan berkerja. Imbuhan ber- pada kata kerja berubah menjadi be-."
      },
      {
        "tanya": "Dalam kalimat “Fani bersepeda ke taman.”, kata bersepeda berarti mempunyai sepeda, bukan mengendarainya.",
        "pilihan": ["Benar", "Salah"],
        "benar": 1,
        "alasan": "Pada kalimat ini ber- dan sepeda membentuk bersepeda, yaitu melakukan kegiatan mengendarai sepeda."
      }
    ]
  }
};

export function cariGimBukuSD(kode: string | null): GimBukuSD | undefined {
  return kode && Object.hasOwn(GIM_BUKU_SD, kode) ? GIM_BUKU_SD[kode] : undefined;
}
