import indeks from "./indeks-sd.json";

export const KATEGORI_SD = {
  audio: "Audio",
  video: "Video",
  latihan: "Latihan",
  gim: "Gim",
  karya: "Karya dan refleksi",
  panduan: "Panduan dan bacaan",
  tka: "Pendamping TKA",
  lainnya: "Aktivitas lainnya",
} as const;

type Kategori = keyof typeof KATEGORI_SD;
export type EdisiBuku = "U" | "K" | "UK";
export interface KodeBukuSD {
  kode: string;
  kelas: number;
  bagian: string;
  kategori: Kategori;
  edisi: EdisiBuku;
}
const entriSD: readonly KodeBukuSD[] = indeks.map(([kode, kategori, edisi]) => ({
  kode,
  kelas: Number(kode[4]),
  bagian: kode.split("-")[2],
  kategori: kategori as Kategori,
  edisi: edisi as EdisiBuku,
}));

const byCode = new Map(entriSD.map(entri => [entri.kode, entri]));
export function cariKodeBukuSD(kode: string | null) {
  return kode ? byCode.get(kode) ?? null : null;
}

export function daftarKodeBukuSD(kelas?: number, kategori?: string) {
  return entriSD.filter(e => (kelas === undefined || e.kelas === kelas)
    && (!kategori || e.kategori === kategori));
}

export function labelBagian(bagian: string) {
  if (bagian === "B0") return "Pengantar dan pelengkap";
  if (bagian.startsWith("S")) return `Semester ${bagian.slice(1)}`;
  return `Bab ${bagian.slice(1)}`;
}

export function labelEdisi(edisi: EdisiBuku) {
  if (edisi === "UK") return "Umum dan Khusus (KK)";
  return edisi === "U" ? "Umum" : "Khusus (KK)";
}
