import assert from "node:assert/strict";
import { cariAudioBuku, jalurPublikAudioBuku, normalisasiKodeBuku, urlAudioBuku } from "../lib/buku/audio";

assert.equal(normalisasiKodeBuku(" bc-k4-b1-03 "), "BC-K4-B1-03");
assert.equal(normalisasiKodeBuku(["BC-K4-B1-03"]), null);
assert.equal(normalisasiKodeBuku("https://bahasacerdas.com"), null);
assert.equal(urlAudioBuku("../secret.mp3"), null);
assert.equal(urlAudioBuku("pohon-kenari.v1.mp3"), "/audio/buku/pohon-kenari.v1.mp3");
const folio = [[17, 17], [62, 64], [104, 106], [154, 156], [196, 200], [240, 244]];
for (const [i, [umum, kk]] of folio.entries()) {
  const bab = i + 1;
  const item = cariAudioBuku(`BC-K4-B${bab}-03`);
  assert.ok(item);
  assert.equal(item.bab, bab);
  assert.equal(item.aktivitas, `${bab}.2`);
  assert.deepEqual(item.halaman, { umum, kk });
  assert.equal(urlAudioBuku(item.berkas), null);
}
assert.equal(cariAudioBuku("BC-K4-B1-07"), null);
assert.equal(cariAudioBuku("BC-K3-S1-01"), null);
assert.equal(cariAudioBuku("BC-K4-B1-99"), null);
for (const p of ["/b", "/b/BC-K4-B1-03", "/b/bc-k4-b1-03"]) {
  assert.equal(jalurPublikAudioBuku(p, "GET"), true);
  assert.equal(jalurPublikAudioBuku(p, "HEAD"), true);
  assert.equal(jalurPublikAudioBuku(p, "POST"), false);
}
for (const p of ["/admin", "/guru", "/b/private", "/b/BC-K4-B1-03/edit", "/api/kompetensi/audio/id"]) {
  assert.equal(jalurPublikAudioBuku(p, "GET"), false);
}
console.log("PASS: kode, status rekaman, dan batas akses publik");
