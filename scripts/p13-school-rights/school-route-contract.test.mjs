import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { schoolReadShadow } from "./school-read-shadow.mjs";

// Execute actual source from the candidate working tree; only imports mocked.
 // Synthetic JPEG only; never private source, real session, database or flags.
 function load(path,deps,outputs) {
   const source=readFileSync(new URL("../../"+path,import.meta.url),"utf8");
   const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
   const exports={};
   runInNewContext(outputText,{exports,Response,URL,Uint8Array,Request,process:deps.process,
     require(name){
       if(name==="server-only")return {};
       const keys={
         "@/lib/buku/guru-rak-access":["aksesEdisiBukuGuru"],"@/lib/buku/guru-rak-files":["gambarHalamanBuku"],
         "@/lib/buku/guru-rak":["nomorHalamanBuku"],"./guru-rak-access":["aksesEdisiBukuGuru"],
         "./founder-runtime":["jumlahSlideFounder","gambarSlideFounder"],"./pilot-ppt":["cariPptPilot"],
         "@/lib/buku/founder-runtime":["headerRakPrivat"],"@/lib/buku/pilot-ppt-files":["pptPilotBerizin","jumlahSlidePptPilot","gambarPptPilot"],
         "@/lib/buku/serial-access":["serialJson"],};
       assert.ok(keys[name],"Unexpected import "+name);
       return Object.fromEntries(keys[name].map(k=>{assert.ok(Object.hasOwn(deps,k),k);return [k,deps[k]];}));
     }
   });
   return Object.fromEntries(outputs.map(k=>[k,exports[k]]));
 }
const start=Date.parse("2027-07-01T00:00:00+07:00"),end=Date.parse("2028-07-01T00:00:00+07:00");
const sku="TERANG-KATA-4-UMUM",kk="TERANG-KATA-4-KK";
const actor={id:"fixture-t1",role:"GURU",verifiedSession:true,isFounder:false};
const context={reviewed:true,teacherId:actor.id,schoolId:"fixture-school1",packageId:"fixture-pkg1",assignmentEvidenceRef:"fixture-assignment1"};
const packageRecord={id:context.packageId,schoolId:context.schoolId,evidenceRef:"fixture-package-evidence",
  approvedBy:"fixture-founder",approvedAt:start-100,status:"APPROVED",skus:[sku]};
const grant={id:"fixture-grant1",teacherId:actor.id,schoolId:context.schoolId,packageId:context.packageId,
  sku,reviewRef:"fixture-review1",assignmentEvidenceRef:context.assignmentEvidenceRef,packageEvidenceRef:packageRecord.evidenceRef,
  approvedBy:"fixture-founder",approvedAt:start-100,termStart:start,termEnd:end,status:"ACTIVE"};
const initialFacts={actor,context,packageRecord,grants:[grant],now:start,legacySerialSkus:[]};
const jpeg=Uint8Array.of(255,216,255,217);
const pageNumber=raw=>typeof raw==="string" && /^[1-9]\d{0,2}$/.test(raw) && +raw<=600 ? +raw : null;
const headerRakPrivat={"Cache-Control":"private, no-store, max-age=0"};
const serialJson=(data,status)=>Response.json(data,{status,headers:headerRakPrivat});

test("actual book JPEG and PPT handlers with hypothetical shadow guard deny before reads",async()=>{
  let facts=initialFacts,mode="staging-only",bookReads=0,slideReads=0,metadataReads=0,checks=0;
  const aksesEdisiBukuGuru=async requestedSku=>{
    checks++;
    return schoolReadShadow({stage:mode,requestedSku,trustedFacts:facts}).schoolWouldAllow ? {kodeBuku:requestedSku} : null;
  };
  const book=load("app/api/guru/buku-hibrida/[kode]/[halaman]/route.ts",{
    aksesEdisiBukuGuru,nomorHalamanBuku:pageNumber,
    gambarHalamanBuku:async(kode,n)=>{bookReads++;assert.equal(kode,sku);return n===1?jpeg:null;},
  },["GET"]);
  const decks={"kelas-4-umum-bab-01":{kodeBuku:sku,nomor:"01"},
    "kelas-4-kk-bab-01":{kodeBuku:kk,nomor:"01"}};
  const fileHelpers=load("lib/buku/pilot-ppt-files.ts",{
    process:{env:{get BC_BUKU_SERIAL_PILOT(){return mode;}}},
    aksesEdisiBukuGuru,
    cariPptPilot:id=>Object.hasOwn(decks,id)?decks[id]:null,
    jumlahSlideFounder:async()=>{metadataReads++;return 1;},
    gambarSlideFounder:async(kode,nomor,n)=>{slideReads++;assert.equal(kode,sku);assert.equal(nomor,"01");return n===1?jpeg:null;},
  },["pptPilotBerizin","jumlahSlidePptPilot","gambarPptPilot"]);
  const ppt=load("app/api/buku-saya/ppt/[id]/route.ts",{
    ...fileHelpers,headerRakPrivat,nomorHalamanBuku:pageNumber,serialJson,
  },["GET"]);
  const getBook=(kode=sku,halaman="1")=>book.GET(new Request("http://127.0.0.1/book"),{params:Promise.resolve({kode,halaman})});
  const getPpt=(id="kelas-4-umum-bab-01",query="?slide=1")=>ppt.GET(new Request("http://127.0.0.1/ppt"+query),{params:Promise.resolve({id})});
  const noBytes=async()=>{
    const a=await getBook(),b=await getPpt();
    assert.equal(a.status,404);assert.equal(b.status,404);
    assert.match(a.headers.get("cache-control"),/private, no-store/);
    assert.match(b.headers.get("cache-control"),/private, no-store/);
  };
  for(const invalid of [{...initialFacts,grants:[]},{...initialFacts,actor:{...actor,role:"MURID"}},
    {...initialFacts,actor:{...actor,id:"fixture-t2"}},{...initialFacts,context:{...context,schoolId:"fixture-school2"}},
    {...initialFacts,grants:[{...grant,status:"REVOKED"}]},{...initialFacts,now:end}]){
    facts=invalid;await noBytes();
  }
  facts=initialFacts;
  assert.equal((await getBook(kk)).status,404);
  assert.equal((await getPpt("kelas-4-kk-bab-01")).status,404);
  assert.equal((await getPpt("unlisted")).status,404);
  assert.equal((await getBook(sku,"0")).status,404);
  assert.equal((await getPpt(undefined,"?slide=1&slide=2")).status,404);
  mode="off";await noBytes();
  assert.equal(bookReads,0);assert.equal(slideReads,0);assert.equal(metadataReads,0);
  mode="staging-only";
  const acceptedBook=await getBook(),acceptedPpt=await getPpt();
  for(const response of [acceptedBook,acceptedPpt]){
    assert.equal(response.status,200);assert.equal(response.headers.get("content-type"),"image/jpeg");
    assert.match(response.headers.get("cache-control"),/private, no-store/);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),jpeg);
  }
  assert.equal(bookReads,1);assert.equal(slideReads,1);assert.ok(checks>0);
  // PPT's redirect path also checks permission first.
  assert.equal((await getPpt(undefined,"")).status,307);
  facts={...initialFacts,grants:[{...grant,status:"REVOKED"}],legacySerialSkus:[sku]};
  await noBytes(); assert.equal((await getPpt(undefined,"")).status,404);
  assert.equal(bookReads,1);assert.equal(slideReads,1);
  // This stub intentionally models only proposed institutional access;
  // existing serial access remains unchanged outside this test harness.
});
