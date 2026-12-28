// Exact teacher list/detail GET, synthetic rows only; no real DB, auth, writes.
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
function load(path,deps={}){
  const {outputText}=ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  runInNewContext(outputText,{exports,URL,console,require(key){assert.ok(Object.hasOwn(deps,key),"unexpected import "+key);return deps[key];}});
  return exports;
}
const asJson=(v)=>JSON.parse(JSON.stringify(v));
const practice=load("../lib/penugasan-praktik-state.ts");
test("teacher list and detail readback ignore legacy practice 100; zero and actual attachments stay distinct",async()=>{
  const original=[
    {userId:"legacy",status:"COMPLETED",score:100,submittedAt:new Date("2026-01-02"),praktikDinilai:false},
    {userId:"pending",status:"COMPLETED",score:100,praktikUrl:"https://example.invalid/pupil-work",submittedAt:new Date("2026-01-02"),praktikDinilai:false},
    {userId:"offline",status:"IN_PROGRESS",score:null,praktikDinilai:true,praktikNilai:0,praktikCatatan:"QA feedback"},
    {userId:"invalid-url",status:"COMPLETED",score:100,praktikUrl:"javascript:alert(0)",submittedAt:new Date("2026-01-02"),praktikDinilai:false},
    {userId:"removed",status:"COMPLETED",score:100,praktikDinilai:true,praktikNilai:97,praktikUrl:"https://example.invalid/removed"},
  ];
  const members=original.slice(0,4).map(s=>({userId:s.userId,user:{id:s.userId,fullName:s.userId,avatar:null}}));
  const group={name:"QA",teacherId:"owner",members,_count:{members:members.length}};
  let actor={id:"owner",role:"GURU",isFounder:false};
  let kind="PRAKTIK";
  let reads=0;
  const assignment=()=>({id:"task",groupId:"class",judul:"QA",jenis:kind,tenggat:new Date("2026-01-01"),unit:{title:"QA"},group,submissions:original});
  const db={penugasan:{findUnique:async()=>assignment(),findMany:async({where})=>{assert.equal(where.teacherId,actor.id);return [assignment()];}}};
  const deps={"next/server":{NextResponse:{json:(body,init={})=>({body,status:init.status??200})}},"@/lib/db":{db},"@/lib/supabase/server":{getUser:async()=>actor},
    "@/lib/teacher/students":load("../lib/teacher/students.ts",{"@/lib/db":{db}}),
    "@/lib/penugasan-praktik-state":practice,"@/lib/penugasan-content":load("../lib/penugasan-content.ts"),
    "@/lib/gamification/teacher-xp":{awardGuruXp(){throw Error("GET cannot award XP");}},
    "@/lib/penilaian/praktik-sync":{readPraktikRows:async(id,ids)=>{reads++;assert.equal(id,"task");assert.deepEqual(asJson(ids),["offline"]);return [];},statusPraktikRekap:()=>"pending"}};
  const detail=load("../app/api/guru/penugasan/[id]/route.ts",deps).GET;
  const list=load("../app/api/guru/penugasan/route.ts",deps).GET;
  const get=()=>detail(null,{params:Promise.resolve({id:"task"})});
  const before=JSON.stringify(original);
  let result=await get(); assert.equal(result.status,200);
  const by=Object.fromEntries(result.body.data.murid.map(m=>[m.userId,m]));
  assert.equal(by.legacy.status,"ASSIGNED");assert.equal(by.legacy.score,null);assert.equal(by.legacy.praktikStatus,"BELUM_KIRIM");assert.equal(by.legacy.isLate,false);assert.equal(by.legacy.submittedAt,null);
  assert.equal(by.pending.status,"IN_PROGRESS");assert.equal(by.pending.score,null);assert.equal(by.pending.praktikStatus,"MENUNGGU_NILAI");assert.equal(by.pending.isLate,true);
  assert.equal(by.offline.status,"COMPLETED");assert.equal(by.offline.score,0);assert.equal(by.offline.praktikStatus,"DINILAI");assert.equal(by.offline.praktikDinilai,true);assert.equal(by.offline.praktikUrl,null);assert.equal(by.offline.praktikCatatan,"QA feedback");
  assert.equal(by["invalid-url"].praktikUrl,null);assert.equal(by["invalid-url"].praktikStatus,"BELUM_KIRIM");assert.equal(by["invalid-url"].isLate,false);
  assert.equal(by.removed,undefined);
  let row=(await list()).body.data[0]; assert.equal(row.selesai,1);assert.equal(row.praktikMasuk,1);assert.equal(row.praktikBelumDinilai,1);
  actor={id:"other",role:"GURU",isFounder:false};assert.equal((await get()).status,403);assert.equal(reads,1);
  actor={id:"pupil",role:"MURID",isFounder:false};assert.equal((await get()).status,401);assert.equal((await list()).status,401);
  actor={id:"owner",role:"GURU",isFounder:false};
  for(const other of ["MATERI","KUIS","LATIHAN"]){
    kind=other;
    result=await get();assert.equal(result.body.data.murid[0].status,"COMPLETED");assert.equal(result.body.data.murid[0].score,100);assert.equal(result.body.data.murid[0].praktikStatus,undefined);
    row=(await list()).body.data[0];assert.equal(row.selesai,4);assert.equal(row.praktikMasuk,3);assert.equal(row.praktikBelumDinilai,2);
  }
  assert.equal(JSON.stringify(original),before,"no readback mutations");
});
test("practice gradebook cells use exact assignment id, not another submission from the same unit",()=>{
  const {practiceGradebookCell}=load("../lib/penilaian/praktik-review.ts");
  const records=[{penugasanId:"q",unitId:"same",score:100,completed:true},{penugasanId:"a",unitId:"same",score:null,praktikStatus:"BELUM_KIRIM"},{penugasanId:"b",unitId:"same",score:0,praktikStatus:"DINILAI"},{penugasanId:"c",unitId:"same",score:null,praktikStatus:"MENUNGGU_NILAI"}];
  assert.deepEqual(asJson(practiceGradebookCell(records,"a")),{value:"Belum mengumpulkan",graded:false});
  assert.deepEqual(asJson(practiceGradebookCell(records,"b")),{value:0,graded:true});
  assert.deepEqual(asJson(practiceGradebookCell(records,"c")),{value:"Menunggu penilaian",graded:false});
  assert.deepEqual(asJson(practiceGradebookCell(records,"missing")),{value:"Belum mengumpulkan",graded:false});
  const ui=readFileSync(new URL("../app/(dashboard)/guru/gradebook/page.tsx",import.meta.url),"utf8");
  assert.match(ui,/if\(p.jenis==="PRAKTIK"\) return practiceGradebookCell\(s.progress,p.id\).value/);
  assert.match(ui,/practiceGradebookCell\(student.progress,p.id\)/);
});
test("actual gradebook keeps practice assignment identity and zero independently of old unit completion",async()=>{
  const actor={id:"owner",role:"GURU",isFounder:false}, pupil={id:"pupil",fullName:"QA",avatar:null,xp:0,level:1};
  const unit={id:"same",title:"QA",grade:"VII",semester:1,order:1,xpReward:25};
  const p=(id,jenis,s)=>({id,jenis,unit,submissions:[{userId:pupil.id,...s}]});
  const penugasans=[p("old","PRAKTIK",{status:"COMPLETED",score:100}),p("pending","PRAKTIK",{status:"COMPLETED",score:100,praktikUrl:"https://example.invalid/work"}),p("offline","PRAKTIK",{status:"IN_PROGRESS",praktikDinilai:true,praktikNilai:0}),p("quiz","KUIS",{status:"COMPLETED",score:90})];
  const db={group:{findFirst:async({where})=>{assert.equal(where.teacherId,actor.id);assert.equal(where.id,"class");return {members:[{userId:pupil.id,user:pupil}]};}},nilaiKategori:{findMany:async()=>[{id:"cat",nama:"Praktik",bobot:100}]},nilai:{findMany:async()=>[{userId:pupil.id,kategoriId:"cat",skor:0,sumberType:"PENUGASAN"}]},penugasan:{findMany:async()=>penugasans},userUnitProgress:{findMany:async()=>[{userId:pupil.id,unitId:unit.id,completed:true,score:99}]},quizAssignment:{findMany:async()=>[]}};
  const deps={"next/server":{NextResponse:{json:(body,init={})=>({body,status:init.status??200})}},"@/lib/db":{db},"@/lib/supabase/server":{getUser:async()=>actor},"@/lib/teacher/students":load("../lib/teacher/students.ts",{"@/lib/db":{db}}),"@/lib/penugasan-praktik-state":practice,"@/lib/teacher/gradebook-quiz-scores":load("../lib/teacher/gradebook-quiz-scores.ts")};
  const {GET}=load("../app/api/guru/gradebook/route.ts",deps);
  const res=await GET({url:"http://localhost/qa?groupId=class"});assert.equal(res.status,200);
  const data=res.body.data,progress=Object.fromEntries(data.students[0].progress.map(x=>[x.penugasanId,x]));
  assert.equal(progress.old.completed,false);assert.equal(progress.old.score,null);
  assert.equal(progress.pending.praktikStatus,"MENUNGGU_NILAI");assert.equal(progress.pending.score,null);
  assert.equal(progress.offline.completed,true);assert.equal(progress.offline.score,0);
  assert.equal(progress.quiz.completed,true);assert.equal(progress.quiz.score,99,"preserve historical quiz semantics");
  db.userUnitProgress.findMany=async()=>[{userId:pupil.id,unitId:unit.id,completed:true,score:0}];
  const zero=await GET({url:"http://localhost/qa?groupId=class"});
  assert.equal(zero.body.data.students[0].progress.find(p=>p.penugasanId==="quiz").score,0);
  assert.equal(data.students[0].scores[0].skor,0);assert.equal(data.students[0].overall,0);
  assert.deepEqual(asJson(data.penugasans.map(a=>[a.id,a.jenis])),[["old","PRAKTIK"],["pending","PRAKTIK"],["offline","PRAKTIK"],["quiz","KUIS"]]);
});

test("gradebook display and CSV preserve zero and distinguish assignments on one unit",()=>{
  const {assignmentProgress,assignmentValue,gradebookCsv}=load("../lib/penilaian/gradebook-csv.ts");
  const records=[{penugasanId:"praktik",unitId:"same",completed:true,score:98},{penugasanId:"quiz",unitId:"same",completed:true,score:0}];
  const zero=assignmentValue(assignmentProgress(records,"quiz"));
  assert.equal(zero,0);
  assert.equal(assignmentValue(assignmentProgress(records,"other")),"—");
  assert.equal(assignmentValue({completed:true,score:null}),"✓");
  assert.equal(gradebookCsv(["Nama",'Bab "A", B'],[['A, B',zero],[" =1+1",null]]),'\uFEFF"Nama","Bab ""A"", B"\r\n"A, B",0\r\n"\' =1+1",""');
});
