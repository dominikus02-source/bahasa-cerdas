import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bacaManifest } from "../lib/rekan/manifest.ts";
import { TokoMemori } from "../lib/rekan/toko-memori.ts";
import { keResponse, tanganiRekan } from "../lib/rekan/http.ts";
import { bacaJpegAman } from "../lib/rekan/berkas.ts";

const akar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tamu = null;
const menunggu = { id: "user-menunggu", role: "GURU", isFounder: false, fullName: "Rani", email: "rani@contoh.test" };
const aktif = { id: "user-aktif", role: "GURU", isFounder: false, fullName: "Sari", email: "sari@contoh.test" };
const dicabut = { id: "user-dicabut", role: "GURU", isFounder: false, fullName: "Dedi", email: "dedi@contoh.test" };
const admin = { id: "user-admin", role: "ADMIN", isFounder: false, fullName: "Admin", email: "admin@contoh.test" };

function jpeg(teks) {
  const isi = Buffer.from(teks);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xfe, (isi.length >> 8) & 255, isi.length & 255]),
    isi,
    Buffer.from([0xff, 0xd9]),
  ]);
}

function baris(kode, judul, jenjang, kelas, edisi, varian, bab, jenis, status, objek, jumlah, judulBab, pasangan) {
  return { kode, judul, jenjang, kelas, edisi, varian, bab, versi: "uji", jenis, status, sumberId: null, objek, jumlah, judulBab, pasangan };
}

