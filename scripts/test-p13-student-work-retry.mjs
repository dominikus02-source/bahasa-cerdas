// Actual pupil practice-work route; synthetic in-memory DB, no uploads,
// storage, provider, real identity or production connectivity.
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
const source=readFileSync(new URL("../app/api/murid/penugasan/[id]/praktik/route.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const base={status:"IN_PROGRESS",score:null,praktikUrl:"https://example.invalid/work",praktikFileName:null,praktikFileType:null,praktikFileSize:null,praktikDinilai:false,praktikNilai:null,praktikCatatan:null,submittedAt:"original",startedAt:"original"};
const graded={...base,praktikDinilai:true,praktikNilai:0,praktikCatatan:"QA feedback"};
function fixture({initial=null,jenis="PRAKTIK",member=true,actor={id:"pupil"}}={}){
 let row=initial?{...initial}:null,beforeWrite,afterWrite;
 let reads=0;const writes=[],sideEffects=[];
 const db={penugasan:{findUnique:async()=>({jenis,group:{members:member?[{id:"member"}]:[]}})},
  penugasanSubmission:{
    findUnique:async()=>{reads++;return row?{...row}:null;},
    updateMany:async({where,data})=>{
      writes.push("conditional_update");
      if(beforeWrite){row=beforeWrite();beforeWrite=null;}
      if(!row || where.praktikDinilai!==row.praktikDinilai || ["praktikUrl","praktikFileName","praktikFileType","praktikFileSize"].some(k=>where[k]!==row[k]))return {count:0};
      row={...row,...data};if(afterWrite){row=afterWrite(row);afterWrite=null;}return {count:1};
    },
    createMany:async({data,skipDuplicates})=>{
      writes.push("conditional_create");assert.equal(skipDuplicates,true);
      if(beforeWrite){row=beforeWrite();beforeWrite=null;}
      if(row)return {count:0};
      row={...data[0],praktikDinilai:false,praktikNilai:null,praktikCatatan:null,score:null};if(afterWrite){row=afterWrite(row);afterWrite=null;}return {count:1};
    },
  },
  nilai:{create(){sideEffects.push("projection");throw Error("forbidden");}},
  notifikasi:{create(){sideEffects.push("notice");throw Error("forbidden");}},
 };
 const exports={};
 runInNewContext(outputText,{exports,URL,console:{error(...x){throw Error(x.join(" "));},warn(...x){sideEffects.push("storage cleanup "+x.join(" "));}},
  require(name){if(name==="next/server")return {NextResponse:{json:(body,init={})=>({body,status:init.status??200})}};if(name==="@/lib/db")return {db};if(name==="@/lib/supabase/server")return {getUser:async()=>actor};sideEffects.push(name);throw Error("unexpected import "+name);}});
 return {post:(body)=>exports.POST({json:async()=>body},{params:Promise.resolve({id:"task"})}),state:()=>JSON.stringify(row),row:()=>row,writes,sideEffects,reads:()=>reads,beforeWrite:fn=>{beforeWrite=fn;},afterWrite:fn=>{afterWrite=fn;}};
}
test("identical student link after lost response and teacher grade0 preserves exact row and readback",async()=>{
 const f=fixture({initial:graded});
 const before=f.state();
 const r=await f.post({url:"  https://example.invalid/work  "});
 assert.equal(r.status,200);assert.equal(r.body.unchanged,true);
 assert.equal(r.body.data.praktikNilai,0);assert.equal(r.body.data.praktikCatatan,"QA feedback");
 assert.equal(f.state(),before);assert.deepEqual(f.writes,[]);assert.deepEqual(f.sideEffects,[]);
});
test("graded attachment cannot be replaced or erased even by a same URL with different metadata",async()=>{
 const url="https://example.invalid/storage/v1/object/public/praktik/file";
 const initial={...graded,praktikUrl:url,praktikFileName:"QA.pdf",praktikFileType:"application/pdf",praktikFileSize:100};
 const f=fixture({initial});
 const before=f.state();
 const same=await f.post({url,fileName:"QA.pdf",fileType:"application/pdf",fileSize:100});
 assert.equal(same.status,200);assert.equal(same.body.unchanged,true);
 for(const body of [{url:"https://example.invalid/replaced"},{url,fileName:"different.pdf",fileType:"application/pdf",fileSize:100},{url}]){
   const r=await f.post(body);assert.equal(r.status,409);assert.equal(r.body.code,"PRAKTIK_ALREADY_GRADED");assert.match(r.body.error,/Hubungi guru/);
   assert.equal(r.body.data.praktikNilai,0);
 }
 assert.equal(f.state(),before);assert.deepEqual(f.writes,[]);assert.deepEqual(f.sideEffects,[]);
});
test("first work creation, exact ungraded retry, and changed ungraded link preserve old question score",async()=>{
 const first=fixture();
 assert.equal((await first.post({url:base.praktikUrl})).status,200);
 assert.equal(first.row().praktikUrl,base.praktikUrl);
 assert.deepEqual(first.writes,["conditional_create"]);
 const before=first.state();assert.equal((await first.post({url:base.praktikUrl})).body.unchanged,true);
 assert.equal(first.state(),before);assert.deepEqual(first.writes,["conditional_create"]);
 const f=fixture({jenis:"MATERI",initial:{...base,status:"COMPLETED",score:87}});
 const r=await f.post({url:"https://example.invalid/changed"});assert.equal(r.status,200);assert.equal(r.body.unchanged,false);
 assert.equal(f.row().score,87);assert.equal(f.row().status,"COMPLETED");assert.equal(f.row().praktikUrl,"https://example.invalid/changed");
 assert.deepEqual(f.writes,["conditional_update"]);assert.deepEqual(f.sideEffects,[]);
});
test("racing teacher grade0 wins after pupil read but before conditional update or create",async()=>{
 for(const initial of [base,null]){
   const f=fixture({initial});
   f.beforeWrite(()=>({...graded}));
   const r=await f.post({url:"https://example.invalid/new"});
   assert.equal(r.status,409);assert.equal(r.body.data.praktikNilai,0);assert.equal(f.row().praktikCatatan,"QA feedback");
   assert.equal(f.row().praktikUrl,base.praktikUrl);assert.deepEqual(f.sideEffects,[]);
 }
 const duplicate=fixture();
 duplicate.beforeWrite(()=>({...graded}));
 const r=await duplicate.post({url:base.praktikUrl});
 assert.equal(r.status,200);assert.equal(r.body.unchanged,true);assert.equal(r.body.data.praktikNilai,0);
});
test("nonmember and unsigned pupil cannot read or mutate canonical grade; invalid URL rejected",async()=>{
 for(const opt of [{member:false},{actor:null}]){
   const f=fixture({...opt,initial:graded});
   assert.equal((await f.post({url:base.praktikUrl})).status,opt.member===false?404:401);
   assert.equal(f.reads(),0);assert.deepEqual(f.writes,[]);
 }
 const f=fixture({initial:graded});
 assert.equal((await f.post({url:"javascript:alert(0)"})).status,400);
 assert.equal(f.reads(),0);
});

test("post-write readback never claims another tab's later work as this request's save",async()=>{
 for(const initial of [base,null]){
   const f=fixture({initial});
   f.afterWrite(row=>({...row,praktikUrl:"https://example.invalid/other-tab"}));
   const conflict=await f.post({url:"https://example.invalid/my-new"});
   assert.equal(conflict.status,409);assert.equal(conflict.body.success,false);assert.equal(conflict.body.code,"PRAKTIK_CHANGED");
   assert.equal(conflict.body.data.praktikUrl,"https://example.invalid/other-tab");
   assert.equal(f.row().praktikUrl,"https://example.invalid/other-tab");
   assert.equal(f.writes.length,1);assert.deepEqual(f.sideEffects,[]);
   // A teacher graded the same work immediately after saving; retain its canonical grade.
   const g=fixture({initial});
   g.afterWrite(row=>({...row,praktikDinilai:true,praktikNilai:0,praktikCatatan:"QA new teacher note"}));
   const saved=await g.post({url:"https://example.invalid/my-new"});
   assert.equal(saved.status,200);assert.equal(saved.body.success,true);assert.equal(saved.body.data.praktikUrl,"https://example.invalid/my-new");
   assert.equal(saved.body.data.praktikNilai,0);assert.equal(saved.body.data.praktikCatatan,"QA new teacher note");
   assert.equal(g.writes.length,1);assert.deepEqual(g.sideEffects,[]);
 }
});
