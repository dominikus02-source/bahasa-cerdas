/**
 * Pratinjau lokal Program Rekan. Bukan produksi.
 * Menjalankan gerbang yang sama dengan route Next, memakai berkas JPEG uji di folder sementara.
 *
 *   node --import tsx scripts/rekan-pratinjau.mjs
 *
 * Mode master asli (basis data localhost dan JPEG hasil render di luar repo):
 *   REKAN_PRATINJAU_ASLI=1 DATABASE_URL=postgresql://...@127.0.0.1/... \
 *   REKAN_STORAGE_ROOT=/jalur/privat node --import tsx scripts/rekan-pratinjau.mjs
 * Login tetap disimulasikan; gerbang izin, basis data, dan berkas memakai jalur yang sama dengan route.
 */
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TokoMemori } from "../lib/rekan/toko-memori.ts";
import { keResponse, tanganiRekan } from "../lib/rekan/http.ts";
import { bacaJpegAman } from "../lib/rekan/berkas.ts";

const akarRepo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const simpan = path.join(tmpdir(), "rekan-pratinjau-" + process.pid);
mkdirSync(simpan, { recursive: true });
const asli = process.env.REKAN_PRATINJAU_ASLI === "1";
const akarAsli = process.env.REKAN_STORAGE_ROOT || "";

const orang = {
  menunggu: { id: "user-menunggu", role: "GURU", isFounder: false, fullName: "Rani Menunggu", email: "rani@contoh.test" },
  aktif: { id: "user-aktif", role: "GURU", isFounder: false, fullName: "Sari Aktif", email: "sari@contoh.test" },
  dicabut: { id: "user-dicabut", role: "GURU", isFounder: false, fullName: "Dedi Dicabut", email: "dedi@contoh.test" },
  admin: { id: "user-admin", role: "ADMIN", isFounder: false, fullName: "Admin Rekan", email: "admin@contoh.test" },
};

const toko = asli ? await tokoAsli(orang) : new TokoMemori();

await toko.ajukan(orang.menunggu.id, orang.menunggu.fullName, "SD Contoh", orang.menunggu.email);
await toko.ajukan(orang.aktif.id, orang.aktif.fullName, "SMP Contoh", orang.aktif.email);
await toko.ubahStatus(orang.aktif.id, "aktif", orang.admin.id);
await toko.ajukan(orang.dicabut.id, orang.dicabut.fullName, "SMA Contoh", orang.dicabut.email);
await toko.ubahStatus(orang.dicabut.id, "dicabut", orang.admin.id);

if (!asli) {
const judul = [
  ["TERANG-KATA-4-UMUM", "Terang Kata", "sd", 4, "Tumbuh Besar", 8, 4],
  ["JELAJAH-KATA-7-UMUM", "Jelajah Kata", "smp", 7, "Pesona Karya dan Alam di Sekitarku", 6, 3],
  ["CAKRAWALA-KATA-10-UMUM", "Cakrawala Kata", "sma", 10, "Membaca Dunia dengan Cermat", 5, 3],
];

for (const [kode, nama, jenjang, kelas, bab, halaman, slide] of judul) {
  const objekBuku = `uji/${kode.toLowerCase()}/buku`;
  const objekPpt = `uji/${kode.toLowerCase()}/ppt-01`;
  tulisHalaman(objekBuku, halaman, `${nama} kelas ${kelas}`, "Halaman");
  tulisHalaman(objekPpt, slide, `${nama} Bab 1`, "Slide");
  const buku = baris(`${kode}-BUKU`, nama, jenjang, kelas, "umum", "full_color", null, "buku_siswa", "siap", objekBuku, halaman, null, `${kode}-PPT-01`);
  const ppt = baris(`${kode}-PPT-01`, nama, jenjang, kelas, "umum", "full_color", 1, "ppt", "siap", objekPpt, slide, bab, `${kode}-BUKU`);
  await toko.simpanAset([buku, ppt]);
}

const objekWarna = "uji/terang-kata-4-umum/satu-warna";
tulisHalaman(objekWarna, 3, "Bukan Full Color", "Halaman");
await toko.simpanAset([
  baris("TERANG-KATA-4-UMUM-SATU-WARNA", "Terang Kata", "sd", 4, "umum", "satu_warna", null, "buku_siswa", "siap", objekWarna, 3, null, null),
  baris("TERANG-KATA-4-KK-BUKU", "Terang Kata", "sd", 4, "kk", "full_color", null, "buku_siswa", "hilang", null, null, null, null),
  baris("TERANG-KATA-4-UMUM-GURU", "Terang Kata", "sd", 4, "umum", "full_color", null, "buku_guru", "siap", "uji/terang-kata-4-umum/guru", 2, null, null),
]);
tulisHalaman("uji/terang-kata-4-umum/guru", 2, "Buku guru uji", "Halaman");
}

