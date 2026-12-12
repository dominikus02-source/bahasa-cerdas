import "server-only";
import { open, realpath } from "node:fs/promises";
import { identitasEdisiBuku } from "./book-editions";
import { MAKS_HALAMAN } from "./guru-rak";

const DIREKTORI = "/run/bc-buku-view";
const MAKS_GAMBAR = 4 * 1024 * 1024;

async function bacaBerkas(path: string, limit: number) {
  try {
    if (await realpath(path) !== path) return null;
    const file = await open(path, "r");
    try {
      const s = await file.stat();
      if (!s.isFile() || s.size === 0 || s.size > limit) return null;
      const bytes = Buffer.alloc(s.size);
      const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
      return bytesRead === bytes.length ? bytes : null;
    } finally { await file.close(); }
  } catch { return null; }
}

export async function jumlahHalamanBuku(kode: string) {
  const buku = identitasEdisiBuku(kode);
  if (!buku) return null;
  const raw = await bacaBerkas(`${DIREKTORI}/${buku.kodeBuku}/index.json`, 1024);
  if (!raw) return null;
  try {
    const index = JSON.parse(raw.toString()) as { halaman?: unknown } | null;
    const n = index?.halaman;
    return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= MAKS_HALAMAN ? n : null;
  } catch { return null; }
}

/** Hanya gambar tunggal dari mount privat, tidak pernah mengirimkan PDF sumber. */
export async function gambarHalamanBuku(kode: string, halaman: number) {
  const buku = identitasEdisiBuku(kode);
  if (!buku || !Number.isInteger(halaman) || halaman < 1) return null;
  const jumlah = await jumlahHalamanBuku(buku.kodeBuku);
  if (!jumlah || halaman > jumlah) return null;
  const nomor = String(halaman).padStart(3, "0");
  const bytes = await bacaBerkas(`${DIREKTORI}/${buku.kodeBuku}/${nomor}.jpg`, MAKS_GAMBAR);
  if (!bytes || bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 ||
      bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) return null;
  return bytes;
}
