import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const base=process.cwd(),rt=fs.mkdtempSync(path.join(os.tmpdir(),"bc-quiz-hardening-"));
fs.copyFileSync(path.join(base,"scripts/fixtures/quiz-assignment-mock.mjs"),path.join(rt,"mock.mjs"));
// Explicit ESM graph: tsx can treat scratch .ts files outside the project's
// package scope as CommonJS, which leads to a second instance of mock.mjs
// when the test imports it as ESM. Compile the exact application TS source
// to ESM once. No production imports or behavior are mocked beyond moduleMap.
const moduleMap={
 "next/server":"mock.mjs","@/lib/db":"mock.mjs","@/lib/supabase/server":"mock.mjs","@/lib/redis":"mock.mjs",
 "@/lib/auth/student-provisioning":"mock.mjs","@/lib/auth/student-consent-access":"consent.mjs","@/lib/security":"security.mjs","@/lib/arena-junior/domain":"junior-domain.mjs",
 "@/lib/soal/jenis":"jenis.mjs","@/lib/soal/answer-key":"answer-key.mjs","@/lib/question-bank/delivery-gate":"mock.mjs",
 "@/lib/learning-loop/evidence":"mock.mjs","@/lib/gamification/achievement-engine":"mock.mjs","@/lib/teacher/students":"mock.mjs",
 "@/lib/penilaian/upsert-nilai":"upsert-nilai.mjs","@/lib/quiz/assignment-policy":"policy.mjs",
};
const sourceFiles={
 "consent.mjs":"lib/auth/student-consent-access.ts","security.mjs":"lib/security.ts","junior-domain.mjs":"lib/arena-junior/domain.ts","jenis.mjs":"lib/soal/jenis.ts","answer-key.mjs":"lib/soal/answer-key.ts","upsert-nilai.mjs":"lib/penilaian/upsert-nilai.ts","policy.mjs":"lib/quiz/assignment-policy.ts",
 "student.mjs":"app/api/murid/quiz/[id]/route.ts","result.mjs":"app/api/murid/quiz/submission/[id]/route.ts","teacher.mjs":"app/api/guru/nilai/kuis-grade/route.ts"
};
for(const [name,p] of Object.entries(sourceFiles)){
 let s=fs.readFileSync(path.join(base,p),"utf8");
 for(const [from,to] of Object.entries(moduleMap))s=s.replaceAll('from "'+from+'"','from "./'+to+'"');
 const compiled=ts.transpileModule(s,{fileName:p,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},reportDiagnostics:true});
 const errors=(compiled.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
 assert.equal(errors.length,0,errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,"\n")).join("\n"));
 fs.writeFileSync(path.join(rt,name),compiled.outputText);
}
const M=await import(pathToFileURL(path.join(rt,"mock.mjs")));
const Student=await import(pathToFileURL(path.join(rt,"student.mjs")));
const Result=await import(pathToFileURL(path.join(rt,"result.mjs")));
const Teacher=await import(pathToFileURL(path.join(rt,"teacher.mjs")));
const get=(id,m=Student)=>m.GET(new Request("http://test"),{params:Promise.resolve({id})});
const post=(body,id="a1")=>Student.POST(new Request("http://test",{method:"POST",body:JSON.stringify(body)}),{params:Promise.resolve({id})});
const teach=body=>Teacher.POST(new Request("http://test",{method:"POST",body:JSON.stringify(body)}));
const unpack=async p=>{const r=await p;return [r.status,await r.json()]};
let passed=0;
async function test(name,fn){M.reset();try{await fn();passed++;console.log("PASS",name)}catch(e){console.error("FAIL",name,e);process.exitCode=1}}
const start=async (expected=1)=>{const [s,d]=await unpack(post({action:"start",attemptNumber:expected}));assert.ok([200,201].includes(s),JSON.stringify(d));return d.submission.id};
const answer=(sid,q,idx)=>post({action:"answer",submissionId:sid,quizQuestionId:q,answerIndex:idx});
const submit=sid=>post({action:"submit",submissionId:sid});
const denyNoWrites=async (status,actions=[{action:"start",attemptNumber:1},{action:"answer",submissionId:"s0",quizQuestionId:"q1",answerIndex:0},{action:"submit",submissionId:"s0"}])=>{for(const a of actions){const [s]=await unpack(post(a));assert.equal(s,status)}assert.equal(M.state().submissions.length,0);assert.equal(M.state().answers.length,0)};
await test("anonymous blocked",async()=>{M.state().auth=null;await denyNoWrites(401)});
await test("nonstudent role denied",async()=>{M.state().auth="teacher";await denyNoWrites(403)});
await test("guardian consent denial on every mutation",async()=>{M.state().consent={status:"PENDING",verifiedUntil:new Date(0)};await denyNoWrites(403)});
await test("nonmember denied every mutation and GET",async()=>{M.state().membership=false;await denyNoWrites(403);assert.equal((await get("a1")).status,403)});
await test("inactive class denied",async()=>{M.state().group.isActive=false;await denyNoWrites(403)});
await test("unpublished denied",async()=>{M.state().assignment.isPublished=false;await denyNoWrites(403)});
await test("expired denied start before first write",async()=>{M.state().assignment.dueDate=new Date(0);assert.equal((await post({action:"start",attemptNumber:1})).status,403);assert.equal(M.state().submissions.length,0)});
await test("answer/submit without explicit attempt cannot start",async()=>{assert.equal((await post({action:"answer",quizQuestionId:"q1",answerIndex:0})).status,409);assert.equal((await post({action:"submit"})).status,409);assert.equal(M.state().submissions.length,0)});
await test("cached first-attempt client can save and replay, never auto-start",async()=>{const id=await start();assert.equal((await post({action:"answer",quizQuestionId:"q1",answerIndex:0})).status,200);let [st,d]=await unpack(post({action:"submit"}));assert.equal(st,200);assert.equal(d.submission.id,id);[st,d]=await unpack(post({action:"submit"}));assert.equal(st,200);assert.equal(d.replayed,true);assert.equal(M.state().submissions.length,1)});
await test("cached first attempt wrong question and expiry still fail closed",async()=>{await start();assert.equal((await post({action:"answer",quizQuestionId:"other",answerIndex:0})).status,400);assert.equal(M.state().answers.length,0);M.state().assignment.dueDate=new Date(0);assert.equal((await post({action:"answer",quizQuestionId:"q1",answerIndex:0})).status,403);assert.equal((await post({action:"submit"})).status,403);assert.equal(M.state().submissions[0].status,"IN_PROGRESS");assert.equal(M.state().answers.length,0)});
await test("cached id-less mutation rejected after retake begins",async()=>{M.state().quiz.maxAttempts=2;let id=await start();await submit(id);await start(2);assert.equal((await post({action:"answer",quizQuestionId:"q1",answerIndex:0})).status,409);assert.equal((await post({action:"submit"})).status,409);assert.equal(M.state().submissions.length,2)});
await test("student GET/start/resume/save/submit and history",async()=>{const [st,g]=await unpack(get("a1"));assert.equal(st,200);assert.equal(g.existingSubmission,null);const id=await start();assert.equal((await answer(id,"q1",0)).status,200);const [,g2]=await unpack(get("a1"));assert.equal(g2.existingSubmission.id,id);assert.equal(g2.existingAnswers[0].answerIndex,0);assert.equal(await start(1),id);await answer(id,"q2",0);const [s,d]=await unpack(submit(id));assert.equal(s,200);assert.equal(d.score,100);const [rs,rd]=await unpack(get(id,Result));assert.equal(rs,200);assert.equal(rd.submission.score,100)});
await test("concurrent explicit start resumes one attempt",async()=>{const r=await Promise.all([unpack(post({action:"start",attemptNumber:1})),unpack(post({action:"start",attemptNumber:1}))]);assert.equal(r[0][1].submission.id,r[1][1].submission.id);assert.equal(M.state().submissions.length,1)});
await test("bounded serializable retry P2034/P2002",async()=>{M.injectRetry("P2034","P2002");await start();assert.equal(M.state().submissions.length,1);assert.equal(M.retries(),2)});
await test("foreign submission and question, invalid bounds blocked",async()=>{const id=await start();assert.equal((await answer("foreign","q1",0)).status,404);assert.equal((await answer(id,"other",0)).status,400);assert.equal((await answer(id,"q1",4)).status,400);assert.equal(M.state().answers.length,0)});
await test("quarantine blocks start before write",async()=>{M.state().soals[0].source="MASTER_BANK";assert.equal((await post({action:"start",attemptNumber:1})).status,422);assert.equal(M.state().submissions.length,0)});
await test("quarantine also blocks later answer and submit",async()=>{const id=await start();M.state().soals[0].source="MASTER_BANK";assert.equal((await answer(id,"q1",0)).status,422);assert.equal((await submit(id)).status,422);assert.equal(M.state().answers.length,0)});
await test("deadline enforced on active answer and submit",async()=>{const id=await start();M.state().assignment.dueDate=new Date(0);assert.equal((await answer(id,"q1",0)).status,403);assert.equal((await submit(id)).status,403)});
await test("server timer blocks late answers but permits collection",async()=>{const id=await start();M.state().quiz.timeLimit=1;M.state().submissions[0].startedAt=new Date(Date.now()-61000);assert.equal((await answer(id,"q1",0)).status,403);assert.equal((await submit(id)).status,200)});
await test("answer update, GET restores own value without keys",async()=>{const id=await start();assert.equal((await answer(id,"q1",0)).status,200);assert.equal((await answer(id,"q1",1)).status,200);assert.equal(M.state().answers.length,1);const [st,d]=await unpack(get("a1"));assert.equal(st,200);assert.equal(d.existingAnswers[0].answerIndex,1);assert.ok(!JSON.stringify(d).includes("customAnswer"));assert.deepEqual(d.questions[1].customOptions,["B","C"])});
await test("weighted scoring, exact duplicate submit replay, no new attempt",async()=>{const id=await start();await answer(id,"q1",0);await answer(id,"q2",1);const r=await Promise.all([unpack(submit(id)),unpack(submit(id))]);assert.equal(r[0][1].score,40);assert.equal(r[0][1].pointsTotal,5);assert.equal(r[1][1].score,40);assert.equal(r[1][1].replayed,true);assert.equal(M.state().submissions.length,1);assert.equal(M.state().achievements,2);assert.equal(M.state().evidence.length,1);assert.equal((await answer(id,"q1",1)).status,409)});
await test("keyless answers remain manual-review, not fake zero",async()=>{M.state().questions[1].customAnswer=null;const id=await start();await answer(id,"q1",0);await answer(id,"q2",1);const [st,d]=await unpack(submit(id));assert.equal(st,200);assert.equal(d.score,null);assert.equal(M.state().answers[1].isCorrect,null)});
await test("legacy custom text key stays pending; keyed wrong choice is real zero",async()=>{M.state().questions[1].customAnswer="B";let id=await start();await answer(id,"q1",1);await answer(id,"q2",0);let [st,d]=await unpack(submit(id));assert.equal(st,200);assert.equal(d.score,null);assert.equal(M.state().answers[1].isCorrect,null);M.reset();id=await start();await answer(id,"q1",1);await answer(id,"q2",1);[st,d]=await unpack(submit(id));assert.equal(st,200);assert.equal(d.score,0);assert.equal(M.state().answers[1].isCorrect,false)});
await test("score/evidence transaction rollback on failure",async()=>{const id=await start();await answer(id,"q1",0);M.state().failEvidence=true;assert.equal((await submit(id)).status,500);assert.equal(M.state().submissions[0].status,"IN_PROGRESS");assert.equal(M.state().answers[0].isCorrect,null);assert.equal(M.state().evidence.length,0)});
await test("retake requires exact next number; max attempt denied",async()=>{M.state().quiz.maxAttempts=2;const id=await start();await submit(id);assert.equal((await post({action:"start",attemptNumber:1})).status,409);const next=await start(2);assert.notEqual(next,id);await submit(next);assert.equal((await post({action:"start",attemptNumber:3})).status,403);assert.equal(M.state().submissions.length,2)});
await test("result rejects active and foreign attempts",async()=>{const id=await start();assert.equal((await get(id,Result)).status,403);await submit(id);M.state().auth="other";assert.equal((await get(id,Result)).status,404)});
await test("result projects only final allowed keys, no raw nested fields",async()=>{const id=await start();await answer(id,"q1",0);await answer(id,"q2",0);await submit(id);const [st,d]=await unpack(get(id,Result));assert.equal(st,200);assert.equal(d.submission.assignment,undefined);assert.equal(d.submission.answers[0].question.soal.correctOptionIndex,0);assert.equal(d.submission.answers[1].question.customCorrectAnswer,0);assert.ok(!JSON.stringify(d).includes("customAnswer"));assert.ok(!JSON.stringify(d).includes("correctAnswer"));assert.deepEqual(d.submission.answers[1].question.customOptions,["B","C"])});
await test("showCorrectAnswer false hides all key and per-answer correctness",async()=>{const id=await start();await answer(id,"q2",0);await submit(id);M.state().quiz.showCorrectAnswer=false;const [st,d]=await unpack(get(id,Result));assert.equal(st,200);assert.equal(d.submission.showAnswerKeys,false);assert.equal(d.submission.answers[0].isCorrect,null);assert.equal(d.submission.answers[0].question.customCorrectAnswer,undefined)});
await test("hidden results/removed class retain own score summary without content",async()=>{const id=await start();await answer(id,"q1",0);await submit(id);M.state().quiz.showResults=false;let [st,d]=await unpack(get(id,Result));assert.equal(st,200);assert.equal(d.submission.score,40);assert.deepEqual(d.submission.answers,[]);M.state().quiz.showResults=true;M.state().membership=false;[st,d]=await unpack(get(id,Result));assert.equal(st,200);assert.deepEqual(d.submission.answers,[])});
const complete=async()=>{const id=await start();await answer(id,"q1",0);await answer(id,"q2",1);await submit(id);return id};
await test("teacher outside owning group and active submission cannot grade",async()=>{const id=await start();await answer(id,"q1",0);M.state().auth="teacher";let row=M.state().answers[0];assert.equal((await teach({submissionId:id,answers:[{quizAnswerId:row.id,isCorrect:true,pointsEarned:2}]})).status,409);M.state().auth="student";await submit(id);M.state().auth="teacher2";assert.equal((await teach({submissionId:id,answers:[{quizAnswerId:row.id,isCorrect:true,pointsEarned:2}]})).status,404)});
await test("teacher validates entire payload before any write",async()=>{const id=await complete();M.state().auth="teacher";const a=M.state().answers[0];for(const extra of [{quizAnswerId:"foreign",isCorrect:true,pointsEarned:1},{quizAnswerId:a.id,isCorrect:true,pointsEarned:99},{quizAnswerId:a.id,isCorrect:true,pointsEarned:2}]){const res=await teach({submissionId:id,answers:[{quizAnswerId:a.id,isCorrect:false,pointsEarned:0},extra]});assert.equal(res.status,400);assert.equal(M.state().answers[0].pointsEarned,2);assert.equal(M.state().submissions[0].status,"SUBMITTED")}});
await test("teacher weighted partial grading keeps other points; retry upserts once",async()=>{const id=await complete();M.state().auth="teacher";const q2=M.state().answers[1];const body={submissionId:id,answers:[{quizAnswerId:q2.id,isCorrect:false,pointsEarned:1,teacherComment:"Sebagian"}]};let [st,d]=await unpack(teach(body));assert.equal(st,200);assert.equal(d.score,60);assert.equal(M.state().submissions[0].pointsTotal,5);assert.equal(M.state().answers[0].pointsEarned,2);assert.equal(M.state().nilai.length,1);[st,d]=await unpack(teach(body));assert.equal(d.score,60);assert.equal(M.state().nilai.length,1);M.state().auth="student";[,d]=await unpack(submit(id));assert.equal(d.score,60);assert.equal(M.state().submissions[0].status,"GRADED")});
await test("teacher manual override protects existing source projection",async()=>{const id=await complete();M.state().auth="teacher";M.state().nilai.push({id:"manual",groupId:"g1",userId:"u1",sumberId:id,sumberType:"MANUAL",skor:97});const [st,d]=await unpack(teach({submissionId:id,answers:[{quizAnswerId:M.state().answers[1].id,isCorrect:true,pointsEarned:3}]}));assert.equal(st,200);assert.equal(d.projection,"manual-protected");assert.equal(M.state().nilai.length,1);assert.equal(M.state().nilai[0].skor,97)});
await test("teacher projection failure rolls back canonical grade",async()=>{const id=await complete();M.state().auth="teacher";M.state().failNilai=true;const [st]=await unpack(teach({submissionId:id,answers:[{quizAnswerId:M.state().answers[1].id,isCorrect:true,pointsEarned:3}]}));assert.equal(st,500);assert.equal(M.state().submissions[0].status,"SUBMITTED");assert.equal(M.state().answers[1].pointsEarned,0)});
console.log("Passed",passed,"exact-route mock regression cases (not real DB concurrency).");
fs.rmSync(rt,{recursive:true,force:true});
