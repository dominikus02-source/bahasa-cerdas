import data from "./tka-sd-packages.json";
import type { TkaPaket } from "./tka-dummy";
import { normalisasiKodeBuku } from "./audio";
import { cariKodeBukuSD } from "./indeks-sd";

const packages = data as unknown as Readonly<Record<"A"|"B", TkaPaket>>;
export function cariPaketTkaSD(input:unknown): readonly TkaPaket[] {
  const kode = normalisasiKodeBuku(input);
  if (!kode || !["BC-K6-S1-01","BC-K6-S2-01"].includes(kode)) return [];
  const entry = cariKodeBukuSD(kode);
  if (entry?.kelas !== 6 || entry.kategori !== "tka") return [];
  return [packages.A,packages.B];
}
