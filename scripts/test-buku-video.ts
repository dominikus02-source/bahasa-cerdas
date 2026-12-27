import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { statSync,readFileSync } from "node:fs";
import { rentangMedia } from "../lib/buku/media-range";
import { cariVideoBuku } from "../lib/buku/video-menengah";
import naskahFantasi from "../lib/buku/audio-fantasi-smp7.json";
import { suaraIndonesiaLokal,pecahNaskahPerangkat } from "../lib/buku/audio-perangkat-logic";
import { cariNaskahBuku } from "../lib/buku/audio-naskah";
import { cariAktivitasSD } from "../lib/buku/aktivitas-menengah";
import { daftarKodeBukuSD } from "../lib/buku/indeks-sd";
import { daftarKodeBukuMenengah } from "../lib/buku/indeks-menengah";

const video=[...daftarKodeBukuMenengah(),...daftarKodeBukuSD()].filter(e=>e.kategori==="video"&&e.kode!=="BC-K4-B1-10");
assert.equal(video.length,98);
for(const e of video){
  const v=cariVideoBuku(e.kode);
  assert.ok(v,e.kode);
  assert.equal(v.kode,e.kode);
  assert.ok(v.duration>=20&&v.duration<=90&&v.scenes.length>=2);
  assert.ok(/bukan|belum/i.test(v.keterbatasan));
  const f="assets/buku-video/"+e.kode+".mp4";
  assert.equal(statSync(f).size,v.bytes);
  const bytes=readFileSync(f);
  assert.equal(bytes.subarray(4,8).toString(),"ftyp");
  assert.equal(createHash("sha256").update(bytes).digest("hex"),v.sha256);
}
for(const bad of ["BC-K4-B1-10","BC-SMP7-FANTASI-MODEL","BC-SMA11-CERAMAH-UJI","../x","BC-SMP7-NOT-REGISTERED",null])assert.equal(cariVideoBuku(bad),null);
assert.deepEqual(rentangMedia(null,100),{start:0,end:99,partial:false});
assert.deepEqual(rentangMedia("bytes=5-9",100),{start:5,end:9,partial:true});
assert.deepEqual(rentangMedia("bytes=-10",100),{start:90,end:99,partial:true});
assert.deepEqual(rentangMedia("bytes=95-",100),{start:95,end:99,partial:true});
for(const x of ["bytes=100-","bytes=-0","bytes=9-4","bytes=1-2,4-5","bytes=NaN-","bytes=-"])assert.equal(rentangMedia(x,100),null);
assert.ok(naskahFantasi.U.length>300&&naskahFantasi.K.length>300&&naskahFantasi.U!==naskahFantasi.K);
assert.deepEqual(cariNaskahBuku("BC-SMP7-FANTASI-MODEL"),naskahFantasi);
assert.equal(cariNaskahBuku("BC-SMA11-CERAMAH-VIDEO"),null);
assert.equal(cariNaskahBuku("BC-K1-B1-02"),null,"song not reconstructed");
assert.equal(daftarKodeBukuSD().filter(e=>cariNaskahBuku(e.kode)).length,59);
for(const e of daftarKodeBukuSD()){const n=cariNaskahBuku(e.kode);if(n){assert.equal(e.kategori,"audio");assert.ok((n.U??n.K)?.trim());if(e.edisi==="U")assert.equal(n.K,undefined);if(e.edisi==="K")assert.equal(n.U,undefined);}}
assert.equal(suaraIndonesiaLokal([{localService:false,lang:"id-ID"},{localService:true,lang:"en-US"}]),null);
assert.deepEqual(suaraIndonesiaLokal([{localService:true,lang:"id_ID"}]),{localService:true,lang:"id_ID"});
for(const n of Object.values(naskahFantasi))assert.equal(pecahNaskahPerangkat(n).join(" "),n.trim().replace(/\s+/g," "));
// Activity-specific device voice and read-aloud fallback must agree exactly.
// Neighboring explanatory and speech entries intentionally remain as before.
const companionPrefix="Minta guru atau orang dewasa membacakan bagian buku yang ditandai kode ini, bukan menampilkan jawaban. Jika belum dapat, dengarkan contoh rekaan berikut yang dibacakan pendamping:";
const companionFixtures=[
  {
    "code": "BC-K5-B4-06",
    "script": "Di tangan kami, kata-kata jadi jembatan.\nDari pulau ke pulau, salam menemukan teman.\nBerbeda suara, satu ruang untuk mendengar.",
    "question": "Apa yang digambarkan sebagai jembatan, dan apa maksudnya?",
    "example": "Kata-kata digambarkan sebagai jembatan. Maksudnya, kata-kata membantu orang di tempat berbeda saling memahami."
  },
  {
    "code": "BC-K6-B3-05",
    "script": "Pewawancara: Kapan kamu mulai menggambar?\nNarasumber: Saat kelas empat. Saya menggambar ulang peta dari buku lalu membuat peta sendiri.",
    "question": "Ajukan satu pertanyaan terbuka untuk mengetahui proses narasumber belajar membuat peta sendiri, bukan waktu mulainya.",
    "example": "Bagaimana kamu belajar membuat peta sendiri?"
  },
  {
    "code": "BC-K5-B4-03",
    "script": "Di desa rekaan, hujan deras membuat sungai meluap. Warga menanam pohon untuk membantu menjaga tanah.",
    "question": "Apa akibat hujan deras dalam bacaan?",
    "example": "Sungai meluap."
  },
  {
    "code": "BC-K5-B4-05",
    "script": "Di desa rekaan, hujan deras membuat sungai meluap. Warga menanam pohon untuk membantu menjaga tanah.",
    "question": "Apa akibat hujan deras dalam bacaan?",
    "example": "Sungai meluap."
  },
  {
    "code": "BC-K6-B3-03",
    "script": "Teman-teman, mari berlatih membaca setiap hari. Membaca dapat memperluas pengetahuan dan memperkaya kosakata.",
    "question": "Apa gagasan utama pidato rekaan?",
    "example": "Ajakan berlatih membaca."
  }
];
for(const c of companionFixtures){
  const voice=cariNaskahBuku(c.code),activity=cariAktivitasSD(c.code);
  assert.deepEqual(voice,{U:c.script,K:c.script},c.code);
  assert.ok(activity?.jenis==="latihan",c.code);
  assert.equal(activity.prompt,companionPrefix+"\n\n"+c.script+"\n\n"+c.question,c.code);
  assert.equal(activity.contoh,c.example,c.code);
  assert.match(activity.catatan??"",/bukan kunci latihan cetak.*tidak disimpan/);
  assert.equal(pecahNaskahPerangkat(c.script).join(" "),c.script.trim().replace(/\s+/g," "),c.code);
}
console.log("PASS: 98 exact clips, no incorrect media route, byte range controls; distinct edition scripts");
