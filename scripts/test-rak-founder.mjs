import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { bolehBacaRakFounder, nomorHalamanFounder, parseDaftarPptFounder } from "../lib/buku/founder-policy.ts";
import { DAFTAR_EDISI_BUKU, identitasEdisiBuku } from "../lib/buku/book-editions.ts";
test("default-off and only existing founder sessions",()=>{
  for(const flag of [undefined,"0","true","staging-only"]) assert.equal(bolehBacaRakFounder({isFounder:true},flag),false);
  for(const user of [null,{role:"ADMIN"},{role:"GURU"},{role:"MURID"},{isFounder:false},{isFounder:"true"},{role:"FOUNDER"}]) {
    assert.equal(bolehBacaRakFounder(user,"1"),false);
  }
  assert.equal(bolehBacaRakFounder({isFounder:true},"1"),true);
});
test("strict page bounds",()=>{
  for(const value of [undefined,0,"0","01","1.5","-1","601","1/2","1\n","../../etc",[],{}]) assert.equal(nomorHalamanFounder(value),null);
  for(const n of [1,2,100,600]) assert.equal(nomorHalamanFounder(String(n)),n);
});
test("canonical 24 editions and a validated private PPT index",()=>{
  assert.equal(DAFTAR_EDISI_BUKU.length,24);
  assert.equal(new Set(DAFTAR_EDISI_BUKU.map(x=>x.kodeBuku)).size,24);
  for(const book of DAFTAR_EDISI_BUKU) assert.equal(identitasEdisiBuku(book.kodeBuku).kodeBuku,book.kodeBuku);
  const entry={nomor:"01",judul:"Judul uji"};
  assert.deepEqual(parseDaftarPptFounder([entry]),[entry]);
  for (const input of [[entry,entry],[{...entry,nomor:"../01"}],[{...entry,nomor:"0"}],[{...entry,judul:"  "}],null]) {
    assert.deepEqual(parseDaftarPptFounder(input),[]);
  }
});
test("API per asset enforces the founder guard before reading files", async()=>{
  const ts=(await import("typescript")).default;
  const file=readFileSync(new URL("../app/api/rak-founder/[kode]/[jenis]/[nomor]/route.ts",import.meta.url),"utf8");
  const js=ts.transpileModule(file,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  let user=null;
  let reads=0;
  const slideBytes=Buffer.from([255,216,1,255,217]);
  const fake={
    aksesRakFounder:async()=>bolehBacaRakFounder(user,"1"),
    headerRakPrivat:{"Cache-Control":"private, no-store"},
    gambarRakFounder:async(kode,n)=>{++reads;return kode==="TERANG-KATA-4-UMUM"&&n===1 ? Buffer.from([255,216,0,255,217]) : null;},
    jumlahSlideFounder:async(kode,nomor)=>{
      ++reads;
      return kode==="TERANG-KATA-4-UMUM" && nomor==="01" ? 2 : null;
    },
    gambarSlideFounder:async(kode,nomor,page)=>{
      ++reads;
      return kode==="TERANG-KATA-4-UMUM" && nomor==="01" && page<=2 ? slideBytes : null;
    },
  };
  const m={exports:{}};
  new Function("require","exports", js)(name=>name.endsWith("/founder-runtime")?fake:name.endsWith("/founder-catalog")?{pptFounderHref:(kode,num)=>`/guru/materi-ajar/rak-founder/${kode}/ppt/${num}`}:{nomorHalamanFounder},m.exports);
  function get(kode,jenis,nomor){return m.exports.GET(new Request("http://localhost"),{params:Promise.resolve({kode,jenis,nomor})});}
  for(const visitor of [null,{role:"MURID"},{role:"GURU"},{role:"ADMIN"}]) {
    user=visitor;
    for(const [kind,number] of [["buku","1"],["ppt","01"],["ppt","01.1"]]) {
      const response=await get("TERANG-KATA-4-UMUM",kind,number);
      assert.equal(response.status,404);
      assert.equal(response.headers.get("cache-control"),"private, no-store");
    }
  }
  assert.equal(reads,0);
  user={isFounder:true,role:"GURU"};
  const p=await get("TERANG-KATA-4-UMUM","buku","1");
  assert.equal(p.status,200);
  assert.equal(p.headers.get("content-type"),"image/jpeg");
  assert.equal(p.headers.get("cache-control"),"private, no-store");
  assert.equal((await get("TERANG-KATA-4-KK","buku","1")).status,404);
  const ppt=await get("TERANG-KATA-4-UMUM","ppt","01.1");
  assert.equal(ppt.status,200);
  assert.equal(ppt.headers.get("content-type"),"image/jpeg");
  assert.equal(ppt.headers.get("cache-control"),"private, no-store");
  assert.deepEqual(Buffer.from(await ppt.arrayBuffer()),slideBytes);
  const legacy=await get("TERANG-KATA-4-UMUM","ppt","01");
  assert.equal(legacy.status,307);
  assert.equal(legacy.headers.get("location"),"/guru/materi-ajar/rak-founder/TERANG-KATA-4-UMUM/ppt/01");
  assert.equal((await legacy.arrayBuffer()).byteLength,0);
  for(const invalid of ["02.1","01.3","01.0","01.01","01.1.1","../01.1","01.601"]) {
    assert.equal((await get("TERANG-KATA-4-UMUM","ppt",invalid)).status,404,invalid);
  }
  assert.equal((await get("TERANG-KATA-4-KK","ppt","01.1")).status,404);
  assert.equal((await get("TERANG-KATA-4-UMUM","buku","601")).status,404);
});
