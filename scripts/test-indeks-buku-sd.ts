import assert from "node:assert/strict";
import { daftarKodeBukuSD, cariKodeBukuSD } from "../lib/buku/indeks-sd";
import { normalisasiKodeBuku } from "../lib/buku/audio";
import { MATERI_SD, cariMateriSD } from "../lib/buku/materi-sd";
import { PANDUAN_KARYA_SD, cariPanduanKaryaSD } from "../lib/buku/karya-sd";
import { LATIHAN_TKA_SD, cariLatihanTkaSD } from "../lib/buku/tka-sd";
import { GIM_BUKU_SD, cariGimBukuSD } from "../lib/buku/gim-sd";
import { loginBukuInteraktif, tujuanBukuInteraktif, tujuanBukuDariNext } from "../lib/buku/akses";
assert.equal(tujuanBukuInteraktif("https://example.test"), "/b");
assert.equal(tujuanBukuDariNext("/b"), "/b");
assert.equal(tujuanBukuDariNext("/b/bc-k4-b1-08"), "/b/BC-K4-B1-08");
for (const next of ["/b/away", "//example.invalid/b/BC-K4-B1-08", "/b/BC-K4-B1-08?next=/admin", "https://example.invalid", "/b/../admin", null]) {
  assert.equal(tujuanBukuDariNext(next), null);
}
import { kontenBukuInteraktif } from "../lib/buku/status-sd";
const all = daftarKodeBukuSD();
assert.equal(all.length, 629);
assert.equal(new Set(all.map(e => e.kode)).size, 629);
for (const e of all) {
  assert.equal(normalisasiKodeBuku(e.kode.toLowerCase()), e.kode);
  assert.equal(new URL(loginBukuInteraktif(e.kode), "https://www.bahasacerdas.com").searchParams.get("next"), `/b/${e.kode}`);
}
assert.equal(cariKodeBukuSD("BC-K4-B1-03")?.kategori, "audio");
assert.equal(cariKodeBukuSD("BC-K6-S1-01")?.kategori, "tka");
assert.ok(daftarKodeBukuSD(1, "video").every(e => e.kelas === 1 && e.kategori === "video"));
assert.equal(cariKodeBukuSD("BC-K6-B6-99"), null);
console.log("PASS: 629 kode unik, jalur GET, filter kelas/kategori, rute semester, dan tujuan setelah masuk.");

assert.equal(Object.keys(MATERI_SD).length, 12);
for (const bagian of ["B1", "B2"]) {
  const kelas = Object.keys(MATERI_SD).map(cariKodeBukuSD).filter(e => e?.bagian === bagian).map(e => e?.kelas);
  assert.deepEqual(new Set(kelas), new Set([1, 2, 3, 4, 5, 6]));
}
for (const [kode, materi] of Object.entries(MATERI_SD)) {
  const entry = cariKodeBukuSD(kode);
  assert.ok(entry);
  assert.ok(entry.bagian === "B1" || entry.bagian === "B2");
  assert.equal(entry.edisi, materi.edisi);
  assert.equal(entry.kategori, materi.jenis);
  if (materi.soal) for (const soal of materi.soal) {
    assert.ok(Number.isInteger(soal.benar) && soal.benar >= 0 && soal.benar < soal.pilihan.length);
    assert.equal(new Set(soal.pilihan).size, soal.pilihan.length);
    assert.ok(soal.alasan.length > 10);
  }
}
assert.equal(cariMateriSD(null), undefined);
assert.equal(cariMateriSD("constructor"), undefined);
assert.equal(cariMateriSD("BC-K2-B1-12"), undefined);
console.log("PASS: 12 materi Bab 1–2, tipe dan edisi cocok dengan QR cetak.");

assert.equal(Object.keys(PANDUAN_KARYA_SD).length, 4);
for (const [kode, panduan] of Object.entries(PANDUAN_KARYA_SD)) {
  const entry = cariKodeBukuSD(kode);
  assert.equal(entry?.kelas, 4);
  assert.equal(entry?.bagian, "B1");
  assert.equal(entry?.kategori, "karya");
  assert.equal(entry?.edisi, "UK");
  assert.equal(panduan.langkah.length, 3);
}
assert.equal(cariPanduanKaryaSD("constructor"), undefined);
assert.equal(cariPanduanKaryaSD("BC-K4-B1-15"), undefined);
console.log("PASS: 4 panduan karya Bab 1 sesuai kategori dan edisi sumber.");

assert.deepEqual(new Set(Object.keys(LATIHAN_TKA_SD)), new Set(all.filter(e => e.kategori === "tka").map(e => e.kode)));
for (const [kode, latihan] of Object.entries(LATIHAN_TKA_SD)) {
  const entry = cariKodeBukuSD(kode);
  assert.equal(entry?.kelas, 6);
  assert.equal(entry?.edisi, "UK");
  assert.ok(latihan.bacaan.length > 60 && latihan.contoh.length > 30);
}
assert.equal(cariLatihanTkaSD("constructor"), undefined);
assert.equal(cariLatihanTkaSD("BC-K6-S1-02"), undefined);
console.log("PASS: 8 latihan pendamping TKA cocok dengan indeks kelas VI.");

assert.equal(Object.keys(GIM_BUKU_SD).length, 2);
for (const [kode, gim] of Object.entries(GIM_BUKU_SD)) {
  const entry = cariKodeBukuSD(kode);
  assert.equal(entry?.kelas, 4);
  assert.equal(entry?.bagian, "B1");
  assert.equal(entry?.kategori, "gim");
  assert.equal(entry?.edisi, "UK");
  assert.equal(gim.soal.length, 5);
  for (const { pilihan, benar } of gim.soal) {
    assert.equal(new Set(pilihan).size, pilihan.length);
    assert.ok(Number.isInteger(benar) && benar >= 0 && benar < pilihan.length);
  }
}
assert.equal(cariGimBukuSD("constructor"), undefined);
assert.equal(cariGimBukuSD("BC-K4-B1-07"), undefined);
console.log("PASS: 2 ronde gim Kelas IV sesuai indeks.");

const pemetaan = all.map(kontenBukuInteraktif);
assert.equal(pemetaan.filter(e => e.status === "siap").length, 28);
assert.equal(pemetaan.filter(e => e.status === "rekaman").length, 6);
assert.equal(pemetaan.filter(e => e.status === "belum").length, 595);
const felix = cariKodeBukuSD("BC-K4-B1-10");
assert.ok(felix);
assert.equal(kontenBukuInteraktif(felix).contohFelix, true);
for (const entry of [{ ...felix, kategori: "audio" as const }, { ...felix, edisi: "K" as const }, { ...felix, kelas: 5 }]) {
  assert.equal(kontenBukuInteraktif(entry).contohFelix, false);
}
assert.equal(cariKodeBukuSD("BC-K4-B1-11")?.kategori, "karya");
const kodeGim = cariKodeBukuSD("BC-K4-B1-08");
assert.ok(kodeGim);
assert.equal(kontenBukuInteraktif(kodeGim).status, "siap");
assert.equal(kontenBukuInteraktif({ ...kodeGim, edisi: "K" }).status, "belum");
console.log("PASS: status indeks cocok dengan konten, termasuk gim dan rekaman belum siap.");
