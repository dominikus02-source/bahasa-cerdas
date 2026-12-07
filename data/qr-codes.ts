/**
 * Kode QR Jelajah Kata (SMP) dan Cakrawala Kata (SMA) untuk `/b/{KODE}`.
 *
 * Indeks SD tetap di `lib/buku/indeks-sd.ts`. Halaman `app/b/[kode]`
 * memakai kedua indeks: pola `BC-K1`–`BC-K6` ke materi SD, selain itu ke tabel ini.
 *
 * Sumber salinan terakhir (belum dicocokkan ke buku cetak final):
 * daftar kode K7 v5, K8 v5, K9 v5.2, dan Cakrawala Kata K10–K12.
 * `unitId` null = bab belum ada di `data/buku-panduan`; tautan `{unit}` jadi "Segera hadir".
 */

export type QrAudience = "murid" | "guru" | "tamu";

export type QrTargetStatus = "tersedia" | "terdekat" | "segera-hadir";

/** Tujuan per audiens. `{unit}` diganti `unitId` bab. `null` = "Segera hadir". */
export interface QrFeatureRule {
  label: string;
  murid: string | null;
  guru: string | null;
  tamu?: string;
  status: QrTargetStatus;
  catatan?: string;
}

const PANDUAN_BAB = "/guru/panduan-guru/{unit}";

/** Akhiran kode SMP (Jelajah Kata). Keputusan pemetaan asli PR #291. */
export const SMP_FEATURES = {
  VIDEO: { label: "Video Belajar", murid: "/video-belajar", guru: "/video-belajar", tamu: "/video-belajar", status: "tersedia", catatan: "Belum per bab." },
  MODEL: { label: "Teks Model (video)", murid: "/video-belajar", guru: "/video-belajar", tamu: "/video-belajar", status: "terdekat", catatan: "Belum per teks model." },
  KONFIRMASI: { label: "Kuis Konfirmasi", murid: "/arena/jalur-cerdas", guru: PANDUAN_BAB, status: "tersedia" },
  STRUKTUR: { label: "Analisis Teks", murid: "/arena/jalur-cerdas", guru: PANDUAN_BAB, status: "terdekat", catatan: "Fitur Analisis Teks belum ada." },
  KAIDAH: { label: "Latihan Kaidah", murid: "/arena/jalur-cerdas", guru: PANDUAN_BAB, status: "tersedia" },
  LKS01: { label: "Kuis Kilat LKS", murid: "/arena/jalur-cerdas", guru: PANDUAN_BAB, status: "tersedia" },
  ARENA: { label: "Kuis Tempur", murid: "/arena/battle", guru: PANDUAN_BAB, status: "tersedia" },
  GAME: { label: "Main Bersama", murid: "/main-bersama/join", guru: "/main-bersama/layar", tamu: "/main-bersama/join", status: "tersedia" },
  BACA: { label: "Pojok Baca", murid: null, guru: PANDUAN_BAB, status: "segera-hadir", catatan: "Pojok Baca belum ada." },
  NARA: { label: "NARA: Asisten Wicara", murid: "/arena/ai", guru: "/guru/ai-bc", tamu: "/ai-bc", status: "terdekat", catatan: "Obrolan ada; mode wicara belum ada." },
  EYD: { label: "Koreksi EYD", murid: null, guru: "/guru/ai-tools/eyd", status: "segera-hadir", catatan: "Koreksi EYD baru untuk guru." },
  KARYA: { label: "Portofolio dan Karya", murid: "/murid/karya", guru: "/guru/feed-karya", status: "terdekat", catatan: "Halaman Portofolio belum ada." },
  REFLEKSI: { label: "Jurnal Refleksi", murid: null, guru: PANDUAN_BAB, status: "segera-hadir", catatan: "Jurnal refleksi belum ada." },
  EVALUASI: { label: "Uji Unit (digital)", murid: "/murid/tugasku", guru: PANDUAN_BAB, status: "terdekat", catatan: "Uji Unit dibagikan guru sebagai tugas." },
} as const satisfies Record<string, QrFeatureRule>;