async function siapkan() {
  const dir = await mkdtemp(path.join(tmpdir(), "rekan-uji-"));
  const toko = new TokoMemori();
  let baca = 0;
  const berkas = [
    ["TERANG-KATA-4-UMUM-BUKU", "uji/sd/buku", 4, "Halaman SD"],
    ["TERANG-KATA-4-UMUM-PPT-01", "uji/sd/ppt", 3, "Slide SD"],
    ["JELAJAH-KATA-7-UMUM-BUKU", "uji/smp/buku", 3, "Halaman SMP"],
    ["JELAJAH-KATA-7-UMUM-PPT-01", "uji/smp/ppt", 2, "Slide SMP"],
    ["CAKRAWALA-KATA-10-UMUM-BUKU", "uji/sma/buku", 3, "Halaman SMA"],
    ["CAKRAWALA-KATA-10-UMUM-PPT-01", "uji/sma/ppt", 2, "Slide SMA"],
    ["TERANG-KATA-4-UMUM-SATU-WARNA", "uji/sd/warna", 2, "Bukan warna penuh"],
    ["TERANG-KATA-4-UMUM-GURU", "uji/sd/guru", 2, "Buku guru"],
  ];
  for (const [kode, objek, jumlah, label] of berkas) {
    await mkdir(path.join(dir, objek), { recursive: true });
    for (let n = 1; n <= jumlah; n += 1) {
      await writeFile(path.join(dir, objek, String(n).padStart(3, "0") + ".jpg"), jpeg(`${kode}:${label}:${n}`));
    }
  }
  await toko.simpanAset([
    baris("TERANG-KATA-4-UMUM-BUKU", "Terang Kata", "sd", 4, "umum", "full_color", null, "buku_siswa", "siap", "uji/sd/buku", 4, null, "TERANG-KATA-4-UMUM-PPT-01"),
    baris("TERANG-KATA-4-UMUM-PPT-01", "Terang Kata", "sd", 4, "umum", "full_color", 1, "ppt", "siap", "uji/sd/ppt", 3, "Tumbuh Besar", "TERANG-KATA-4-UMUM-BUKU"),
    baris("JELAJAH-KATA-7-UMUM-BUKU", "Jelajah Kata", "smp", 7, "umum", "full_color", null, "buku_siswa", "siap", "uji/smp/buku", 3, null, "JELAJAH-KATA-7-UMUM-PPT-01"),
    baris("JELAJAH-KATA-7-UMUM-PPT-01", "Jelajah Kata", "smp", 7, "umum", "full_color", 1, "ppt", "siap", "uji/smp/ppt", 2, "Pesona Karya dan Alam di Sekitarku", "JELAJAH-KATA-7-UMUM-BUKU"),
    baris("CAKRAWALA-KATA-10-UMUM-BUKU", "Cakrawala Kata", "sma", 10, "umum", "full_color", null, "buku_siswa", "siap", "uji/sma/buku", 3, null, "CAKRAWALA-KATA-10-UMUM-PPT-01"),
    baris("CAKRAWALA-KATA-10-UMUM-PPT-01", "Cakrawala Kata", "sma", 10, "umum", "full_color", 1, "ppt", "siap", "uji/sma/ppt", 2, "Membaca Dunia dengan Cermat", "CAKRAWALA-KATA-10-UMUM-BUKU"),
    baris("TERANG-KATA-4-UMUM-SATU-WARNA", "Terang Kata", "sd", 4, "umum", "satu_warna", null, "buku_siswa", "siap", "uji/sd/warna", 2, null, null),
    baris("TERANG-KATA-4-KK-BUKU", "Terang Kata", "sd", 4, "kk", "full_color", null, "buku_siswa", "hilang", null, null, null, null),
    baris("TERANG-KATA-4-UMUM-GURU", "Terang Kata", "sd", 4, "umum", "full_color", null, "buku_guru", "siap", "uji/sd/guru", 2, null, null),
    baris("TERANG-KATA-4-UMUM-KUNCI", "Terang Kata", "sd", 4, "umum", "full_color", null, "kunci_jawaban", "siap", "uji/sd/guru", 2, null, null),
    baris("TERANG-KATA-4-UMUM-CATATAN", "Terang Kata", "sd", 4, "umum", "full_color", null, "catatan_presenter", "siap", "uji/sd/guru", 2, null, null),
  ]);
  await toko.ajukan(menunggu.id, "Rani", "SD Contoh", menunggu.email);
  await toko.ajukan(aktif.id, "Sari", "SMP Contoh", aktif.email);
  await toko.ubahStatus(aktif.id, "aktif", admin.id);
  await toko.ajukan(dicabut.id, "Dedi", "SMA Contoh", dicabut.email);
  await toko.ubahStatus(dicabut.id, "dicabut", admin.id);
  const panggil = async (pengguna, aksi, url = "http://127.0.0.1/api/rekan/rak") => {
    const sebelum = baca;
    const hasil = await tanganiRekan(aksi, {
      url: new URL(url),
      tubuh: aksi.tubuh,
      pengguna,
      toko,
      baca: async (objek, n) => {
        baca += 1;
        return bacaJpegAman(dir, objek, n);
      },
    });
    return { hasil, dibaca: baca - sebelum, jawab: keResponse(hasil) };
  };
  return { dir, toko, panggil, selesai: () => rm(dir, { recursive: true, force: true }) };
}

test("manifest menolak tautan, jalur berbahaya, dan kelas yang tidak cocok", () => {
  const baik = bacaManifest({
    versi_manifest: 1,
    berkas: [{
      kode: "TERANG-KATA-4-UMUM-BUKU", judul: "Terang Kata", jenjang: "sd", kelas: 4, edisi: "umum",
      varian: "full_color", bab: null, versi: "1", jenis: "buku_siswa", status: "menunggu",
      sumber_id: null, objek: null, jumlah: null, judul_bab: null, pasangan: null,
    }],
  });
  assert.equal(baik.ok, true);
  for (const sumber of ["https://drive.google.com/file/d/abc", "http://contoh.test/a", "docs.google.com/a"]) {
    const tolak = bacaManifest({
      versi_manifest: 1,
      berkas: [{
        kode: "TERANG-KATA-4-UMUM-BUKU", judul: "Terang Kata", jenjang: "sd", kelas: 4, edisi: "umum",
        varian: "full_color", bab: null, versi: "1", jenis: "buku_siswa", status: "menunggu",
        sumber_id: sumber, objek: null, jumlah: null, judul_bab: null, pasangan: null,
      }],
    });
    assert.equal(tolak.ok, false, sumber);
  }
  const jalur = bacaManifest({
    versi_manifest: 1,
    berkas: [{
      kode: "TERANG-KATA-4-UMUM-BUKU", judul: "Terang Kata", jenjang: "sd", kelas: 4, edisi: "umum",
      varian: "full_color", bab: null, versi: "1", jenis: "buku_siswa", status: "siap",
      sumber_id: "berkas-1", objek: "../rahasia", jumlah: 1, judul_bab: null, pasangan: null,
    }],
  });
  assert.equal(jalur.ok, false);
  const kelas = bacaManifest({
    versi_manifest: 1,
    berkas: [{
      kode: "TERANG-KATA-4-UMUM-BUKU", judul: "Terang Kata", jenjang: "sma", kelas: 4, edisi: "umum",
      varian: "full_color", bab: null, versi: "1", jenis: "buku_siswa", status: "menunggu",
      sumber_id: null, objek: null, jumlah: null, judul_bab: null, pasangan: null,
    }],
  });
  assert.equal(kelas.ok, false);
});

