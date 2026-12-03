import assert from "node:assert/strict";
import { daftarKodeBukuSD, cariKodeBukuSD } from "../lib/buku/indeks-sd";
import { normalisasiKodeBuku, jalurPublikAudioBuku } from "../lib/buku/audio";
const all = daftarKodeBukuSD();
assert.equal(all.length, 629);
assert.equal(new Set(all.map(e => e.kode)).size, 629);
for (const e of all) {
  assert.equal(normalisasiKodeBuku(e.kode.toLowerCase()), e.kode);
  assert.equal(jalurPublikAudioBuku(`/b/${e.kode}`, "GET"), true);
  assert.equal(jalurPublikAudioBuku(`/b/${e.kode}`, "POST"), false);
}
assert.equal(cariKodeBukuSD("BC-K4-B1-03")?.kategori, "audio");
assert.equal(cariKodeBukuSD("BC-K6-S1-01")?.kategori, "tka");
assert.ok(daftarKodeBukuSD(1, "video").every(e => e.kelas === 1 && e.kategori === "video"));
assert.equal(cariKodeBukuSD("BC-K6-B6-99"), null);
console.log("PASS: 629 kode unik, jalur GET, filter kelas/kategori, rute semester, dan penolakan mutasi.");