/** Akhiran kode SMA (Cakrawala Kata). */
export const SMA_FEATURES = {
  VIDEO: { label: "Video Belajar", murid: "/video-belajar", guru: "/video-belajar", tamu: "/video-belajar", status: "tersedia", catatan: "Belum per bab." },
  BAB: { label: "Halaman Bab", murid: "/murid/belajar", guru: PANDUAN_BAB, status: "tersedia", catatan: "Murid ke Belajar. Guru ke Panduan bab bila unitId ada." },
  KAMUS: { label: "Kamus BahasaCerdas", murid: "/kamus", guru: "/kamus", tamu: "/kamus", status: "tersedia" },
  GAME: { label: "Gim Belajar", murid: "/murid/game", guru: "/guru/game", status: "tersedia" },
  AI: { label: "Asisten AI", murid: "/arena/ai", guru: "/guru/ai-bc", tamu: "/ai-bc", status: "tersedia" },
  KARYA: { label: "Unggah Karya", murid: "/murid/karya/tulis", guru: "/guru/feed-karya", status: "tersedia" },
  LATIH: { label: "Latihan Membaca", murid: "/murid/dokumen-latihan", guru: "/guru/dokumen-latihan", status: "tersedia" },
  UJI: { label: "Uji Unit (digital)", murid: "/murid/tugasku", guru: PANDUAN_BAB, status: "tersedia" },
} as const satisfies Record<string, QrFeatureRule>;

export const SUMATIF_FEATURE: QrFeatureRule = {
  label: "Tes Sumatif",
  murid: "/murid/tugasku",
  guru: "/guru/evaluasi-simulasi",
  status: "terdekat",
  catatan: "Paket sumatif per semester belum ada. Murid ke Tugasku, guru ke Evaluasi Simulasi.",
};

export const TKA_FEATURE: QrFeatureRule = {
  label: "Paket Latihan TKA",
  murid: null,
  guru: null,
  status: "segera-hadir",
  catatan: "CBT 30 soal / 75 menit belum ada di platform.",
};

const FITUR_SMP = ["VIDEO", "MODEL", "KONFIRMASI", "STRUKTUR", "KAIDAH", "LKS01", "ARENA", "GAME", "BACA", "NARA", "EYD", "KARYA", "REFLEKSI", "EVALUASI"] as const;
const FITUR_SMP_TANPA_MODEL = ["VIDEO", "KONFIRMASI", "STRUKTUR", "KAIDAH", "LKS01", "ARENA", "GAME", "BACA", "NARA", "EYD", "KARYA", "REFLEKSI", "EVALUASI"] as const;

export interface QrChapter {
  prefix: string;
  kelas: number;
  buku: "Jelajah Kata" | "Cakrawala Kata";
  bab: number;
  judul: string;
  /** Null bila unit belum ada di Panduan Guru. */
  unitId: string | null;
  fitur: readonly string[];
  /** Masih dikenali, tetapi tidak dicetak di naskah baru. */
  arsip?: boolean;
}

function smp(kelas: number, bab: number, genre: string, judul: string, unitId: string, fitur: readonly string[] = FITUR_SMP, arsip = false): QrChapter {
  return { prefix: `BC-SMP${kelas}-${genre}`, kelas, buku: "Jelajah Kata", bab, judul, unitId, fitur, arsip };
}

function sma(kelas: number, bab: number, genre: string, judul: string, unitId: string | null, fitur: readonly string[]): QrChapter {
  return { prefix: `BC-SMA${kelas}-${genre}`, kelas, buku: "Cakrawala Kata", bab, judul, unitId, fitur };
}

