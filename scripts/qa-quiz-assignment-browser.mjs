/** Actual Next/GoTrue/Pg browser integration for quiz security.
 * Dedicated fixture only: separate loopback ports, no production access,
 * no SMTP sending, no real account, Android WebView path emulated in Chrome.
 */
import assert from "node:assert/strict";
import { createHmac,randomUUID } from "node:crypto";
import { createServer,request } from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync,createWriteStream } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";
const databaseUrl="postgresql://postgres:local_fixture@127.0.0.1:55436/postgres?schema=public";
assert.equal(process.env.BC_QUIZ_ASSIGNMENT_DB_TEST,"1");
assert.equal(process.env.DATABASE_URL,databaseUrl);
assert.equal(process.env.DIRECT_URL,databaseUrl);
assert.ok(!process.env.DATABASE_URL_POOLED);
const web="http://127.0.0.1:3112",gotrue="http://127.0.0.1:54997",auth="http://127.0.0.1:54996";
const secret="ci-only-local-gotrue-fixture-signing-key-quiz-assignment";
const out="qa-output/quiz-assignment-browser";mkdirSync(out,{recursive:true});
function jwt(role){
 const header=Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url");
 const payload=Buffer.from(JSON.stringify({role,exp:Math.floor(Date.now()/1000)+3600})).toString("base64url");
 const raw=header+"."+payload;return raw+"."+createHmac("sha256",secret).update(raw).digest("base64url");
}
// The GoTrue container exposes native endpoints; Supabase SDK expects auth/v1.
// Reject external origin/authorize paths and never relay any other service.
const proxy=createServer((req,res)=>{
 const url=new URL(req.url??"/",auth);
 if(url.origin!==auth||!url.pathname.startsWith("/auth/v1/")||url.pathname==="/auth/v1/authorize"){res.writeHead(404).end();return}
 if(req.headers.origin&&req.headers.origin!==web){res.writeHead(403).end();return}
 const cors={"access-control-allow-origin":web,"access-control-allow-methods":"GET,POST,PUT,DELETE,OPTIONS","access-control-allow-headers":req.headers["access-control-request-headers"]??"authorization,apikey,content-type,x-client-info,x-supabase-api-version","access-control-expose-headers":"x-supabase-api-version"};
 if(req.method==="OPTIONS"){res.writeHead(204,cors).end();return}
 const target=new URL(url.pathname.slice("/auth/v1".length)+url.search,gotrue);
 if(target.origin!==gotrue){res.writeHead(403).end();return}
 const up=request(target,{method:req.method,headers:{...req.headers,host:target.host}},remote=>{res.writeHead(remote.statusCode??502,{...remote.headers,...cors});remote.pipe(res)});
 up.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end()});req.pipe(up);
});
await new Promise((resolve,reject)=>{proxy.once("error",reject);proxy.listen(54996,"127.0.0.1",resolve)});
const db=new PrismaClient();
const admin=createClient(auth,jwt("service_role"),{auth:{autoRefreshToken:false,persistSession:false}});
const qa="quiz-browser-"+randomUUID(),uid=v=>qa+"-"+v;
const password="Fixture-only-Quiz-QA-2026!";
const ids=[],users=[];
let next,browser;
const group=uid("group"),quiz=uid("quiz"),assignment=uid("assignment"),bank=uid("bank"),bankQuestion=uid("bank-question"),customQuestion=uid("custom-question"),kode=uid("kode");
const takePath="/arena/tugas/"+assignment+"/take",api="/api/murid/quiz/"+assignment;
const stage=label=>console.log("PASS quiz browser: "+label);
async function createUser(label,role){
 const email=uid(label)+"@example.test";
 const response=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(response.error);
 const authId=response.data.user.id;ids.push(authId);
 const user=await db.user.create({data:{id:uid(label),supabaseId:authId,email,role,fullName:"Synthetic Quiz QA",onboarded:true,emailConfirmed:true}});
 users.push(user.id);return {id:user.id,authId,email};
}
async function context(){
 const c=await browser.newContext({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:"block",bypassCSP:true,userAgent:"Mozilla/5.0 (Linux; Android 14; Fixture QA; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36"});
 await c.route("**/*",route=>{const u=new URL(route.request().url());return u.origin===web||u.origin===auth?route.continue():route.abort()});
 return c;
}
async function goto(p,url){
 const r=await p.goto(web+url,{waitUntil:"domcontentloaded",timeout:90000});assert.ok(r&&r.status()<500,"Route "+url+" failed: "+r?.status());
}
async function login(c,user,nextPath){
 const p=await c.newPage();p.setDefaultTimeout(45000);
 // Existing /login supports exact next, and src=apk sets the non-secret shell
 // cookie. Directly navigating the arena route after auth verifies actual scope.
 await goto(p,"/login?bc_app=1&src=apk&next="+encodeURIComponent(nextPath));
 await p.getByLabel("Email",{exact:true}).fill(user.email);
 await p.getByLabel("Kata Sandi",{exact:true}).fill(password);
 await p.getByRole("button",{name:"Masuk",exact:true}).click();
 await p.waitForURL(u=>u.origin===web&&!["/login","/arena/login","/auth/pilih-peran"].includes(u.pathname),{timeout:60000});
 return p;
}
function waitAction(page,action){
 return page.waitForResponse(r=>r.url()===web+api&&r.request().method()==="POST"&&r.request().postDataJSON()?.action===action,{timeout:45000});
}
async function viewport(p,name){
 for(const width of [320,360,768]){
  await p.setViewportSize({width,height:800});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),name+" overflow "+width);
 }
 await p.setViewportSize({width:360,height:780});
 await p.screenshot({path:out+"/"+name+".png",fullPage:true});
}
try{
 const teacher=await createUser("teacher","GURU");
 const student=await createUser("student","MURID");
 const outsider=await createUser("outsider","MURID");
 // Real synthetic adult auth identity (no application User/passwordless
 // account role required). The reviewed, granted consent rows are fixtures,
 // not a claim of running the guardian decision UI in this test.
 const guardian=await admin.auth.admin.createUser({email:uid("guardian")+"@example.test",password,email_confirm:true});
 assert.ifError(guardian.error);ids.push(guardian.data.user.id);
 for(const u of [student,outsider]) await db.studentGuardianConsent.create({data:{studentAuthId:u.authId,guardianAuthId:guardian.data.user.id,studentLabel:"Synthetic",reviewReference:uid("review"),reviewedBy:teacher.id,verifiedUntil:new Date(Date.now()+3600000),status:"GRANTED",noticeVersion:"fixture",decidedAt:new Date()}});
 await db.group.create({data:{id:group,teacherId:teacher.id,name:"QA Quiz Class",grade:"10",accessCode:uid("join")}});
 await db.groupMember.create({data:{groupId:group,userId:student.id}});
 await db.soal.create({data:{id:bank,kodeSoal:kode,text:"QA bank question: choose the accurate statement",options:["QA bank correct choice","QA bank wrong choice"],correctAnswer:"0",explanation:"QA_BANK_PRIVATE_KEY",kelas:"10",source:"MANUAL",uploaderId:teacher.id}});
 await db.questionMetadata.create({data:{source:"BANK_SOAL",questionId:kode,skill:"READING",questionType:"PILIHAN_GANDA",provenance:"QA",confidence:"HIGH",status:"APPROVED",difficulty:"EASY"}});
 await db.quiz.create({data:{id:quiz,title:"QA Quiz Assignment",creatorId:teacher.id,kelas:"10",status:"PUBLISHED",maxAttempts:1,showResults:true,showCorrectAnswer:true,passingScore:70}});
 await db.quizQuestion.createMany({data:[
 {id:bankQuestion,quizId:quiz,sourceType:"SOAL",sourceId:bank,orderIndex:0,points:2},
 {id:customQuestion,quizId:quiz,sourceType:"CUSTOM",sourceId:"",customText:"QA custom question: choose the accurate statement",customType:"PILIHAN_GANDA",customOptions:[{text:"QA custom correct choice",answerKey:"QA_CUSTOM_OPTION_PRIVATE",isCorrect:true},"QA custom wrong choice"],customAnswer:"0",customExplanation:"QA_CUSTOM_PRIVATE_KEY",orderIndex:1,points:3}
 ]});
 await db.quizAssignment.create({data:{id:assignment,quizId:quiz,groupId:group,isPublished:true,dueDate:new Date(Date.now()+3600000)}});
 // No inherited production auth/API/provider environment values.
 const childEnv={PATH:process.env.PATH,HOME:process.env.HOME,CI:"1",NODE_ENV:"development",NEXT_TELEMETRY_DISABLED:"1",DATABASE_URL:databaseUrl,DIRECT_URL:databaseUrl,
 NEXT_PUBLIC_SITE_URL:web,NEXT_PUBLIC_SUPABASE_URL:auth,NEXT_PUBLIC_SUPABASE_ANON_KEY:jwt("anon"),SUPABASE_SERVICE_ROLE_KEY:jwt("service_role"),SUPABASE_SECRET_KEY:jwt("anon"),BC_REQUIRE_STUDENT_VERIFICATION:"1",E2E_LOCAL_AUTH:"0",NEXT_PUBLIC_E2E_LOCAL_AUTH:"0"};
 next=spawn("node",["node_modules/next/dist/bin/next","dev","-p","3112","-H","127.0.0.1"],{env:childEnv,stdio:["ignore","pipe","pipe"]});
 const log=createWriteStream(out+"/next.log");next.stdout.pipe(log,{end:false});next.stderr.pipe(log,{end:false});
 let alive=false;for(let i=0;i<90&&next.exitCode===null;i++){try{if((await fetch(web+"/login",{signal:AbortSignal.timeout(90000)})).ok){alive=true;break}}catch{} await sleep(1000)}
 assert.ok(alive,"Local Next dev unavailable");
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
 const c=await context(),p=await login(c,student,"/arena/tugas");
 // Navigate via the actual canonical list, not a direct synthetic frontend.
 await goto(p,"/arena/tugas?src=apk");
 const listLink=p.getByRole("link").filter({hasText:"QA Quiz Assignment"});
 await listLink.waitFor();
 assert.equal(await listLink.getAttribute("href"),takePath);
 assert.ok((await c.cookies()).some(k=>k.name==="bc_apk"&&k.value==="1"),"APK scope marker not set");
 const started=waitAction(p,"start");await listLink.click();const startResponse=await started;
 assert.ok([200,201].includes(startResponse.status()));
 await p.waitForURL(u=>u.pathname===takePath);
 const startBody=await startResponse.json(),sid=startBody.submission.id;
 assert.equal(await db.quizSubmission.count({where:{assignmentId:assignment,userId:student.id}}),1);
 await p.getByText("QA bank question: choose the accurate statement",{exact:true}).waitFor();
 await viewport(p,"take-bank");
 const first=await c.request.get(web+api);assert.equal(first.status(),200);
 const active=await first.json();
 assert.ok(!JSON.stringify(active).includes("QA_BANK_PRIVATE_KEY"));
 assert.ok(!JSON.stringify(active).includes("QA_CUSTOM_PRIVATE_KEY"));
 assert.ok(!JSON.stringify(active).includes("QA_CUSTOM_OPTION_PRIVATE"));
 assert.ok(!JSON.stringify(active).includes("correctAnswer"));
 assert.ok(!JSON.stringify(active).includes("customAnswer"));
 assert.equal((await c.request.get(web+"/api/murid/quiz/submission/"+sid)).status(),403);
 const firstSave=waitAction(p,"answer");await p.getByRole("button",{name:/QA bank correct choice/}).click();const r1=await firstSave;assert.equal(r1.status(),200);
 assert.equal(r1.request().postDataJSON().submissionId,sid);
 assert.equal((await db.quizAnswer.findFirstOrThrow({where:{submissionId:sid,quizQuestionId:bankQuestion}})).answerIndex,0);
 stage("real authenticated APK path start and bank answer save; active payload and result redact keys");
 const resumeWait=waitAction(p,"start");await p.reload({waitUntil:"domcontentloaded"});const resumed=await resumeWait;
 assert.equal(resumed.status(),200);assert.equal((await resumed.json()).submission.id,sid);
 const selected=p.getByRole("button",{name:/QA bank correct choice/});await selected.waitFor();await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.includes("QA bank correct choice")&&b.className.includes("border-violet-500")));
 assert.equal(await db.quizSubmission.count({where:{assignmentId:assignment,userId:student.id}}),1);
 stage("refresh resumes same attempt and restores selected bank answer");
 await p.getByRole("button",{name:"Selanjutnya"}).click();
 await p.getByText("QA custom question: choose the accurate statement",{exact:true}).waitFor();
 const custom=p.getByRole("button",{name:/QA custom correct choice/});await custom.waitFor();
 await viewport(p,"take-custom");
 const customSave=waitAction(p,"answer");await custom.click();const saved=await customSave;assert.equal(saved.status(),200);
 assert.equal(saved.request().postDataJSON().submissionId,sid);
 assert.equal((await db.quizAnswer.findFirstOrThrow({where:{submissionId:sid,quizQuestionId:customQuestion}})).answerIndex,0);
 await p.getByRole("button",{name:"Kumpulkan",exact:true}).click();
 const collected=waitAction(p,"submit");await p.getByRole("button",{name:"Ya, Kumpulkan",exact:true}).click();const final=await collected;assert.equal(final.status(),200);assert.equal((await final.json()).score,100);
 await p.getByRole("heading",{name:"Kuis Selesai!"}).waitFor();
 const detail=p.getByRole("link",{name:"Lihat Detail Jawaban"});
 assert.equal(await detail.getAttribute("href"),"/arena/tugas/"+sid+"/result");
 await detail.click();await p.waitForURL(u=>u.pathname==="/arena/tugas/"+sid+"/result");
 await p.getByRole("heading",{name:"Hasil Kuis"}).waitFor();await viewport(p,"result");
 const reviewed=await c.request.get(web+"/api/murid/quiz/submission/"+sid);assert.equal(reviewed.status(),200);const rd=await reviewed.json();
 assert.equal(rd.submission.score,100);assert.equal(rd.submission.showAnswerKeys,true);
 assert.ok(rd.submission.answers.some(a=>a.question.customCorrectAnswer===0));
 assert.ok(!JSON.stringify(rd).includes("QA_CUSTOM_PRIVATE_KEY"));assert.ok(!JSON.stringify(rd).includes("QA_CUSTOM_OPTION_PRIVATE"));assert.equal(rd.submission.assignment,undefined);
 assert.equal(await db.quizSubmission.count({where:{assignmentId:assignment,userId:student.id}}),1);
 assert.equal(await db.learningEvidence.count({where:{activityId:sid,userId:student.id,source:"BANK_SOAL"}}),1);
 stage("actual custom choice rendered and saved, scored 100, result stays /arena with safe final key");
 // Teacher policy changed in disposable database only, not a production action.
 await db.quiz.update({where:{id:quiz},data:{showCorrectAnswer:false}});
 await p.reload({waitUntil:"domcontentloaded"});await p.getByText("Kunci jawaban tidak dibuka oleh guru.").waitFor();
 const hidden=await c.request.get(web+"/api/murid/quiz/submission/"+sid);const hd=await hidden.json();
 assert.equal(hd.submission.showAnswerKeys,false);
 assert.ok(!JSON.stringify(hd).includes("correctOptionIndex"));assert.ok(!JSON.stringify(hd).includes("customCorrectAnswer"));
 await p.getByRole("link",{name:"Kembali ke Tugasku"}).click();await p.waitForURL(u=>u.pathname==="/arena/tugas");
 stage("teacher hidden-key policy respected and scoped back navigation to /arena/tugas");
 const oc=await context();const op=await login(oc,outsider,"/arena/tugas");
 assert.equal((await oc.request.get(web+api)).status(),403);
 assert.equal((await oc.request.post(web+api,{data:{action:"start",attemptNumber:1}})).status(),403);
 assert.equal((await oc.request.get(web+"/api/murid/quiz/submission/"+sid)).status(),404);
 assert.equal(await db.quizSubmission.count({where:{assignmentId:assignment,userId:outsider.id}}),0);
 await oc.close();await c.close();
 stage("unrelated authenticated pupil cannot open or start assignment/result");
 console.log("Actual arena browser/WebView-path fixture PASS (Chrome mobile emulation, not physical Android)");
}finally{
 if(browser)await browser.close();
 if(next){next.kill("SIGTERM");await Promise.race([new Promise(resolve=>next.once("exit",resolve)),sleep(4000)]);if(next.exitCode===null)next.kill("SIGKILL")}
 await db.learningEvidence.deleteMany({where:{userId:{in:users}}});await db.nilai.deleteMany({where:{groupId:group}});
 await db.group.deleteMany({where:{id:group}});await db.quiz.deleteMany({where:{id:quiz}});await db.questionMetadata.deleteMany({where:{source:"BANK_SOAL",questionId:kode}});await db.soal.deleteMany({where:{id:bank}});
 await db.studentGuardianConsent.deleteMany({where:{studentAuthId:{in:ids}}});await db.user.deleteMany({where:{id:{in:users}}});
 for(const id of ids)await admin.auth.admin.deleteUser(id);
 await db.$disconnect();await new Promise(resolve=>proxy.close(resolve));
}