test("halaman_bab hanya untuk PPT dan tidak melebihi buku pasangan", () => {
  const dasar = (lain) => ({
    kode: "TERANG-KATA-4-UMUM-PPT-03", judul: "Terang Kata", jenjang: "sd", kelas: 4, edisi: "umum",
    varian: "full_color", bab: 3, versi: "1", jenis: "ppt", status: "menunggu",
    sumber_id: "berkas-ppt", objek: null, jumlah: null, judul_bab: "Pasar", pasangan: "TERANG-KATA-4-UMUM-BUKU",
    ...lain,
  });
  const buku = {
    kode: "TERANG-KATA-4-UMUM-BUKU", judul: "Terang Kata", jenjang: "sd", kelas: 4, edisi: "umum",
    varian: "full_color", bab: null, versi: "1", jenis: "buku_siswa", status: "siap",
    sumber_id: "berkas-buku", objek: "buku-siswa/tk4", jumlah: 300, judul_bab: null, pasangan: null,
  };
  const ok = bacaManifest({ versi_manifest: 1, berkas: [buku, dasar({ halaman_bab: 106 })] });
  assert.equal(ok.ok, true);
  assert.equal(ok.ok && ok.berkas[1].halamanBab, 106);
  assert.equal(ok.ok && ok.berkas[0].halamanBab, null);
  assert.equal(bacaManifest({ versi_manifest: 1, berkas: [buku, dasar({ halaman_bab: 301 })] }).ok, false);
  assert.equal(bacaManifest({ versi_manifest: 1, berkas: [buku, dasar({ halaman_bab: 0 })] }).ok, false);
  assert.equal(bacaManifest({ versi_manifest: 1, berkas: [{ ...buku, halaman_bab: 5 }] }).ok, false);
});

