import assert from "node:assert/strict";
import { cariAudioBuku, normalisasiKodeBuku } from "../lib/buku/audio";

assert.equal(normalisasiKodeBuku(" bc-k4-b1-03 "), "BC-K4-B1-03");
assert.equal(normalisasiKodeBuku(["BC-K4-B1-03"]), null);
assert.equal(normalisasiKodeBuku("https://bahasacerdas.com"), null);
const folio = [[17, 17], [62, 64], [104, 106], [154, 156], [196, 200], [240, 244]];
for (const [i, [umum, kk]] of folio.entries()) {
  const bab = i + 1;
  const item = cariAudioBuku(`BC-K4-B${bab}-03`);
  assert.ok(item);
  assert.equal(item.bab, bab);
  assert.equal(item.aktivitas, `${bab}.2`);
  assert.deepEqual(item.halaman, { umum, kk });
  assert.equal(item.berkas, null);
}
assert.equal(cariAudioBuku("BC-K4-B1-07"), null);
assert.equal(cariAudioBuku("BC-K3-S1-01"), null);
assert.equal(cariAudioBuku("BC-K4-B1-99"), null);
console.log("PASS: kode dan status rekaman. Rekaman memerlukan jalur unduhan anggota sebelum rilis.");
