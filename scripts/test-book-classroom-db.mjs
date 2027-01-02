/** Disposable actual PostgreSQL route regression; synthetic identity/auth only. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { runInNewContext } from "node:vm";
const URL_EXPECTED="postgresql://postgres:local_fixture@127.0.0.1:55437/postgres?schema=public";
assert.equal(process.env.BC_BOOK_CLASSROOM_TEST,"1");
assert.equal(process.env.DATABASE_URL,URL_EXPECTED);
assert.equal(process.env.DIRECT_URL,URL_EXPECTED);
assert.equal(process.env.BC_REQUIRE_STUDENT_VERIFICATION,"1");
assert.ok(!process.env.DATABASE_URL_POOLED);
const require=createRequire(import.meta.url);
const {PrismaClient}=require("@prisma/client"),ts=require("typescript");
let NextResponse;
try{({NextResponse}=require("next/server"));}catch(e){if(process.env.BC_QA_LOCAL_RESPONSE_SHIM!=="1")throw e;NextResponse={json:(v,o)=>new Response(JSON.stringify(v),{status:o?.status??200})}}
const db=new PrismaClient({datasourceUrl:URL_EXPECTED});
const db2=new PrismaClient({datasourceUrl:URL_EXPECTED});
const root=()=>new URL("../",import.meta.url);
function load(path,deps={}) {
  const source=readFileSync(new URL(path,root()),"utf8");
  const exports={};
  const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,resolveJsonModule:true}}).outputText;
  runInNewContext(out,{exports,console,URL,Date,Math,JSON,Map,Set,Array,Number,Buffer,process,
    require(name){if(Object.hasOwn(deps,name))return deps[name];if(name.startsWith("./")&&name.endsWith(".json"))return JSON.parse(readFileSync(new URL(name,new URL(path,root())),"utf8"));assert.fail("unexpected import "+ name);}});
  return exports;
}
const audio=load("lib/buku/audio.ts"),sd=load("lib/buku/indeks-sd.ts"),mid=load("lib/buku/indeks-menengah.ts");
const act=load("lib/buku/aktivitas-menengah.ts");
const book=load("lib/buku/tugas-kelas.ts",{"./audio":audio,"./indeks-sd":sd,"./indeks-menengah":mid,"./aktivitas-menengah":act});
const kelas=load("lib/kelas/nomor.ts");
const prov=load("lib/auth/student-provisioning.ts");
const answerKey=load("lib/soal/answer-key.ts",{}), jenis=load("lib/soal/jenis.ts",{"@/lib/soal/answer-key":answerKey});
const taxonomy=load("lib/question-metadata/taxonomy.ts",{}),diagnosticConfig=load("lib/diagnostic-ai/config.ts",{});
const validator=load("lib/diagnostic-ai/validator.ts",{"@/lib/question-metadata/taxonomy":taxonomy,"./config":diagnosticConfig});
const bankGate=load("lib/diagnostic-ai/bank-gate.ts",{"./validator":validator});
const delivery=load("lib/question-bank/delivery-gate.ts",{"@/lib/diagnostic-ai/bank-gate":bankGate});
const juniorDomain=load("lib/arena-junior/domain.ts",{});
const security=load("lib/security.ts",{"next/server":{NextResponse},"@/lib/redis":{default:null},"@/lib/arena-junior/domain":juniorDomain});

const prefix="qr-class-room-"+randomUUID(),id=v=>prefix+"-"+v;
const users=["guru","other-guru","pupil","foreign","pending"].map(v=>({id:id(v),role:v.includes("guru")?"GURU":"MURID",supabaseId:randomUUID(),email:id(v)+"@example.test",fullName:"Synthetic",onboarded:true,emailConfirmed:true}));
const [teacher,teacher2,pupil,foreign,pending]=users;
const code="BC-SMA10-LHO-LATIH",code2="BC-SMA10-ANEKDOT-LATIH";
assert.equal(book.infoTugasBuku(code)?.kelas,10);assert.ok(book.infoTugasBuku(code)?.jumlahSoalPendamping>0);
assert.equal(book.infoTugasBuku("BC-SMA12-TKA-A"),null);assert.equal(book.infoTugasBuku("BC-SMA10-LHO-VIDEO"),null);
let n=0;const pass=v=>{n++;console.log("PASS "+v)};
function client(actor,client=db){
  const d={"@/lib/db":{db:client},"next/server":{NextResponse,after:()=>{}},
    "@/lib/supabase/server":{getUser:async()=>actor,sessionAuthId:async()=>actor.supabaseId},
    "@/lib/teacher/students":load("lib/teacher/students.ts",{"@/lib/db":{db:client}}),
    "@/lib/buku/tugas-kelas":book,"@/lib/kelas/nomor":kelas,
    "@/lib/push":{kirimKeBanyakUser:async()=>{}},
  };
  d["@/lib/security"]=security;d["@/lib/soal/jenis"]=jenis;d["@/lib/question-bank/delivery-gate"]=delivery;d["@/lib/learning-loop/evidence"]=load("lib/learning-loop/evidence.ts",d);d["@/lib/gamification/achievement-engine"]={trackAchievement:async()=>{}};
  d["@/lib/quiz/assignment-policy"]=load("lib/quiz/assignment-policy.ts",d);
  d["@/lib/quiz/deadline"]=load("lib/quiz/deadline.ts");
  d["@/lib/auth/student-consent-access"]=load("lib/auth/student-consent-access.ts",{"@/lib/db":{db:client},"@/lib/auth/student-provisioning":prov});
  return {take:load("app/api/murid/quiz/[id]/route.ts",d),draft:load("app/api/guru/buku/kuis/route.ts",d),
    assign:load("app/api/guru/quiz/[id]/assign/route.ts",d),
    read:load("lib/buku/tugas-kelas-server.ts",{...d,"./tugas-kelas":book})};
}
const req=v=>new Request("http://fixture.local",{method:"POST",body:JSON.stringify(v)});
const draft=async(c,v)=>{const response=await c.draft.POST(req({kode:v}));return {status:response.status,data:await response.json()}};
const assign=async(c,q,groups,v)=>{const response=await c.assign.POST(req({groupIds:groups,bookCode:v}),{params:Promise.resolve({id:q})});return {status:response.status,data:await response.json()}};
const lookup=(c,a,v=code)=>c.read.cariTugasKelasBuku(a,v);
const c=client(teacher),c2=client(teacher,db2),other=client(teacher2),student=client(pupil),wait=client(pending),stranger=client(foreign);
try{
  // Current schema migration is tested against a legacy row BEFORE adding bookCode.
  // This fixture is isolated and starts from Prisma-generated schema with
  // bookCode removed, then applies the exact committed SQL.
  await db.user.createMany({data:users});
  await db.group.createMany({data:[
    {id:id("a"),teacherId:teacher.id,name:"QA A",grade:"X",accessCode:id("a-code")},
    {id:id("b"),teacherId:teacher.id,name:"QA B",grade:"10",accessCode:id("b-code")},
    {id:id("wrong"),teacherId:teacher.id,name:"QA wrong",grade:"9",accessCode:id("wrong-code")},
    {id:id("closed"),teacherId:teacher.id,name:"QA inactive",grade:"10",isActive:false,accessCode:id("closed-code")},
    {id:id("other"),teacherId:teacher2.id,name:"QA other",grade:"10",accessCode:id("other-code")},
  ]});
  await db.groupMember.createMany({data:[{groupId:id("a"),userId:pupil.id},{groupId:id("a"),userId:pending.id},{groupId:id("b"),userId:pupil.id},{groupId:id("other"),userId:foreign.id}]});
  await db.studentGuardianConsent.createMany({data:[pupil,foreign,pending].map(u=>({studentAuthId:u.supabaseId,guardianAuthId:randomUUID(),studentLabel:"Synthetic QA",reviewReference:id(u.role+u.id),reviewedBy:teacher.id,verifiedUntil:new Date(Date.now()+3600000),status:u.id===pending.id?"PENDING":"GRANTED",decidedAt:new Date(),noticeVersion:"fixture"}))});
  await db.quiz.create({data:{id:id("legacy"),creatorId:teacher.id,title:"Legacy QA",kelas:"10",status:"PUBLISHED"}});
  await db.$executeRaw`INSERT INTO "QuizAssignment"("id","quizId","groupId","notes","isPublished") VALUES (${id("legacy-assign")},${id("legacy")},${id("a")},'untouched',true)`;
  const migration=readFileSync(new URL("../prisma/migrations/20261226210000_quiz_assignment_book_code/migration.sql",import.meta.url),"utf8");
  for(const sql of migration.replace(/^--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean))await db.$executeRawUnsafe(sql);
  const old=await db.quizAssignment.findUniqueOrThrow({where:{id:id("legacy-assign")}});
  assert.equal(old.notes,"untouched");assert.equal(old.bookCode,null);assert.equal(old.isPublished,true);pass("additive migration preserves legacy assignment and NULL code");
  assert.equal((await draft(student,code)).status,403);assert.equal((await draft(c,"BC-SMA10-LHO-VIDEO")).status,404);
  const made=await draft(c,code.toLowerCase());assert.equal(made.status,201);
  const quiz=await db.quiz.findUniqueOrThrow({where:{id:made.data.quiz.id},include:{questions:true,assignments:true}});
  assert.equal(quiz.status,"DRAFT");assert.equal(quiz.assignments.length,0);assert.equal(quiz.questions.length,book.infoTugasBuku(code).jumlahSoalPendamping);
  pass("actual original draft saved, no automatic assignment/publication, wrong roles and video denied");
  assert.equal((await assign(c,quiz.id,[id("a")],code)).status,409);pass("draft cannot be linked/published by assignment");
  await db.quiz.update({where:{id:quiz.id},data:{status:"PUBLISHED"}});
  for(const groups of [[id("wrong")],[id("closed")],[id("a"),id("other")]]) assert.ok((await assign(c,quiz.id,groups,code)).status>=400);
  assert.equal((await assign(other,quiz.id,[id("other")],code)).status,404);
  assert.equal((await assign(c,quiz.id,[id("b")],code2)).status,409);
  assert.equal(await db.quizAssignment.count({where:{quizId:quiz.id}}),0);
  pass("wrong grade, inactive, foreign and mixed ownership denied atomically");
  const [first,second]=await Promise.all([assign(c,quiz.id,[id("a")],code),assign(c2,quiz.id,[id("a")],code)]);
  assert.ok([first,second].every(v=>v.status===200),JSON.stringify([first,second]));
  assert.equal(await db.quizAssignment.count({where:{quizId:quiz.id,groupId:id("a")}}),1);
  assert.equal(await db.notifikasi.count({where:{userId:teacher.id,type:"LATIHAN_KIRIM"}}),1);
  assert.equal((await assign(c,quiz.id,[id("a")],code2)).status,409);
  assert.equal((await assign(c,id("legacy"),[id("a")],code)).status,409);
  pass("concurrent explicit link unique, code immutable, legacy untouched");
  assert.equal((await lookup(student,pupil)).length,1);
  assert.equal((await lookup(student,pupil,code2)).length,0);
  assert.equal((await lookup(stranger,foreign)).length,0);
  assert.equal((await lookup(wait,pending)).length,0);
  const a=(await lookup(student,pupil))[0];assert.equal(a.href,`/arena/tugas/${a.id}/take`);
  assert.ok(!JSON.stringify(a).includes("customAnswer"));pass("own consented pupil gets exact scoped link only, no keys");
  assert.equal((await assign(c,quiz.id,[id("b")],code)).status,200);
  assert.equal((await lookup(student,pupil)).length,2);
  await db.quiz.update({where:{id:quiz.id},data:{status:"DRAFT"}});assert.equal((await lookup(student,pupil)).length,0);
  assert.equal((await student.take.GET(new Request("http://fixture.local"),{params:Promise.resolve({id:a.id})})).status,403);
  assert.equal((await student.take.POST(req({action:"start",attemptNumber:1}),{params:Promise.resolve({id:a.id})})).status,403);
  assert.equal(await db.quizSubmission.count({where:{assignmentId:a.id}}),0);
  pass("stale direct book task GET/start denied after source quiz unpublished");

  await db.quiz.update({where:{id:quiz.id},data:{status:"PUBLISHED"}});
  await db.quizAssignment.update({where:{id:a.id},data:{dueDate:new Date(Date.now()-60000)}});
  assert.equal((await lookup(student,pupil)).length,1);
  await db.group.update({where:{id:id("b")},data:{isActive:false}});
  assert.equal((await lookup(student,pupil)).length,0);
  pass("multiple actual assignments stay distinct; expired/inactive not presented");
  console.log(n+" real PostgreSQL grouped checks passed");
}finally{
  await db.notifikasi.deleteMany({where:{userId:{in:users.map(u=>u.id)}}});
  await db.studentGuardianConsent.deleteMany({where:{studentAuthId:{in:users.map(u=>u.supabaseId)}}});
  await db.group.deleteMany({where:{teacherId:{in:[teacher.id,teacher2.id]}}});
  await db.quiz.deleteMany({where:{creatorId:{in:[teacher.id,teacher2.id]}}});
  await db.user.deleteMany({where:{id:{in:users.map(u=>u.id)}}});
  await db.$disconnect();await db2.$disconnect();
}
