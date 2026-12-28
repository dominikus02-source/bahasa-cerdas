import assert from "node:assert/strict";
import { cariPaketTkaSD } from "../lib/buku/tka-sd";
import { cariTkaDummy } from "../lib/buku/tka-dummy";
import { lengkap,tepat,sisaDetik,waktuLabel } from "../lib/buku/tka-dummy-logic";
const keys=["BC-SMP9-TKA-A","BC-SMP9-TKA-B","BC-SMA12-TKA-A","BC-SMA12-TKA-B"];
const stimuli=new Set<string>();
const sd=cariPaketTkaSD("BC-K6-S1-01");
assert.deepEqual(sd,cariPaketTkaSD("BC-K6-S2-01"));
assert.equal(sd.length,2);
for (const p of sd) {
 assert.equal(p.questions.filter(q=>q.tipe==="PGK"&&q.jawaban.length===3).length,3,"VI packages need cardinality variety");
 assert.equal(p.questions.filter(q=>q.tipe==="PGK"&&q.jawaban.length===2).length,7);
}
for (const code of ["BC-K6-B1-15","BC-K6-TKA-A","BC-K5-S1-01","BC-SMP9-TKA-A",null]) assert.deepEqual(cariPaketTkaSD(code),[]);
for(const k of [...keys,...sd.map(p=>p.kode)]){
 const p=cariTkaDummy(k) ?? sd.find(p=>p.kode===k);
 assert.ok(p,k);
 assert.equal(p.kode,k);assert.equal(p.durasiMenit,75);assert.equal(p.questions.length,30);
 assert.equal(new Set(p.questions.map(q=>q.id)).size,30);
 assert.deepEqual(["PG","PGK","KATEGORI"].map(t=>p.questions.filter(q=>q.tipe===t).length),[12,10,8]);
 const current=new Set<string>();
 for(const q of p.questions){
  assert.ok(q.stimulus?.trim()&&q.soal.trim()&&q.penjelasan.trim());
  assert.ok(!stimuli.has(q.stimulus),"stimulus reused across packages: "+k);
  current.add(q.stimulus);
  assert.ok(lengkap(q,q.jawaban)&&tepat(q,q.jawaban),q.id);
  assert.equal(tepat(q,[]),false);
  if(q.tipe==="KATEGORI"){
   assert.equal(q.pilihan.length,3);assert.equal(q.jawaban.length,3);
   assert.equal(tepat(q,q.jawaban.map(n=>1-n)),false);
   assert.equal(lengkap(q,[0,1,-1]),false);
  }else{
   assert.equal(q.pilihan.length,4);assert.equal(new Set(q.pilihan).size,4);
   if(q.tipe==="PG")assert.equal(q.jawaban.length,1);
   else {
    assert.ok(q.jawaban.length>=2&&q.jawaban.length<4);
    for(let mask=0;mask<16;mask++){
     const selection=Array.from({length:4},(_,i)=>i).filter(i=>(mask&(1<<i))!==0);
     assert.equal(tepat(q,selection),selection.length===q.jawaban.length&&selection.every(i=>q.jawaban.includes(i)),q.id);
    }
   }
   assert.equal(tepat(q,q.jawaban.slice().reverse()),true);
   assert.equal(tepat(q,[9]),false);
  }
 }
 for(const text of current)stimuli.add(text);
}
assert.equal(cariTkaDummy("BC-SMP9-TKA-C"),null);
assert.equal(sisaDetik(75000,0),75);assert.equal(sisaDetik(75000,75100),0);assert.equal(waktuLabel(4500),"75:00");
console.log("PASS: 6 distinct independent 30-question TKA mock packages; exact multi-answer/category checks and timer logic");