async function tokoAsli(daftar) {
  let host = "";
  try { host = new URL(process.env.DATABASE_URL || "").hostname; } catch { host = ""; }
  if (host !== "localhost" && host !== "127.0.0.1") {
    console.error("Ditolak: pratinjau master asli hanya untuk basis data localhost.");
    process.exit(1);
  }
  const akar = path.resolve(akarAsli || ".");
  if (!akarAsli || akar === akarRepo || akar.startsWith(akarRepo + path.sep)) {
    console.error("REKAN_STORAGE_ROOT wajib diisi dan harus di luar repo.");
    process.exit(1);
  }
  const { db } = await import("../lib/db.ts");
  const { tokoPrisma } = await import("../lib/rekan/prisma-toko.ts");
  for (const o of Object.values(daftar)) {
    await db.$executeRaw`
      INSERT INTO "User" (id, "supabaseId", email, "fullName", role, "updatedAt")
      VALUES (${o.id}, ${"pratinjau-" + o.id}, ${o.email}, ${o.fullName}, ${o.role}::"Role", now())
      ON CONFLICT DO NOTHING`;
  }
  return tokoPrisma(db);
}

function baris(kode, judulBuku, jenjang, kelas, edisi, varian, bab, jenis, status, objek, jumlah, judulBab, pasangan) {
  return { kode, judul: judulBuku, jenjang, kelas, edisi, varian, bab, versi: "uji", jenis, status, sumberId: null, objek, jumlah, judulBab, pasangan };
}

function tulisHalaman(objek, jumlah, judulHalaman, jenis) {
  const dir = path.join(simpan, objek);
  mkdirSync(dir, { recursive: true });
  const py = `
from PIL import Image, ImageDraw
import os
d, n, judul, jenis = ${JSON.stringify(dir)}, ${jumlah}, ${JSON.stringify(judulHalaman)}, ${JSON.stringify(jenis)}
for i in range(1, n + 1):
    img = Image.new("RGB", (900, 1200), "#f4f5f7")
    g = ImageDraw.Draw(img)
    g.rectangle((36, 36, 864, 1164), outline="#047857", width=6)
    g.rectangle((36, 36, 864, 120), fill="#7c3aed")
    g.text((56, 70), "BERKAS UJI", fill="white")
    g.text((56, 220), judul, fill="#16181d")
    g.text((56, 280), f"{jenis} {i} dari {n}", fill="#047857")
    g.text((56, 360), "Bukan master penerbit.", fill="#5b6270")
    img.save(os.path.join(d, f"{i:03d}.jpg"), "JPEG", quality=80)
`;
  const hasil = spawnSync("python3", ["-c", py], { encoding: "utf8" });
  if (hasil.status !== 0) throw new Error(hasil.stderr || "gagal menulis JPEG uji");
}

const berkasPublik = {
  "/rekan/portal.js": path.join(akarRepo, "public/rekan/portal.js"),
  "/rekan/portal.css": path.join(akarRepo, "public/rekan/portal.css"),
  "/tema/tokens.css": path.join(akarRepo, "app/theme/tokens.css"),
  "/tema/ui.css": path.join(akarRepo, "app/theme/ui.css"),
};

