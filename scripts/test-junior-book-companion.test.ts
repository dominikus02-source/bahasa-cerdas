import test from "node:test"
import assert from "node:assert/strict"
import { listJuniorBookMetadata,juniorBookEntry,juniorBookMetadata } from "../lib/arena-junior/book-companion"
import { PILOT_GRADES } from "../lib/arena-junior/pilot"
test("exact existing SD 629 code inventory, no duplicate or PAUD fabricated",()=>{
 const groups=PILOT_GRADES.map(g=>listJuniorBookMetadata(g))
 assert.deepEqual(groups.map(x=>x.length),[0,84,120,122,94,102,107])
 const all=groups.flat()
 assert.equal(all.length,629)
 assert.equal(new Set(all.map(r=>r.kode)).size,629)
 assert.equal(all.filter(r=>r.state==="primer").length,10)
 assert.equal(all.filter(r=>r.state==="pendamping").length,619)
 assert.equal(all.filter(r=>r.audioReference).length,59)
 assert.equal(all.filter(r=>r.videoReference).length,47)
 assert.equal(all.filter(r=>r.kategori==="tka").length,8)
 assert.equal(all.filter(r=>r.tkaPackageCount>0).length,2)
 for(const r of all){
   assert.equal(r.kelas,Number(r.kode[4]))
   assert(!Object.hasOwn(r,"jawaban")&&!Object.hasOwn(r,"content")&&!Object.hasOwn(r,"media"))
   assert.equal(juniorBookEntry(r.kode)?.kode,r.kode)
 }
})
test("book lookups cannot cross grade or path boundaries",()=>{
 for(const bad of ["BC-K7-B1-01","BC-K0-B0-01","../BC-K1-B0-01","BC-K1-B0-01/","BC-K1-B8-999","bc-k1-b0-01"])assert.equal(juniorBookEntry(bad),null)
 const rows=listJuniorBookMetadata("K1","panduan","BC-K1-B0")
 assert(rows.length>0&&rows.every(r=>r.kelas===1&&r.kategori==="panduan"&&r.kode.startsWith("BC-K1-B0")))
 const entry=juniorBookEntry("BC-K6-S2-01");assert(entry)
 assert.equal(juniorBookMetadata(entry).tkaPackageCount,2)
})
