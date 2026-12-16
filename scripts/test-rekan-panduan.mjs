import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { TokoMemori } from "../lib/rekan/toko-memori.ts";
import { layaniBerkasPanduan } from "../lib/rekan/panduan-http.ts";
import { bacaPdfPanduan } from "../lib/rekan/panduan-berkas.ts";
import { bolehBukaPanduan } from "../lib/rekan/panduan-akses.ts";
import { PANDUAN } from "../lib/rekan/panduan-isi.ts";

const orang = {
  menunggu: { id: "user-menunggu", role: "GURU", isFounder: false },
  aktif: { id: "user-aktif", role: "GURU", isFounder: false },
  dicabut: { id: "user-dicabut", role: "GURU", isFounder: false },
  admin: { id: "user-admin", role: "ADMIN", isFounder: false },
};

async function tokoUji() {
  const toko = new TokoMemori();
  for (const k of ["menunggu", "aktif", "dicabut"]) await toko.ajukan(orang[k].id, k, null, null);
  await toko.ubahStatus(orang.aktif.id, "aktif", orang.admin.id);
  await toko.ubahStatus(orang.dicabut.id, "dicabut", orang.admin.id);
  return toko;
}

const pdf = Buffer.from("%PDF-1.4\n% uji\n%%EOF\n");

test("akses panduan: hanya rekan aktif dan admin", async () => {
  const toko = await tokoUji();
  assert.equal(bolehBukaPanduan(null, null).status, 401);
  assert.equal(bolehBukaPanduan(orang.menunggu, await toko.agen(orang.menunggu.id)).status, 403);
  assert.equal(bolehBukaPanduan(orang.dicabut, await toko.agen(orang.dicabut.id)).status, 403);
  assert.equal(bolehBukaPanduan(orang.aktif, await toko.agen(orang.aktif.id)).boleh, true);
  assert.equal(bolehBukaPanduan(orang.admin, null).boleh, true);
});

test("berkas panduan lewat API mengikuti gerbang yang sama", async () => {
  const toko = await tokoUji();
  const panggil = (pengguna, kode = "proposal", unduh = false) =>
    layaniBerkasPanduan(kode, { pengguna, toko, bacaPdf: async () => pdf, unduh });
  assert.equal((await panggil(null)).status, 401);
  assert.equal((await panggil(orang.menunggu)).status, 403);
  assert.equal((await panggil(orang.dicabut)).status, 403);
  assert.equal((await panggil({ id: "user-tanpa-pengajuan", role: "MURID" })).status, 403);
  const ok = await panggil(orang.aktif, "pegangan", true);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "application/pdf");
  assert.match(ok.headers.get("cache-control"), /no-store/);
  assert.match(ok.headers.get("content-disposition"), /^attachment; filename="Buku-Pegangan-Agen-Rekan-1.1.pdf"$/);
  assert.equal((await panggil(orang.admin, "../../etc/passwd")).status, 404);
  const kosong = await layaniBerkasPanduan("proposal", { pengguna: orang.aktif, toko, bacaPdf: async () => null, unduh: false });
  assert.equal(kosong.status, 404);
});

test("pembaca PDF hanya dari folder privat panduan, menolak symlink", async () => {
  const akar = mkdtempSync(path.join(tmpdir(), "panduan-"));
  mkdirSync(path.join(akar, "panduan"));
  writeFileSync(path.join(akar, "panduan", "proposal-kemitraan-pendidikan-2027-2028.pdf"), pdf);
  writeFileSync(path.join(akar, "lain.pdf"), pdf);
  symlinkSync(path.join(akar, "lain.pdf"), path.join(akar, "panduan", "buku-pegangan-agen-rekan-1.1.pdf"));
  const lama = process.env.REKAN_STORAGE_ROOT;
  process.env.REKAN_STORAGE_ROOT = akar;
  try {
    assert.ok(await bacaPdfPanduan("proposal"));
    assert.equal(await bacaPdfPanduan("pegangan"), null);
    assert.equal(await bacaPdfPanduan("../lain"), null);
    process.env.REKAN_STORAGE_ROOT = "";
    assert.equal(await bacaPdfPanduan("proposal"), null);
  } finally {
    if (lama === undefined) delete process.env.REKAN_STORAGE_ROOT;
    else process.env.REKAN_STORAGE_ROOT = lama;
  }
});

test("isi panduan: bahasa, merek, tanpa tautan Drive, jangkar unik", () => {
  const teks = JSON.stringify(PANDUAN);
  const id = PANDUAN.map((b) => b.id);
  assert.equal(new Set(id).size, id.length);
  assert.equal(/bahasa cerdas/i.test(teks.replace(/PT Bahasa Cerdas Indonesia/g, "")), false);
  for (const t of ["drive.google", "docs.google", "zoom", "google meet", "npwp", "S.Pd", "M.Pd"]) {
    assert.equal(teks.toLowerCase().includes(t.toLowerCase()), false, t);
  }
});

test("PDF proposal tidak ada di repo atau public", () => {
  const akar = new URL("..", import.meta.url).pathname;
  const cek = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", ".git", ".next"].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) cek(p);
      else if (/proposal-kemitraan|pegangan-agen/i.test(e.name)) assert.fail(p);
    }
  };
  cek(path.join(akar, "public"));
  assert.ok(readFileSync(path.join(akar, "app/rekan/panduan/page.tsx"), "utf8").includes("bolehBukaPanduan"));
});
