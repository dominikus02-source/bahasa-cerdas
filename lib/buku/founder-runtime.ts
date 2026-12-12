import "server-only";
import { constants, type ReadStream } from "node:fs";
import { open, realpath, stat } from "node:fs/promises";
import { getUser } from "@/lib/supabase/server";
import { identitasEdisiBuku } from "./book-editions";
import { bolehBacaRakFounder, parseDaftarPptFounder } from "./founder-policy";

export const headerRakPrivat = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export async function aksesRakFounder() {
  if (process.env.BC_BUKU_FOUNDER_READONLY !== "1") return false;
  return bolehBacaRakFounder(await getUser(), process.env.BC_BUKU_FOUNDER_READONLY);
}
function pathBuku(kode: string) {
  return identitasEdisiBuku(kode)?.kodeBuku === kode ? `/run/bc-buku-view/${kode}` : null;
}
async function metadata(path: string, max: number) {
  try {
    if (await realpath(path) !== path) return null;
    const s = await stat(path);
    return s.isFile() && s.size > 0 && s.size <= max ? s : null;
  } catch { return null; }
}
async function data(path: string, max: number) {
  try {
    if (!await metadata(path,max)) return null;
    const fd = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const s = await fd.stat();
      if (!s.isFile() || s.size <= 0 || s.size > max) return null;
      const bytes = await fd.readFile();
      return bytes.length === s.size ? bytes : null;
    } finally { await fd.close(); }
  } catch { return null; }
}
export async function jumlahHalamanFounder(kode: string) {
  const dir = pathBuku(kode);
  if (!dir) return null;
  try {
    const bytes = await data(`${dir}/index.json`,1024);
    if (!bytes) return null;
    const n = (JSON.parse(bytes.toString()) as {halaman?: unknown} | null)?.halaman;
    return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 600 ? n : null;
  } catch { return null; }
}
export async function gambarRakFounder(kode: string, n: number) {
  const dir = pathBuku(kode);
  const jumlah = dir && await jumlahHalamanFounder(kode);
  if (!jumlah || !Number.isInteger(n) || n < 1 || n > jumlah) return null;
  const b = await data(`${dir}/${String(n).padStart(3,"0")}.jpg`,4*1024*1024);
  return b && b.length > 4 && b[0] === 255 && b[1] === 216 &&
    b[b.length-2] === 255 && b[b.length-1] === 217 ? b : null;
}
export async function daftarPptFounder(kode: string) {
  if (identitasEdisiBuku(kode)?.kodeBuku !== kode) return [];
  const index = await data(`/run/bc-ppt-preview/${kode}/index.json`, 64*1024);
  if (!index) return [];
  try { return parseDaftarPptFounder(JSON.parse(index.toString())); } catch { return []; }
}
export async function pdfPptFounder(kode: string, nomor: string, stream = false) {
  if (!(await daftarPptFounder(kode)).some(p => p.nomor === nomor)) return null;
  const path = `/run/bc-ppt-preview/${kode}/${nomor}.pdf`;
  const max = 30*1024*1024;
  const s = await metadata(path, max);
  if (!s || s.size < 6) return null;
  if (!stream) return { size: s.size, body: null };
  try {
    const fd = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    let handedOff = false;
    try {
      const stat = await fd.stat(), peek = Buffer.alloc(5);
      if (!stat.isFile() || stat.size < 6 || stat.size > max ||
          (await fd.read(peek,0,5,0)).bytesRead !== 5 || peek.toString() !== "%PDF-") return null;
      const body: ReadStream = fd.createReadStream({start:0, end:stat.size - 1, autoClose:true});
      handedOff = true;
      return {size:stat.size,body};
    } finally { if (!handedOff) await fd.close(); }
  } catch { return null; }
}
