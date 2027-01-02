/**
 * Actual isolated PostgreSQL two-connection regression of the quiz routes.
 * Auth identity is fixture-injected; consent, membership, Prisma transactions,
 * answer key, bank delivery gate, evidence, and teacher projection are real.
 * Run only against the dedicated loopback fixture explicitly initialized by CI.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { runInNewContext } from "node:vm";
const URL_EXPECTED="postgresql://postgres:local_fixture@127.0.0.1:55436/postgres?schema=public";
assert.equal(process.env.BC_QUIZ_ASSIGNMENT_DB_TEST,"1","Explicit disposable fixture opt-in required");
assert.equal(process.env.DATABASE_URL,URL_EXPECTED);
assert.equal(process.env.DIRECT_URL,URL_EXPECTED);
assert.equal(process.env.BC_REQUIRE_STUDENT_VERIFICATION,"1");
assert.ok(!process.env.DATABASE_URL_POOLED,"No pooled/real DB");
const require=createRequire(import.meta.url);
const {PrismaClient}=require("@prisma/client");
const ts=require("typescript");
let NextResponse;
try {({NextResponse}=require("next/server"));}
catch(e) {
  // Only the optional local isolated replay lacks full Next dependencies.
  // CI requires Next's actual response class.
  if(process.env.BC_QUIZ_LOCAL_RESPONSE_SHIM!=="1")throw e;
  NextResponse={json:(body,init)=>new Response(JSON.stringify(body),{status:init?.status??200,headers:{"content-type":"application/json"}})};
}
const db0=new PrismaClient({datasourceUrl:URL_EXPECTED+"&connection_limit=1"});
const db1=new PrismaClient({datasourceUrl:URL_EXPECTED+"&connection_limit=1"});
const db2=new PrismaClient({datasourceUrl:URL_EXPECTED+"&connection_limit=1"});
const qa="quiz-security-"+randomUUID(),uid=(v)=>qa+"-"+v;
const teacher=uid("teacher"),teacher2=uid("teacher2"),student=uid("student"),outsider=uid("outsider"),pending=uid("pending");
const auth=Object.fromEntries([teacher,teacher2,student,outsider,pending].map(u=>[u,randomUUID()]));
const group=uid("group"),quiz=uid("quiz"),assignment=uid("assign"),otherQuiz=uid("foreign-quiz"),questionA=uid("qA"),questionB=uid("qB"),foreignQuestion=uid("q-other"),soal=uid("soal"),kode=uid("code");
const group2=uid("group2"),assignment2=uid("assign2"),otherStudent=uid("other-pupil");
auth[otherStudent]=randomUUID();
const users=Object.keys(auth);
let passed=0;
const pass=label=>{passed++;console.log("PASS actual PG: "+label)};
function load(path,deps) {
  const source=readFileSync(new URL(path,import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  runInNewContext(outputText,{exports,console,URL,Date,Math,JSON,Map,Set,Array,Number,Buffer,process,
    require(name){assert.ok(Object.hasOwn(deps,name),"Unexpected route import: "+name);return deps[name];}});
  return exports;
}
const answerKey=load("../lib/soal/answer-key.ts",{});
const jenis=load("../lib/soal/jenis.ts",{"@/lib/soal/answer-key":answerKey});
const taxonomy=load("../lib/question-metadata/taxonomy.ts",{});
const diagnosticConfig=load("../lib/diagnostic-ai/config.ts",{});
const validator=load("../lib/diagnostic-ai/validator.ts",{"@/lib/question-metadata/taxonomy":taxonomy,"./config":diagnosticConfig});
const bankGate=load("../lib/diagnostic-ai/bank-gate.ts",{"./validator":validator});
const delivery=load("../lib/question-bank/delivery-gate.ts",{"@/lib/diagnostic-ai/bank-gate":bankGate});
const juniorDomain=load("../lib/arena-junior/domain.ts",{});
const security=load("../lib/security.ts",{"next/server":{NextResponse},"@/lib/redis":{default:null},"@/lib/arena-junior/domain":juniorDomain});
const studentProvisioning=load("../lib/auth/student-provisioning.ts",{});
const achievementCalls=[];
function client(db,userId) {
  const d={
    "@/lib/db":{db},"next/server":{NextResponse},
    "@/lib/supabase/server": {sessionAuthId:async()=>auth[userId]??null,createClient:async()=>({auth:{getUser:async()=>({data:{user:auth[userId]?{id:auth[userId]}:null}})}})},
    "@/lib/auth/student-provisioning":studentProvisioning,
    "@/lib/soal/jenis":jenis,"@/lib/soal/answer-key":answerKey,
    "@/lib/security":security,"@/lib/question-bank/delivery-gate":delivery,
    "@/lib/gamification/achievement-engine":{trackAchievement:async(id,key)=>{achievementCalls.push([id,key])}},
  };
  d["@/lib/auth/student-consent-access"]=load("../lib/auth/student-consent-access.ts",d);
  d["@/lib/learning-loop/evidence"]=load("../lib/learning-loop/evidence.ts",d);
  d["@/lib/quiz/assignment-policy"]=load("../lib/quiz/assignment-policy.ts",d);
  d["@/lib/teacher/students"]=load("../lib/teacher/students.ts",d);
  d["@/lib/penilaian/upsert-nilai"]=load("../lib/penilaian/upsert-nilai.ts",d);
  return {mutate:load("../app/api/murid/quiz/[id]/route.ts",d),result:load("../app/api/murid/quiz/submission/[id]/route.ts",d),grade:load("../app/api/guru/nilai/kuis-grade/route.ts",d)};
}
const get=(c,id=assignment)=>c.mutate.GET(new Request("http://fixture.local/qa"),{params:Promise.resolve({id})});
const post=(c,body,id=assignment)=>c.mutate.POST(new Request("http://fixture.local/qa",{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json"}}),{params:Promise.resolve({id})});
const result=(c,id)=>c.result.GET(new Request("http://fixture.local/qa"),{params:Promise.resolve({id})});
const grade=(c,body)=>c.grade.POST(new Request("http://fixture.local/qa",{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json"}}));
const payload=async p=>{const r=await p;return {status:r.status,data:await r.json()}};
const start=(c,n=1)=>post(c,{action:"start",attemptNumber:n});
const answer=(c,id,question,idx)=>post(c,{action:"answer",submissionId:id,quizQuestionId:question,answerIndex:idx});
const finish=(c,id)=>post(c,{action:"submit",submissionId:id});
const countAttempts=()=>db0.quizSubmission.count({where:{assignmentId:assignment,userId:student}});
try {
  // Each Prisma client has its own one-connection pool. Readback proves the
  // physical PostgreSQL backends are distinct, not a serialized fake.
  const [p1,p2]=await Promise.all([db1.$queryRaw`SELECT pg_backend_pid() AS pid`,db2.$queryRaw`SELECT pg_backend_pid() AS pid`]);
  assert.notEqual(p1[0].pid,p2[0].pid);
  pass("two independent PostgreSQL backends");
  await db0.user.createMany({data:users.map(id=>({id,supabaseId:auth[id],email:id+"@example.test",role:id===teacher||id===teacher2?"GURU":"MURID",fullName:"Synthetic Quiz QA",onboarded:true,emailConfirmed:true}))});
  await db0.studentGuardianConsent.createMany({data:[student,outsider,pending,otherStudent].map(id=>({studentAuthId:auth[id],guardianAuthId:randomUUID(),studentLabel:"Synthetic QA",reviewReference:uid("review"),reviewedBy:teacher,verifiedUntil:new Date(Date.now()+3600000),status:id===pending?"PENDING":"GRANTED",decidedAt:new Date(),noticeVersion:"fixture"}))});
  await db0.group.createMany({data:[{id:group,teacherId:teacher,name:"QA A",grade:"10",accessCode:uid("accessA")},{id:group2,teacherId:teacher2,name:"QA B",grade:"10",accessCode:uid("accessB")}]});
  await db0.groupMember.createMany({data:[{groupId:group,userId:student},{groupId:group,userId:pending},{groupId:group2,userId:otherStudent}]});
  await db0.soal.create({data:{id:soal,kodeSoal:kode,text:"QA original: choose the clear sentence",options:["A clear sentence","A vague sentence"],correctAnswer:"0",source:"MANUAL",kelas:"10",uploaderId:teacher}});
  await db0.questionMetadata.create({data:{source:"BANK_SOAL",questionId:kode,skill:"READING",questionType:"PILIHAN_GANDA",provenance:"QA",confidence:"HIGH",status:"APPROVED",difficulty:"EASY"}});
  await db0.quiz.createMany({data:[{id:quiz,title:"Synthetic QA Quiz A",kelas:"10",creatorId:teacher,status:"PUBLISHED",maxAttempts:2,showResults:true,showCorrectAnswer:true},{id:otherQuiz,title:"Synthetic QA Quiz B",kelas:"10",creatorId:teacher2,status:"PUBLISHED",maxAttempts:1}]});
  await db0.quizQuestion.createMany({data:[{id:questionA,quizId:quiz,sourceType:"SOAL",sourceId:soal,orderIndex:0,points:2},{id:questionB,quizId:quiz,sourceType:"CUSTOM",sourceId:"",customText:"Original QA custom item",customType:"PILIHAN_GANDA",customOptions:[{text:"Right choice",isCorrect:true,answerKey:"fixture-hidden"},"Wrong choice"],customAnswer:"0",customExplanation:"private fixture key",orderIndex:1,points:3},{id:foreignQuestion,quizId:otherQuiz,sourceType:"CUSTOM",sourceId:"",customText:"Other quiz fixture",customOptions:["x","y"],customAnswer:"0",orderIndex:0,points:1}]});
  await db0.quizAssignment.createMany({data:[{id:assignment,quizId:quiz,groupId:group,isPublished:true,dueDate:new Date(Date.now()+3600000)},{id:assignment2,quizId:otherQuiz,groupId:group2,isPublished:true}]});
  const c1=client(db1,student),c2=client(db2,student),foreign=client(db2,outsider),wait=client(db2,pending),t1=client(db1,teacher),t2=client(db2,teacher2);
  // No mutation from unauthorised, unverified, unpublished, expired.
  for(const c of [foreign,wait]){
    assert.equal((await get(c)).status,403);
    assert.equal((await start(c)).status,403);
    assert.equal((await post(c,{action:"answer",quizQuestionId:questionA,answerIndex:0})).status,403);
    assert.equal((await post(c,{action:"submit"})).status,403);
  }
  assert.equal(await countAttempts(),0);pass("foreign membership + pending guardian denied before writes");
  await db0.quizAssignment.update({where:{id:assignment},data:{isPublished:false}});
  assert.equal((await start(c1)).status,403);
  await db0.quizAssignment.update({where:{id:assignment},data:{isPublished:true,dueDate:new Date(0)}});
  assert.equal((await start(c1)).status,403);
  await db0.quizAssignment.update({where:{id:assignment},data:{dueDate:new Date(Date.now()+3600000)}});
  assert.equal((await post(c1,{action:"answer",quizQuestionId:questionA,answerIndex:0})).status,409);
  assert.equal(await countAttempts(),0);pass("publication/deadline and no implicit start");
  const starts=await Promise.all([payload(start(c1)),payload(start(c2))]);
  assert.ok(starts.every(x=>[200,201].includes(x.status)),JSON.stringify(starts));
  const sid=starts[0].data.submission.id;assert.equal(starts[1].data.submission.id,sid);
  assert.equal(await countAttempts(),1);pass("concurrent real start -> exactly one active attempt");
  assert.equal((await result(c1,sid)).status,403);
  const [a1,a2]=await Promise.all([payload(answer(c1,sid,questionA,0)),payload(answer(c2,sid,questionA,0))]);
  assert.equal(a1.status,200,JSON.stringify(a1));assert.equal(a2.status,200,JSON.stringify(a2));
  assert.equal(await db0.quizAnswer.count({where:{submissionId:sid,quizQuestionId:questionA}}),1);
  assert.equal((await answer(c1,sid,foreignQuestion,0)).status,400);
  assert.equal((await answer(foreign,sid,questionA,1)).status,403);
  assert.equal((await answer(c1,"foreign-submission",questionA,0)).status,404);
  assert.equal(await db0.quizAnswer.count({where:{submissionId:sid}}),1);pass("concurrent real answer -> one row; wrong question/foreign access denied");
  await answer(c1,sid,questionB,1);
  const active=await payload(get(c2));
  assert.equal(active.status,200);assert.equal(active.data.existingSubmission.id,sid);
  assert.equal(active.data.existingAnswers.find(a=>a.quizQuestionId===questionA).answerIndex,0);
  assert.deepEqual(active.data.questions[1].customOptions,["Right choice","Wrong choice"]);
  assert.ok(!JSON.stringify(active.data).includes("fixture-hidden"));
  assert.ok(!JSON.stringify(active.data).includes("private fixture key"));
  pass("active GET restores answers, strips raw option/key content; active result denied");
  const done=await Promise.all([payload(finish(c1,sid)),payload(finish(c2,sid))]);
  assert.ok(done.every(x=>x.status===200&&x.data.score===40),JSON.stringify(done));
  assert.equal(done.filter(x=>x.data.replayed===true).length,1);
  assert.equal(await countAttempts(),1);
  assert.equal(await db0.learningEvidence.count({where:{activityId:sid,userId:student,source:"BANK_SOAL"}}),1);
  assert.equal((await db0.quizSubmission.findUniqueOrThrow({where:{id:sid}})).pointsTotal,5);
  assert.equal(achievementCalls.length,2);
  pass("concurrent real submit -> one final grade, one evidence row, single achievement dispatch");
  await db0.quiz.update({where:{id:quiz},data:{showCorrectAnswer:false}});
  const noKeys=await payload(result(c1,sid));
  assert.equal(noKeys.status,200);assert.equal(noKeys.data.submission.showAnswerKeys,false);
  assert.ok(!JSON.stringify(noKeys.data).includes("customCorrectAnswer"));
  assert.ok(!JSON.stringify(noKeys.data).includes("correctOptionIndex"));
  assert.ok(!JSON.stringify(noKeys.data).includes("private fixture key"));
  assert.equal((await result(foreign,sid)).status,404);pass("final result flags redact key, other user cannot retrieve");
  const second=await payload(start(c1,2));assert.ok([200,201].includes(second.status));const sid2=second.data.submission.id;
  assert.equal((await answer(c1,sid,questionA,1)).status,409);
  assert.equal((await post(c1,{action:"answer",quizQuestionId:questionA,answerIndex:1})).status,409);
  assert.equal((await post(c1,{action:"submit"})).status,409);
  assert.equal((await post(c1,{action:"start",attemptNumber:1})).status,409);
  assert.equal(await countAttempts(),2);
  assert.ok(sid2!==sid);pass("stale first attempt and id-less retake denied; no auto-create");
  const answerB=await db0.quizAnswer.findFirstOrThrow({where:{submissionId:sid,quizQuestionId:questionB}});
  assert.equal((await grade(t2,{submissionId:sid,answers:[{quizAnswerId:answerB.id,isCorrect:true,pointsEarned:3}]})).status,404);
  assert.equal((await grade(t1,{submissionId:sid2,answers:[{quizAnswerId:answerB.id,isCorrect:true,pointsEarned:3}]})).status,409);
  const bad=await grade(t1,{submissionId:sid,answers:[{quizAnswerId:answerB.id,isCorrect:true,pointsEarned:3},{quizAnswerId:"foreign",isCorrect:true,pointsEarned:1}]});
  assert.equal(bad.status,400);
  assert.equal((await db0.quizSubmission.findUniqueOrThrow({where:{id:sid}})).score,40);
  pass("teacher group/active attempt and batch answer ownership fail atomically");
  const body={submissionId:sid,answers:[{quizAnswerId:answerB.id,isCorrect:false,pointsEarned:1,teacherComment:"Synthetic partial"}]};
  const t1other=client(db2,teacher);
  const grades=await Promise.all([payload(grade(t1,body)),payload(grade(t1other,body))]);
  assert.ok(grades.every(x=>x.status===200&&x.data.score===60),JSON.stringify(grades));
  const projection=await db0.nilai.findMany({where:{groupId:group,userId:student,sumberId:sid,sumberType:"QUIZ"}});
  assert.equal(projection.length,1);assert.equal(projection[0].skor,60);
  const category=await db0.nilaiKategori.findUniqueOrThrow({where:{groupId_nama:{groupId:group,nama:"Kuis"}}});
  const manual=await db0.nilai.create({data:{groupId:group,userId:student,kategoriId:category.id,skor:97,sumberType:"MANUAL",sumberId:sid}});
  const override=await payload(grade(t1,{submissionId:sid,answers:[{quizAnswerId:answerB.id,isCorrect:true,pointsEarned:3}]}));
  assert.equal(override.status,200);assert.equal(override.data.projection,"manual-protected");
  assert.equal((await db0.nilai.findUniqueOrThrow({where:{id:manual.id}})).skor,97);
  const replay=await payload(finish(c2,sid));assert.equal(replay.status,200);assert.equal(replay.data.score,100);
  assert.equal((await db0.quizSubmission.findUniqueOrThrow({where:{id:sid}})).status,"GRADED");
  assert.equal((await db0.nilai.findUniqueOrThrow({where:{id:projection[0].id}})).skor,60);
  pass("two real concurrent teacher grades weighted 60%, one projection; manual override 97 preserved, student replay never overwrites GRADED");
  await db0.studentGuardianConsent.update({where:{studentAuthId:auth[student]},data:{status:"REVOKED"}});
  assert.equal((await answer(c1,sid2,questionA,1)).status,403);
  assert.equal((await finish(c2,sid2)).status,403);
  assert.equal((await result(c1,sid)).status,403);
  pass("guardian revocation blocks active mutation and final result");
  // Restore only this synthetic consent fixture to test a legacy custom key.
  await db0.studentGuardianConsent.update({where:{studentAuthId:auth[student]},data:{status:"GRANTED"}});
  await db0.quizQuestion.update({where:{id:questionB},data:{customAnswer:"Right choice"}});
  assert.equal((await answer(c1,sid2,questionA,1)).status,200);
  assert.equal((await answer(c2,sid2,questionB,0)).status,200);
  const manualPending=await payload(finish(c1,sid2));assert.equal(manualPending.status,200);assert.equal(manualPending.data.score,null);
  const pendingAnswer=await db0.quizAnswer.findFirstOrThrow({where:{submissionId:sid2,quizQuestionId:questionB}});
  assert.equal(pendingAnswer.isCorrect,null);
  await db0.quiz.update({where:{id:quiz},data:{showCorrectAnswer:true}});
  const pendingResult=await payload(result(c1,sid2));assert.equal(pendingResult.data.submission.score,null);
  assert.ok(!JSON.stringify(pendingResult.data).includes("customCorrectAnswer"));
  // A genuinely wrong, keyed item retains real numeric zero, not null.
  const other=client(db2,otherStudent);
  const otherStart=await payload(post(other,{action:"start",attemptNumber:1},assignment2));assert.equal(otherStart.status,201);
  const otherSid=otherStart.data.submission.id;
  assert.equal((await post(other,{action:"answer",submissionId:otherSid,quizQuestionId:foreignQuestion,answerIndex:1},assignment2)).status,200);
  const zero=await payload(post(other,{action:"submit",submissionId:otherSid},assignment2));assert.equal(zero.status,200);assert.equal(zero.data.score,0);
  pass("legacy non-index custom key remains manual review; genuinely wrong keyed answer scores numeric zero");
  console.log("Passed",passed,"real isolated PostgreSQL checks with independent backends");
} finally {
  // Every fixture is uniquely scoped. The CI container is removed afterward;
  // this cleanup also allows repeat runs against the disposable instance.
  await db0.learningEvidence.deleteMany({where:{userId:{in:users}}});
  await db0.nilai.deleteMany({where:{groupId:{in:[group,group2]}}});
  await db0.group.deleteMany({where:{id:{in:[group,group2]}}});
  await db0.quiz.deleteMany({where:{id:{in:[quiz,otherQuiz]}}});
  await db0.questionMetadata.deleteMany({where:{source:"BANK_SOAL",questionId:kode}});
  await db0.soal.deleteMany({where:{id:soal}});
  await db0.studentGuardianConsent.deleteMany({where:{studentAuthId:{in:Object.values(auth)}}});
  await db0.user.deleteMany({where:{id:{in:users}}});
  assert.equal(await db0.user.count({where:{id:{in:users}}}),0);
  await Promise.all([db0.$disconnect(),db1.$disconnect(),db2.$disconnect()]);
}
