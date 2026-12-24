import assert from "node:assert/strict";
import { daftarKodeBukuSD, cariKodeBukuSD } from "../lib/buku/indeks-sd";
import { normalisasiKodeBuku } from "../lib/buku/audio";
import { kontenBukuInteraktif } from "../lib/buku/status-sd";
import { loginBukuInteraktif, tujuanBukuDariNext } from "../lib/buku/akses";

const all=daftarKodeBukuSD();
assert.equal(all.length,629); assert.equal(new Set(all.map(e=>e.kode)).size,629);
assert.equal(daftarKodeBukuSD(4).length,94);
assert.equal(all.filter(e=>kontenBukuInteraktif(e).status==="siap").length,10);
assert.equal(all.filter(e=>kontenBukuInteraktif(e).status==="rekaman").length,6);
assert.equal(all.filter(e=>kontenBukuInteraktif(e).status==="belum").length,613);
for(const e of all){ assert.equal(normalisasiKodeBuku(e.kode.toLowerCase()),e.kode);assert.equal(tujuanBukuDariNext("/b/"+e.kode),"/b/"+e.kode);assert.equal(new URL(loginBukuInteraktif(e.kode),"https://www.bahasacerdas.com").searchParams.get("next"),"/b/"+e.kode); }
for(const next of ["//evil.example/b/BC-K4-B1-08","/b/../admin","/b/BC-K4-B1-08?next=/admin","https://evil.example","/b/%2Fadmin",null])assert.equal(tujuanBukuDariNext(next),null);
assert.equal(cariKodeBukuSD("BC-K4-B6-99"),null);
for (const kode of ["BC-K4-B1-07","BC-K4-B1-08","BC-K4-B1-11"])assert.equal(kontenBukuInteraktif(cariKodeBukuSD(kode)!).status,"siap");
assert.equal(kontenBukuInteraktif(cariKodeBukuSD("BC-K4-B1-03")!).status,"rekaman");
console.log("PASS 629 unique lookup/return URLs, K4=94; 10 available, 6 pending recording, 613 not available, unsafe return values rejected");
