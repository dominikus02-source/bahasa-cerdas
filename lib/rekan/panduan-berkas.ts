import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import path from "node:path";
import { BERKAS_PANDUAN, type KodeBerkasPanduan } from "./panduan-isi";

const MAKS_PDF = 40 * 1024 * 1024;
const SUBFOLDER = "panduan";

export function berkasPanduan(kode: string) {
  return BERKAS_PANDUAN.find((b) => b.kode === kode) ?? null;
}

export function pdfSah(bytes: Buffer): boolean {
  return bytes.length > 8 && bytes.length <= MAKS_PDF && bytes.subarray(0, 5).toString("latin1") === "%PDF-";
}

/**
 * PDF panduan disimpan di folder privat di luar repo: <REKAN_PANDUAN_ROOT atau REKAN_STORAGE_ROOT>/panduan/.
 * Tidak pernah dibaca dari public/ atau git. Menolak symlink dan jalur di luar akar.
 */
export async function bacaPdfPanduan(kode: KodeBerkasPanduan | string): Promise<Buffer | null> {
  const berkas = berkasPanduan(kode);
  if (!berkas) return null;
  const akarEnv = process.env.REKAN_PANDUAN_ROOT || process.env.REKAN_STORAGE_ROOT;
  if (!akarEnv) return null;
  let akar: string;
  try {
    akar = await realpath(path.join(akarEnv, SUBFOLDER));
  } catch {
    return null;
  }
  const tujuan = path.join(akar, berkas.berkas);
  let nyata: string;
  try {
    nyata = await realpath(tujuan);
  } catch {
    return null;
  }
  if (nyata !== tujuan) return null;
  try {
    const fd = await open(nyata, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const info = await fd.stat();
      if (!info.isFile() || info.size > MAKS_PDF) return null;
      const bytes = await fd.readFile();
      return pdfSah(bytes) ? bytes : null;
    } finally {
      await fd.close();
    }
  } catch {
    return null;
  }
}
