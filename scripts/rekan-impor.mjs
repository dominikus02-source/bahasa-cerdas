/**
 * Impor manifest Program Rekan.
 * Tidak mengunduh dari Drive dan tidak menulis ke produksi.
 *
 *   node --import tsx scripts/rekan-impor.mjs --manifest berkas.json
 *   node --import tsx scripts/rekan-impor.mjs --manifest berkas.json --periksa-berkas
 *   node --import tsx scripts/rekan-impor.mjs --manifest berkas.json --execute
 *
 * --execute hanya bila DATABASE_URL mengarah ke localhost.
 * Berkas disalin hanya bila --salin-dari diisi, dan hanya JPEG ke REKAN_STORAGE_ROOT di luar repo.
 */
import { readFileSync, readdirSync, copyFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bacaManifest } from "../lib/rekan/manifest.ts";

const args = new Map();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  if (!argv[i].startsWith("--")) continue;
  const kunci = argv[i].slice(2);
  const nilai = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "1";
  args.set(kunci, nilai);
}

const manifestPath = args.get("manifest");
if (!manifestPath) {
  console.error("Pakai --manifest berkas.json");
  process.exit(1);
}
const data = JSON.parse(readFileSync(manifestPath, "utf8"));
const hasil = bacaManifest(data);
if (!hasil.ok) {
  for (const galat of hasil.galat) console.error(galat);
  process.exit(1);
}

const hitung = {};
for (const baris of hasil.berkas) hitung[`${baris.jenis}:${baris.status}`] = (hitung[`${baris.jenis}:${baris.status}`] || 0) + 1;
console.log(JSON.stringify({ jumlah: hasil.berkas.length, hitung }, null, 2));

if (args.has("periksa-berkas")) periksa(hasil.berkas);
if (args.has("salin-dari")) salin(hasil.berkas, args.get("salin-dari"));
if (!args.has("execute")) {
  console.log("Dry-run. Tidak ada penulisan basis data.");
  process.exit(0);
}

const host = hostDatabase();
if (host !== "localhost" && host !== "127.0.0.1") {
  console.error("Ditolak: basis data bukan localhost. Migrasi dan unggah produksi butuh persetujuan CEO.");
  process.exit(1);
}
const { tokoPrisma } = await import("../lib/rekan/prisma-toko.ts");
const { db } = await import("../lib/db.ts");
const ringkas = await tokoPrisma(db).simpanAset(hasil.berkas);
console.log(JSON.stringify(ringkas));

function hostDatabase() {
  try { return new URL(process.env.DATABASE_URL || "").hostname; } catch { return ""; }
}

function periksa(berkas) {
  const akar = process.env.REKAN_STORAGE_ROOT;
  if (!akar) {
    console.error("REKAN_STORAGE_ROOT kosong.");
    process.exit(1);
  }
  let gagal = 0;
  for (const baris of berkas) {
    if (baris.status !== "siap") continue;
    const dir = path.resolve(akar, baris.objek);
    if (!dir.startsWith(path.resolve(akar) + path.sep)) {
      console.error(baris.kode + ": objek di luar akar");
      gagal += 1;
      continue;
    }
    const ada = existsSync(dir) ? readdirSync(dir).filter((n) => /^\d{3}\.jpg$/.test(n)).length : 0;
    if (ada !== baris.jumlah) {
      console.error(`${baris.kode}: JPEG ${ada}, indeks ${baris.jumlah}`);
      gagal += 1;
    }
  }
  if (gagal) process.exit(1);
  console.log("Jumlah JPEG cocok dengan indeks.");
}

function salin(berkas, dari) {
  const akar = process.env.REKAN_STORAGE_ROOT;
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  if (!akar) {
    console.error("REKAN_STORAGE_ROOT kosong.");
    process.exit(1);
  }
  const tujuanAkar = path.resolve(akar);
  if (tujuanAkar.startsWith(repo + path.sep) || tujuanAkar === repo) {
    console.error("Ditolak: penyimpanan tidak boleh di dalam repo.");
    process.exit(1);
  }
  for (const baris of berkas) {
    if (!baris.objek || baris.status !== "siap") continue;
    const sumber = path.resolve(dari, baris.objek);
    const tujuan = path.resolve(tujuanAkar, baris.objek);
    if (!sumber.startsWith(path.resolve(dari) + path.sep) || !tujuan.startsWith(tujuanAkar + path.sep)) {
      console.error(baris.kode + ": jalur ditolak");
      process.exit(1);
    }
    mkdirSync(tujuan, { recursive: true });
    for (const nama of readdirSync(sumber)) {
      if (!/^\d{3}\.jpg$/.test(nama)) {
        if (nama !== "index.json") console.error(`${baris.kode}: lewati ${nama}`);
        continue;
      }
      const info = statSync(path.join(sumber, nama));
      if (!info.isFile()) continue;
      copyFileSync(path.join(sumber, nama), path.join(tujuan, nama));
    }
  }
  console.log("JPEG disalin ke penyimpanan lokal. Bukan unggah produksi.");
}
