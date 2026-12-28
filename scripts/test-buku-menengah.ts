import assert from "node:assert/strict";
import { daftarKodeBukuSD, KATEGORI_SD } from "../lib/buku/indeks-sd";
import { daftarKodeBukuMenengah, cariKodeBukuMenengah } from "../lib/buku/indeks-menengah";
import { kontenBukuMenengah } from "../lib/buku/status-menengah";
import { normalisasiKodeBuku } from "../lib/buku/audio";
import { loginBukuInteraktif, tujuanBukuDariNext } from "../lib/buku/akses";
import smp from "../lib/buku/materi-smp.json";
import sma from "../lib/buku/materi-sma.json";

const data = daftarKodeBukuMenengah();
const codes = data.map(e => e.kode);
assert.equal(data.length, 377);
assert.deepEqual([7,8,9,10,11,12].map(n => daftarKodeBukuMenengah(n).length), [97,98,72,34,37,39]);
assert.equal(new Set(codes).size, codes.length, "each printed code must resolve to one reconciled entry");
assert.equal(new Set([...daftarKodeBukuSD().map(e => e.kode), ...codes]).size, 629 + codes.length);
for (const kelas of [7,8,9,10,11,12]) {
  const entries = daftarKodeBukuMenengah(kelas);
  assert.ok(entries.length > 0, `missing K${kelas}`);
  assert.ok(entries.every(e => e.kelas === kelas));
  assert.ok(entries.some(e => e.edisi === "UK" || e.edisi === "U"));
  assert.ok(entries.some(e => e.edisi === "UK" || e.edisi === "K"));
}
const available = new Set(Object.keys({...smp,...sma}));
for(const e of data) {
  assert.ok(e.judul.trim() && e.bagian.trim(), e.kode);
  assert.ok(Object.hasOwn(KATEGORI_SD,e.kategori), e.kode);
  assert.ok(["U","K","UK"].includes(e.edisi), e.kode);
  assert.match(e.kode, new RegExp(`^BC-${e.kelas < 10 ? "SMP" : "SMA"}${e.kelas}-`));
  assert.equal(normalisasiKodeBuku(" "+e.kode.toLowerCase()+" "),e.kode);
  assert.equal(cariKodeBukuMenengah(e.kode),e);
  assert.equal(tujuanBukuDariNext("/b/"+e.kode),"/b/"+e.kode);
  assert.equal(new URL(loginBukuInteraktif(e.kode),"https://www.bahasacerdas.com").searchParams.get("next"),"/b/"+e.kode);
  const k = kontenBukuMenengah(e);
  assert.ok(available.has(e.kode), "missing source-based companion: " + e.kode);
  assert.ok(k.materi?.status, "status must be explicit: " + e.kode);
  assert.ok(k.materi?.langkah?.length || k.materi?.varian?.U?.langkah?.length || k.materi?.varian?.K?.langkah?.length || k.materi?.soal?.length, "empty source-based guide: " + e.kode);
  if (k.materi?.status !== "panduan") assert.notEqual(k.status,"siap",e.kode);
  if (e.kategori === "audio" || e.kategori === "video") assert.notEqual(k.status,"siap", e.kode);
  if (k.materi?.soal) for (const q of k.materi.soal) {
    assert.ok(q.tanya && q.alasan);
    assert.ok(Number.isInteger(q.benar) && q.benar >= 0 && q.benar < q.pilihan.length);
  }
}
for (const kode of available) assert.ok(cariKodeBukuMenengah(kode), `orphan content ${kode}`);
for (const invalid of ["BC-K7-B1-01","BC-SMP10-DRAMA-VIDEO","BC-SMA9-PIDATO-BACA","BC-SMA13-PIDATO-VIDEO","BC-SMP9-PIDATO-VIDEO?x=1","BC-SMA11-CERAMAH/VIDEO","BC-SMA11-CERAMAH-VIDEO#x","//evil.example","BC-SMP9-PIDATO-%2f"]) assert.equal(normalisasiKodeBuku(invalid),null, invalid);
for (const bad of ["//evil.example/b/BC-SMP9-PIDATO-VIDEO","/b/BC-SMA11-CERAMAH-VIDEO?next=/admin","/b/../admin","/b/BC-SMP9-PIDATO-VIDEO#x"]) assert.equal(tujuanBukuDariNext(bad),null,bad);
assert.equal(cariKodeBukuMenengah("BC-SMP9-NOT-REGISTERED"),null);
const counts = Object.fromEntries([7,8,9,10,11,12].map(n => [n,daftarKodeBukuMenengah(n).length]));
console.log("PASS exact codes, grades, editions, handoff, status and SD isolation", counts);
console.log("Registry",codes.length,"ready",data.filter(e=>kontenBukuMenengah(e).status==="siap").length,"with text guide",data.filter(e=>kontenBukuMenengah(e).materi).length);