export const QR_CHAPTERS: readonly QrChapter[] = [
  smp(7, 1, "DESKRIPSI", "Teks Deskripsi", "vii-deskripsi"),
  smp(7, 2, "CERITARAKYAT", "Cerita Rakyat: Fabel dan Legenda", "vii-cerita-rakyat"),
  smp(7, 3, "PROSEDUR", "Teks Prosedur", "vii-prosedur"),
  smp(7, 4, "PUISIRAKYAT", "Puisi Rakyat", "vii-puisi-rakyat"),
  smp(7, 5, "LHO", "Laporan Hasil Observasi", "vii-lho"),
  smp(7, 6, "TEKSSURAT", "Teks Surat", "vii-surat", FITUR_SMP_TANPA_MODEL),
  smp(7, 7, "FANTASI", "Cerita Fantasi", "vii-cerita-fantasi"),

  smp(8, 1, "BERITA", "Teks Berita", "viii-berita"),
  smp(8, 2, "DRAMA", "Teks Drama", "viii-drama"),
  smp(8, 3, "EKSPLANASI", "Teks Eksplanasi", "viii-eksplanasi"),
  smp(8, 4, "EKSPOSISI", "Teks Eksposisi", "viii-eksposisi"),
  smp(8, 5, "PUISI", "Teks Puisi Baru", "viii-puisi"),
  smp(8, 6, "ULASAN", "Teks Ulasan", "viii-ulasan"),
  smp(8, 7, "PERSUASIF", "Teks Persuasif", "viii-persuasif"),

  smp(9, 1, "PERCOBAAN", "Teks Laporan Percobaan", "ix-laporan-percobaan"),
  smp(9, 2, "PIDATO", "Teks Pidato Persuasif", "ix-pidato-persuasif"),
  smp(9, 3, "CERPEN", "Teks Cerita Pendek", "ix-cerpen"),
  smp(9, 4, "DISKUSI", "Teks Diskusi", "ix-diskusi"),
  smp(9, 5, "ARTIKEL", "Teks Artikel", "ix-artikel"),
  smp(9, 4, "TANGGAPAN", "Teks Tanggapan", "ix-tanggapan", FITUR_SMP, true),

  sma(10, 1, "LHO", "Laporan Hasil Observasi", "x-lho", ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(10, 2, "DEBAT", "Teks Debat", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),
  sma(10, 3, "ANEKDOT", "Teks Anekdot", "x-anekdot", ["VIDEO", "BAB", "AI", "KARYA", "LATIH", "UJI"]),
  sma(10, 4, "NEGOSIASI", "Teks Negosiasi", "x-negosiasi", ["VIDEO", "BAB", "AI", "KARYA", "LATIH", "UJI"]),
  sma(10, 5, "BIOGRAFI", "Teks Biografi", "x-biografi", ["VIDEO", "BAB", "AI", "KARYA", "LATIH", "UJI"]),
  sma(10, 6, "PUISI", "Puisi Baru Modern", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),
  sma(10, 7, "HIKAYAT", "Hikayat", "x-hikayat", ["VIDEO", "BAB", "AI", "KARYA", "LATIH", "UJI"]),

  sma(11, 1, "PROSEDUR", "Prosedur Kompleks", "xi-prosedur", ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),
  sma(11, 2, "EKSPLANASI", "Teks Eksplanasi", "xi-eksplanasi", ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(11, 3, "CERPEN", "Teks Cerpen", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),
  sma(11, 4, "PROPOSAL", "Proposal Kegiatan", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),
  sma(11, 5, "ILMIAH", "Karya Ilmiah", "xi-karya-ilmiah", ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(11, 6, "RESENSI", "Resensi Pentas Drama/Film", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),
  sma(11, 7, "BERITA", "Teks Berita", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "UJI"]),

  sma(12, 1, "NOVEL", "Novel", "xii-novel", ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(12, 2, "EDITORIAL", "Editorial", "xii-editorial", ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(12, 3, "SEJARAH", "Teks Sejarah", null, ["VIDEO", "BAB", "KAMUS", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(12, 4, "KRITIK", "Esai-Kritik Sastra", null, ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(12, 5, "CERAMAH", "Ceramah", null, ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
  sma(12, 6, "LAMARAN", "Surat Lamaran", "xii-surat-lamaran", ["VIDEO", "BAB", "GAME", "AI", "KARYA", "LATIH", "UJI"]),
];

export interface QrSumatif {
  kode: string;
  alias: readonly string[];
  kelas: number;
  buku: QrChapter["buku"];
  semester: "Ganjil" | "Genap";
  cakupan: string;
}

export const QR_SUMATIF: readonly QrSumatif[] = [
  { kode: "BC-SMP7-SUMATIF-GANJIL", alias: ["BC-SMP7-GANJIL-SUMATIF"], kelas: 7, buku: "Jelajah Kata", semester: "Ganjil", cakupan: "Bab 1–4" },
  { kode: "BC-SMP7-SUMATIF-GENAP", alias: ["BC-SMP7-GENAP-SUMATIF"], kelas: 7, buku: "Jelajah Kata", semester: "Genap", cakupan: "Bab 5–7" },
  { kode: "BC-SMP8-SUMATIF-GANJIL", alias: ["BC-SMP8-GANJIL-SUMATIF"], kelas: 8, buku: "Jelajah Kata", semester: "Ganjil", cakupan: "Bab 1–4" },
  { kode: "BC-SMP8-SUMATIF-GENAP", alias: ["BC-SMP8-GENAP-SUMATIF"], kelas: 8, buku: "Jelajah Kata", semester: "Genap", cakupan: "Bab 5–7" },
  { kode: "BC-SMP9-SUMATIF-GANJIL", alias: ["BC-SMP9-GANJIL-SUMATIF"], kelas: 9, buku: "Jelajah Kata", semester: "Ganjil", cakupan: "Bab 1–3" },
  { kode: "BC-SMP9-SUMATIF-GENAP", alias: ["BC-SMP9-GENAP-SUMATIF"], kelas: 9, buku: "Jelajah Kata", semester: "Genap", cakupan: "Bab 4–5 (Diskusi, Artikel)" },
  { kode: "BC-SMA10-GANJIL-SUMATIF", alias: ["BC-SMA10-SUMATIF-GANJIL"], kelas: 10, buku: "Cakrawala Kata", semester: "Ganjil", cakupan: "Semester Ganjil" },
  { kode: "BC-SMA10-GENAP-SUMATIF", alias: ["BC-SMA10-SUMATIF-GENAP"], kelas: 10, buku: "Cakrawala Kata", semester: "Genap", cakupan: "Semester Genap" },
  { kode: "BC-SMA11-GANJIL-SUMATIF", alias: ["BC-SMA11-SUMATIF-GANJIL"], kelas: 11, buku: "Cakrawala Kata", semester: "Ganjil", cakupan: "Semester Ganjil" },
  { kode: "BC-SMA11-GENAP-SUMATIF", alias: ["BC-SMA11-SUMATIF-GENAP"], kelas: 11, buku: "Cakrawala Kata", semester: "Genap", cakupan: "Semester Genap" },
  { kode: "BC-SMA12-GANJIL-SUMATIF", alias: ["BC-SMA12-SUMATIF-GANJIL"], kelas: 12, buku: "Cakrawala Kata", semester: "Ganjil", cakupan: "Semester Ganjil" },
  { kode: "BC-SMA12-GENAP-SUMATIF", alias: ["BC-SMA12-SUMATIF-GENAP"], kelas: 12, buku: "Cakrawala Kata", semester: "Genap", cakupan: "Semester Genap" },
];

export interface QrPaket {
  kode: string;
  kelas: number;
  buku: QrChapter["buku"];
  judul: string;
}

/** Paket TKA yang dicantumkan di naskah baru. Halaman CBT belum ada. */
export const QR_PAKET: readonly QrPaket[] = [
  { kode: "BC-SMP9-TKA-A", kelas: 9, buku: "Jelajah Kata", judul: "Paket Latihan TKA A" },
  { kode: "BC-SMP9-TKA-B", kelas: 9, buku: "Jelajah Kata", judul: "Paket Latihan TKA B" },
  { kode: "BC-SMA12-TKA-A", kelas: 12, buku: "Cakrawala Kata", judul: "Paket Latihan TKA A" },
  { kode: "BC-SMA12-TKA-B", kelas: 12, buku: "Cakrawala Kata", judul: "Paket Latihan TKA B" },
];
