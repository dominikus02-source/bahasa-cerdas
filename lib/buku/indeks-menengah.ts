import smp from "./indeks-smp.json";
import sma from "./indeks-sma.json";
import type { KodeBukuSD } from "./indeks-sd";

export type EdisiMenengah = "U" | "K";
type Halaman = number | string | readonly number[];
export type VarianBukuMenengah = {
  judul?: string;
  halaman?: Halaman;
  petunjuk?: string;
};
export interface KodeBukuMenengah extends KodeBukuSD {
  judul: string;
  aksi?: string;
  halaman?: Halaman | Readonly<{ umum: readonly number[]; kk: readonly number[] }>;
  varian?: Partial<Record<EdisiMenengah, VarianBukuMenengah>>;
}

const entri = [...smp, ...sma] as unknown as readonly KodeBukuMenengah[];
const byCode = new Map(entri.map(e => [e.kode, e]));
export function cariKodeBukuMenengah(kode: string | null) {
  return kode ? byCode.get(kode) ?? null : null;
}
export function daftarKodeBukuMenengah(kelas?: number, kategori?: string) {
  return entri.filter(e => (kelas === undefined || e.kelas === kelas) && (!kategori || e.kategori === kategori));
}
export function seriBukuMenengah(kelas: number) {
  return kelas <= 9 ? "Jelajah Kata" : "Cakrawala Kata";
}
export function labelBagianMenengah(bagian: string) {
  if (bagian === "B0") return "Pengantar dan pelengkap";
  if (/^B\d+$/.test(bagian)) return "Bab " + bagian.slice(1);
  if (/^S[12]$/.test(bagian)) return "Semester " + bagian.slice(1);
  if (bagian === "TKA") return "Pendamping TKA";
  return bagian;
}
export function halamanBukuMenengah(e: KodeBukuMenengah, edisi: EdisiMenengah) {
  const v = e.varian?.[edisi]?.halaman;
  const halaman = e.halaman;
  const nilai = v ?? (halaman && typeof halaman === "object" && "umum" in halaman
    ? edisi === "U" ? halaman.umum : halaman.kk : halaman);
  if (typeof nilai === "number" || typeof nilai === "string") return String(nilai);
  return Array.isArray(nilai) && nilai.length ? nilai.join(", ") : null;
}

