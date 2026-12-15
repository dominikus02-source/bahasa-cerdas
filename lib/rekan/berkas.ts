import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import path from "node:path";

const MAKS_JPEG = 4 * 1024 * 1024;

/** Jalur relatif di dalam akar penyimpanan. Bukan URL dan bukan jalur absolut. */
export function objekAman(objek: string): boolean {
  if (typeof objek !== "string" || objek.length < 1 || objek.length > 180) return false;
  if (objek.includes("..") || objek.includes("\\") || objek.includes("://")) return false;
  if (objek.startsWith("/") || objek.startsWith(".")) return false;
  return /^[a-z0-9][a-z0-9_./-]*$/.test(objek);
}

export function jpegSah(bytes: Buffer): boolean {
  return bytes.length > 4
    && bytes.length <= MAKS_JPEG
    && bytes[0] === 0xff
    && bytes[1] === 0xd8
    && bytes[bytes.length - 2] === 0xff
    && bytes[bytes.length - 1] === 0xd9;
}

/**
 * Membaca satu JPEG yang sudah dirender. Menolak symlink, jalur di luar akar,
 * dan berkas yang bukan JPEG. Tidak memilih edisi lain bila berkas hilang.
 */
export async function bacaJpegAman(akar: string, objek: string, n: number): Promise<Buffer | null> {
  if (!objekAman(objek) || !Number.isInteger(n) || n < 1 || n > 600) return null;
  let root: string;
  try {
    root = await realpath(akar);
  } catch {
    return null;
  }
  const file = path.resolve(root, objek, `${String(n).padStart(3, "0")}.jpg`);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  let nyata: string;
  try {
    nyata = await realpath(file);
  } catch {
    return null;
  }
  if (nyata !== file) return null;
  if (nyata !== root && !nyata.startsWith(root + path.sep)) return null;
  try {
    const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const info = await fd.stat();
      if (!info.isFile() || info.size <= 4 || info.size > MAKS_JPEG) return null;
      const bytes = await fd.readFile();
      if (bytes.length !== info.size || !jpegSah(bytes)) return null;
      return bytes;
    } finally {
      await fd.close();
    }
  } catch {
    return null;
  }
}

/** Pembaca yang dipakai route. Akar kosong berarti tidak ada berkas, bukan fallback ke folder publik. */
export async function bacaDariLingkungan(objek: string, n: number): Promise<Buffer | null> {
  if (!objekAman(objek) || !Number.isInteger(n) || n < 1 || n > 600) return null;
  if (process.env.REKAN_STORAGE === "supabase") return bacaSupabase(objek, n);
  const akar = process.env.REKAN_STORAGE_ROOT;
  if (!akar) return null;
  return bacaJpegAman(akar, objek, n);
}

async function bacaSupabase(objek: string, n: number): Promise<Buffer | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !objekAman(objek)) return null;
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const jalur = `${objek}/${String(n).padStart(3, "0")}.jpg`;
  const { data, error } = await supabase.storage.from("rekan-materi").download(jalur);
  if (error || !data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  return jpegSah(bytes) ? bytes : null;
}