function html(awal) {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rak Rekan | BahasaCerdas</title><link rel="stylesheet" href="/tema/tokens.css"><link rel="stylesheet" href="/tema/ui.css"><link rel="stylesheet" href="/rekan/portal.css"></head><body data-pratinjau="1" data-sumber="${asli ? "asli" : "uji"}"><main id="main-content" class="rk"><div id="rekan" data-awal="${awal}"></div></main><script src="/rekan/portal.js"></script></body></html>`;
}

const port = Number(process.env.PORT || 4177);
const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  if (berkasPublik[url.pathname]) {
    const tipe = url.pathname.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/css; charset=utf-8";
    res.writeHead(200, { "Content-Type": tipe, "Cache-Control": "no-store" });
    res.end(readFileSync(berkasPublik[url.pathname]));
    return;
  }
  if (url.pathname === "/rekan" || url.pathname === "/rekan/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html("rak"));
    return;
  }
  if (url.pathname === "/rekan/saji") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html("saji"));
    return;
  }
  if (url.pathname === "/pratinjau/masuk" && req.method === "POST") {
    const tubuh = JSON.parse(await bacaTubuh(req) || "{}");
    const id = tubuh.persona === "tamu" ? "" : (orang[tubuh.persona]?.id || "");
    res.writeHead(200, { "Set-Cookie": `rekan_pratinjau=${id}; HttpOnly; SameSite=Lax; Path=/`, "Content-Type": "application/json" });
    res.end("{}");
    return;
  }
  const aksi = rute(url, req.method || "GET");
  if (!aksi) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Tidak ada");
    return;
  }
  const cookie = (req.headers.cookie || "").split(";").map((s) => s.trim()).find((s) => s.startsWith("rekan_pratinjau="));
  const id = cookie ? decodeURIComponent(cookie.split("=")[1] || "") : "";
  const pengguna = Object.values(orang).find((o) => o.id === id) || null;
  let tubuh;
  if (req.method === "POST") tubuh = JSON.parse(await bacaTubuh(req) || "null");
  const hasil = await tanganiRekan(aksi, { url, tubuh, pengguna, toko, baca: (objek, n) => bacaJpegAman(asli ? akarAsli : simpan, objek, n) });
  const jawab = keResponse(hasil);
  res.writeHead(jawab.status, Object.fromEntries(jawab.headers));
  res.end(Buffer.from(await jawab.arrayBuffer()));
});

function rute(url, metode) {
  if (url.pathname === "/api/rekan/saya" && metode === "GET") return { nama: "saya" };
  if (url.pathname === "/api/rekan/ajukan" && metode === "POST") return { nama: "ajukan" };
  if (url.pathname === "/api/rekan/rak" && metode === "GET") return { nama: "rak" };
  if (url.pathname === "/api/rekan/admin/agen" && metode === "GET") return { nama: "admin-agen" };
  if (url.pathname === "/api/rekan/admin/status" && metode === "POST") return { nama: "admin-status" };
  if (url.pathname === "/api/rekan/admin/izin" && metode === "POST") return { nama: "admin-izin" };
  const meta = url.pathname.match(/^\/api\/rekan\/aset\/([A-Z0-9-]+)$/);
  if (meta && metode === "GET") return { nama: "meta", kode: meta[1] };
  const halaman = url.pathname.match(/^\/api\/rekan\/aset\/([A-Z0-9-]+)\/halaman\/([^/]+)$/);
  if (halaman && metode === "GET") return { nama: "halaman", kode: halaman[1], n: halaman[2] };
  return null;
}

function bacaTubuh(req) {
  return new Promise((resolve) => {
    const potong = [];
    req.on("data", (b) => potong.push(b));
    req.on("end", () => resolve(Buffer.concat(potong).toString("utf8")));
  });
}

server.listen(port, "127.0.0.1", () => {
  console.log(`pratinjau rekan http://127.0.0.1:${port}/rekan${asli ? " (master asli)" : ""}`);
});

process.on("SIGINT", () => { rmSync(simpan, { recursive: true, force: true }); process.exit(0); });
