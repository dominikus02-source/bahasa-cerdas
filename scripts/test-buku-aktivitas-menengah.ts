import assert from "node:assert/strict";
import { daftarKodeBukuMenengah,cariKodeBukuMenengah } from "../lib/buku/indeks-menengah";
import { kontenBukuInteraktif } from "../lib/buku/status-sd";
import { daftarKodeBukuSD } from "../lib/buku/indeks-sd";
import { cariAktivitasSD,cariJudulCetakSD,cariAktivitasMenengah,punyaAktivitasMenengah } from "../lib/buku/aktivitas-menengah";
import { benarUrutan,kartuAwal } from "../lib/buku/aktivitas-logic";
import { handoffBuku,promptNaraBuku } from "../lib/buku/handoff-menengah";

const allSD=daftarKodeBukuSD();
assert.equal(allSD.length,629);
for (const e of allSD) assert.ok(cariJudulCetakSD(e.kode),"missing exact print title "+e.kode);
const sdActivities=allSD.filter(e=>cariAktivitasSD(e.kode));
assert.equal(sdActivities.length,619);
for(const e of allSD){const active=kontenBukuInteraktif(e).status==="siap";assert.equal(Boolean(cariAktivitasSD(e.kode)),!active,"preserve existing active SD "+e.kode);}
const all=daftarKodeBukuMenengah();
const counts:Record<string,number>={};
for (const e of [...all,...sdActivities]){
  const a=e.kelas<=6?cariAktivitasSD(e.kode):cariAktivitasMenengah(e.kode);
  assert.ok(a, "missing activity "+e.kode);
  assert.ok(a.judul.trim()&&a.deskripsi.trim(),e.kode);
  counts[a.jenis]=(counts[a.jenis]??0)+1;
  if(a.jenis==="kuis"){
    assert.ok(a.questions.length>=3,e.kode);
    assert.equal(new Set(a.questions.map(q=>q.soal)).size,a.questions.length,e.kode);
    for(const q of a.questions){
      assert.ok(q.soal.trim()&&q.penjelasan.trim(),e.kode);
      assert.ok(q.pilihan.length>=2&&new Set(q.pilihan).size===q.pilihan.length,e.kode);
      assert.ok(Number.isInteger(q.jawaban)&&q.jawaban>=0&&q.jawaban<q.pilihan.length,e.kode);
    }
  }else if(a.jenis==="susun"){
    assert.ok(a.rounds.length,e.kode);
    for(const r of a.rounds){
      assert.ok(r.soal.trim()&&r.penjelasan.trim(),e.kode);
      assert.ok(r.kartu.length>=2&&new Set(r.kartu).size===r.kartu.length,e.kode);
      assert.deepEqual([...r.urutan].sort((a,b)=>a-b),r.kartu.map((_,i)=>i),e.kode);
      assert.equal(benarUrutan(r.urutan,r.urutan),true);
      assert.equal(benarUrutan(kartuAwal(r.urutan),r.urutan),false);
      assert.equal(benarUrutan(r.urutan.slice(1),r.urutan),false);
    }
  }else if(a.jenis==="pilah"){
    assert.ok(a.kategori.length>=2&&a.kartu.length>=2,e.kode);
    assert.equal(new Set(a.kategori).size,a.kategori.length,e.kode);
    for(const k of a.kartu)assert.ok(k.teks.trim()&&k.penjelasan.trim()&&Number.isInteger(k.kategori)&&k.kategori>=0&&k.kategori<a.kategori.length,e.kode);
  }else if(a.jenis==="latihan") assert.ok(a.prompt.trim(),e.kode);
  else if(a.jenis==="refleksi")assert.ok(a.pertanyaan.length&&a.pertanyaan.every(s=>s.trim()),e.kode);
  else if(a.jenis==="kamus")assert.ok(a.lema.length&&a.lema.every(l=>l.kata&&l.makna&&l.contoh),e.kode);
  else assert.equal(a.jenis,"panduan",e.kode);
  if(e.kelas>=7){
    assert.equal(punyaAktivitasMenengah(cariKodeBukuMenengah(e.kode)!),a.jenis!=="panduan");
    if(e.kategori==="video"||e.kategori==="audio")assert.equal(a.jenis,"panduan","No fake media "+e.kode);
  }
}
const guru={role:"GURU"},murid={role:"MURID"},umum={role:"UMUM"};
const nara=cariKodeBukuMenengah("BC-SMP7-DESKRIPSI-NARA")!;
assert.match(handoffBuku(nara,murid)!.href,/\/arena\/ai\?buku=BC-SMP7-DESKRIPSI-NARA/);
assert.match(handoffBuku(nara,guru)!.href,/\/guru\/ai-bc\?buku=/);
assert.match(promptNaraBuku(nara.kode,murid,"murid"),/kelas 7.*kode kegiatan/i);
assert.equal(promptNaraBuku(nara.kode,murid,"guru"),"");
assert.equal(promptNaraBuku(nara.kode,null,"murid"),"");
assert.equal(promptNaraBuku("BC-SMP7-NOT-REGISTERED",murid,"murid"),"");
assert.equal(promptNaraBuku("BC-SMP7-DESKRIPSI-KARYA",murid,"murid"),"");
assert.equal(promptNaraBuku(["BC-SMP7-DESKRIPSI-NARA"],murid,"murid"),"");
const bab=cariKodeBukuMenengah("BC-SMA11-CERAMAH-BAB")!;
assert.equal(handoffBuku(bab,guru)?.href,"/guru/panduan-guru/xi-ceramah");
assert.equal(handoffBuku(bab,murid),null);
assert.equal(handoffBuku(bab,umum),null);
const karya=cariKodeBukuMenengah("BC-SMP7-DESKRIPSI-KARYA")!;
assert.ok(handoffBuku(karya,murid)?.href.startsWith("/murid/karya/tulis?type="));
assert.equal(handoffBuku(karya,umum),null);
console.log("PASS: activity integrity and role-safe handoff",counts,"SD companion records",sdActivities.length);