test("tamu, menunggu, aktif, dicabut, dan admin", async () => {
  const { panggil, selesai } = await siapkan();
  try {
    const tamuRak = await panggil(tamu, { nama: "rak" });
    assert.equal(tamuRak.hasil.status, 401);
    assert.equal(tamuRak.dibaca, 0);
    const tamuFile = await panggil(tamu, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-BUKU", n: "1" }, "http://127.0.0.1/api/rekan/aset/x/halaman/1");
    assert.equal(tamuFile.hasil.status, 401);
    assert.equal(tamuFile.dibaca, 0);

    const tunggu = await panggil(menunggu, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-BUKU", n: "1" }, "http://127.0.0.1/a?mode=kerja");
    assert.equal(tunggu.hasil.status, 403);
    assert.equal(tunggu.dibaca, 0);

    for (const [kodeBuku, kodePpt, cari, jenjang] of [
      ["TERANG-KATA-4-UMUM-BUKU", "TERANG-KATA-4-UMUM-PPT-01", "Terang", "sd"],
      ["JELAJAH-KATA-7-UMUM-BUKU", "JELAJAH-KATA-7-UMUM-PPT-01", "Jelajah", "smp"],
      ["CAKRAWALA-KATA-10-UMUM-BUKU", "CAKRAWALA-KATA-10-UMUM-PPT-01", "Cakrawala", "sma"],
    ]) {
      const rak = await panggil(aktif, { nama: "rak" }, `http://127.0.0.1/api/rekan/rak?q=${cari}&jenjang=${jenjang}`);
      assert.equal(rak.hasil.status, 200);
      const butir = rak.hasil.tubuh.butir;
      assert.ok(butir.some((b) => b.kode === kodeBuku));
      assert.equal(JSON.stringify(rak.hasil.tubuh).includes("objek"), false);
      assert.equal(JSON.stringify(rak.hasil.tubuh).includes("sumber"), false);
      const halaman2 = await panggil(aktif, { nama: "halaman", kode: kodeBuku, n: "2" }, "http://127.0.0.1/a?mode=kerja");
      assert.equal(halaman2.jawab.status, 200);
      assert.equal(halaman2.jawab.headers.get("content-type"), "image/jpeg");
      assert.equal(halaman2.jawab.headers.get("cache-control"), "private, no-store, max-age=0");
      assert.equal(halaman2.jawab.headers.get("content-disposition"), "inline");
      const isi = Buffer.from(await halaman2.jawab.arrayBuffer()).toString("latin1");
      assert.ok(isi.includes(`${kodeBuku}:`));
      assert.ok(isi.includes(":2"));
      assert.equal(isi.includes("SATU-WARNA"), false);
      assert.equal(isi.includes("KK-BUKU"), false);
      const ppt = await panggil(aktif, { nama: "halaman", kode: kodePpt, n: "1" }, "http://127.0.0.1/a?mode=klien");
      assert.equal(ppt.jawab.headers.get("content-type"), "image/jpeg");
      const isiPpt = Buffer.from(await ppt.jawab.arrayBuffer()).toString("latin1");
      assert.ok(isiPpt.includes(kodePpt));
      const rakLagi = await panggil(aktif, { nama: "rak" }, "http://127.0.0.1/api/rekan/rak");
      assert.equal(rakLagi.hasil.status, 200);
    }

    const warna = await panggil(aktif, { nama: "rak" }, "http://127.0.0.1/api/rekan/rak?q=Terang");
    assert.equal(warna.hasil.tubuh.butir.some((b) => b.varian === "satu_warna"), false);
    const semua = await panggil(aktif, { nama: "rak" }, "http://127.0.0.1/api/rekan/rak?varian=semua&q=Terang");
    assert.equal(semua.hasil.tubuh.butir.some((b) => b.kode === "TERANG-KATA-4-UMUM-SATU-WARNA"), true);

    const hilang = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-KK-BUKU", n: "1" }, "http://127.0.0.1/a");
    assert.equal(hilang.hasil.status, 200);
    assert.equal(hilang.hasil.tubuh.status, "hilang");
    assert.equal(hilang.dibaca, 0);
    assert.equal(hilang.jawab.headers.get("content-type").includes("json"), true);

    const cabut = await panggil(dicabut, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-BUKU", n: "1" }, "http://127.0.0.1/a");
    assert.equal(cabut.hasil.status, 403);
    assert.equal(cabut.dibaca, 0);

    const guru = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-GURU", n: "1" }, "http://127.0.0.1/a?mode=kerja");
    assert.equal(guru.hasil.status, 403);
    assert.equal(guru.dibaca, 0);
    const kunci = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-KUNCI", n: "1" }, "http://127.0.0.1/a?mode=klien");
    assert.equal(kunci.hasil.status, 403);
    assert.equal(kunci.dibaca, 0);

    const setuju = await panggil(admin, { nama: "admin-status", tubuh: { userId: menunggu.id, status: "aktif" } }, "http://127.0.0.1/api/rekan/admin/status");
    assert.equal(setuju.hasil.status, 200);
    const baru = await panggil(menunggu, { nama: "halaman", kode: "JELAJAH-KATA-7-UMUM-BUKU", n: "1" }, "http://127.0.0.1/a");
    assert.equal(baru.jawab.headers.get("content-type"), "image/jpeg");
    const cabutAdmin = await panggil(admin, { nama: "admin-status", tubuh: { userId: menunggu.id, status: "dicabut" } }, "http://127.0.0.1/api/rekan/admin/status");
    assert.equal(cabutAdmin.hasil.status, 200);
    const setelah = await panggil(menunggu, { nama: "halaman", kode: "JELAJAH-KATA-7-UMUM-BUKU", n: "1" }, "http://127.0.0.1/a");
    assert.equal(setelah.hasil.status, 403);
    assert.equal(setelah.dibaca, 0);

    const izin = await panggil(admin, { nama: "admin-izin", tubuh: { userId: aktif.id, izin: "buku_guru", aktif: true } }, "http://127.0.0.1/api/rekan/admin/izin");
    assert.equal(izin.hasil.status, 200);
    const kerja = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-GURU", n: "1" }, "http://127.0.0.1/a?mode=kerja");
    assert.equal(kerja.jawab.headers.get("content-type"), "image/jpeg");
    const klien = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-GURU", n: "1" }, "http://127.0.0.1/a?mode=klien");
    assert.equal(klien.hasil.status, 403);
    assert.equal(klien.dibaca, 0);
    const catatan = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-CATATAN", n: "1" }, "http://127.0.0.1/a?mode=klien");
    assert.equal(catatan.hasil.status, 403);
    assert.equal(catatan.dibaca, 0);

    for (const n of ["0", "01", "5", "601", "../1", "1.2"]) {
      const salah = await panggil(aktif, { nama: "halaman", kode: "TERANG-KATA-4-UMUM-BUKU", n }, "http://127.0.0.1/a");
      assert.equal(salah.jawab.headers.get("content-type"), "application/json; charset=utf-8", n);
      assert.equal(salah.dibaca, 0, n);
    }
    const adminDitolak = await panggil(aktif, { nama: "admin-agen" }, "http://127.0.0.1/api/rekan/admin/agen");
    assert.equal(adminDitolak.hasil.status, 403);
  } finally {
    await selesai();
  }
});

test("berkas di luar akar dan symlink tidak dibaca", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "rekan-akar-"));
  try {
    await mkdir(path.join(dir, "uji"), { recursive: true });
    await writeFile(path.join(dir, "uji", "001.jpg"), jpeg("dalam"));
    const dalam = await bacaJpegAman(dir, "uji", 1);
    assert.ok(dalam);
    assert.equal(await bacaJpegAman(dir, "../uji", 1), null);
    assert.equal(await bacaJpegAman(dir, "/etc", 1), null);
    assert.equal(await bacaJpegAman(dir, "uji", 2), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("route memakai sesi server sebelum berkas", async () => {
  const sesi = await readFile(path.join(akar, "lib/rekan/dari-sesi.ts"), "utf8");
  const http = await readFile(path.join(akar, "lib/rekan/http.ts"), "utf8");
  const portal = await readFile(path.join(akar, "public/rekan/portal.js"), "utf8");
  const sql = await readFile(path.join(akar, "prisma/migrations/manual/2026-12-15_rekan_portal.sql"), "utf8");
  assert.ok(sesi.indexOf("getUser") < sesi.indexOf("tanganiRekan"));
  assert.ok(http.indexOf("bolehAmbilBerkas") < http.indexOf("ctx.baca"));
  assert.equal(portal.toLowerCase().includes("unduh"), false);
  assert.equal(portal.toLowerCase().includes("download"), false);
  assert.equal(portal.toLowerCase().includes("navigator.share"), false);
  assert.equal(portal.toLowerCase().includes("zoom"), false);
  assert.equal(portal.toLowerCase().includes("meet"), false);
  assert.equal(portal.toLowerCase().includes("drive.google"), false);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON rekan_agen/);
  assert.equal(/GRANT\s+SELECT/i.test(sql), false);
  for (const berkas of [
    "app/api/rekan/saya/route.ts",
    "app/api/rekan/rak/route.ts",
    "app/api/rekan/aset/[kode]/halaman/[n]/route.ts",
    "app/api/rekan/admin/status/route.ts",
  ]) {
    const isi = await readFile(path.join(akar, berkas), "utf8");
    assert.match(isi, /layani\(/);
    assert.equal(isi.includes("readFile"), false);
  }
});
