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
const databaseUrl="postgresql://postgres:local_fixture@127.0.0.1:55437/postgres?schema=public";
assert.equal(process.env.BC_BOOK_CLASSROOM_TEST,"1");
assert.equal(process.env.DATABASE_URL,databaseUrl);
assert.equal(process.env.DIRECT_URL,databaseUrl);
assert.ok(!process.env.DATABASE_URL_POOLED);
const web="http://127.0.0.1:3113",gotrue="http://127.0.0.1:54995",auth="http://127.0.0.1:54994";
const secret="ci-only-local-gotrue-fixture-signing-key-book-classroom";
const out="qa-output/book-classroom-browser";mkdirSync(out,{recursive:true});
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
await new Promise((resolve,reject)=>{proxy.once("error",reject);proxy.listen(54994,"127.0.0.1",resolve)});
const db=new PrismaClient();
const admin=createClient(auth,jwt("service_role"),{auth:{autoRefreshToken:false,persistSession:false}});
const qa="book-qr-browser-"+randomUUID(),uid=v=>qa+"-"+v;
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
async function context(options={}){
 const c=await browser.newContext({viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:"block",bypassCSP:true,userAgent:"Mozilla/5.0 (Linux; Android 14; Fixture QA; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36",...options});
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
async function viewport(p,name){
 for(const width of [320,360,768]){
  await p.setViewportSize({width,height:800});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),name+" overflow "+width);
 }
 await p.setViewportSize({width:360,height:780});
 await p.screenshot({path:out+"/"+name+".png",fullPage:true});
}

const book="BC-SMA10-LHO-LATIH", wrongCode="BC-SMA10-ANEKDOT-LATIH";
let createdQuiz;
try {
 const teacher=await createUser("teacher","GURU");
 const pupil=await createUser("pupil","MURID");
 const outsider=await createUser("outsider","MURID");
 const guardian=await admin.auth.admin.createUser({email:uid("guardian")+"@example.test",password,email_confirm:true});
 assert.ifError(guardian.error);ids.push(guardian.data.user.id);
 for(const u of [pupil,outsider])await db.studentGuardianConsent.create({data:{studentAuthId:u.authId,guardianAuthId:guardian.data.user.id,studentLabel:"Synthetic",reviewReference:uid("review"),reviewedBy:teacher.id,verifiedUntil:new Date(Date.now()+3600000),status:"GRANTED",noticeVersion:"fixture",decidedAt:new Date()}});
 await db.group.create({data:{id:group,teacherId:teacher.id,name:"QA QR Class",grade:"10",accessCode:uid("join")}});
 await db.groupMember.create({data:{groupId:group,userId:pupil.id}});
 const childEnv={TZ:process.env.BC_FIXTURE_SERVER_TZ || "UTC",PATH:process.env.PATH,HOME:process.env.HOME,CI:"1",NODE_ENV:"development",NEXT_TELEMETRY_DISABLED:"1",DATABASE_URL:databaseUrl,DIRECT_URL:databaseUrl,
 NEXT_PUBLIC_SITE_URL:web,NEXT_PUBLIC_SUPABASE_URL:auth,NEXT_PUBLIC_SUPABASE_ANON_KEY:jwt("anon"),SUPABASE_SERVICE_ROLE_KEY:jwt("service_role"),SUPABASE_SECRET_KEY:jwt("anon"),BC_REQUIRE_STUDENT_VERIFICATION:"1",E2E_LOCAL_AUTH:"0",NEXT_PUBLIC_E2E_LOCAL_AUTH:"0"};
 next=spawn("node",["node_modules/next/dist/bin/next","dev","-p","3113","-H","127.0.0.1"],{env:childEnv,stdio:["ignore","pipe","pipe"]});
 const log=createWriteStream(out+"/next.log");next.stdout.pipe(log,{end:false});next.stderr.pipe(log,{end:false});
 let alive=false;for(let i=0;i<90&&next.exitCode===null;i++){try{if((await fetch(web+"/login",{signal:AbortSignal.timeout(90000)})).ok){alive=true;break}}catch{}await sleep(1000)}
 assert.ok(alive,"Local Next unavailable");
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
 const tc=await context({timezoneId:"Asia/Makassar"}),tp=await login(tc,teacher,"/b/"+book);
 assert.equal(await tp.evaluate(()=>new Date("2027-01-11T00:00:00Z").getTimezoneOffset()),-480);
 // Real authenticated SSR and a true pre-hydration browser. Do not rely on
 // context javascriptEnabled:false alone: repeated CI failures preceded the
 // deadline path, and server logs suggest a hydrated document. Keep Next inline
 // streaming reveals functional, but prevent all external hydration scripts.
 const beforeDraftCount=await db.quiz.count({where:{creatorId:teacher.id}});
 const ssr=await context({storageState:await tc.storageState()});
 const sp=await ssr.newPage();
 const blockedScripts=[], draftPosts=[];
 let documentHtml="";
 try {
  sp.on("request",r=>{if(r.method()==="POST"&&new URL(r.url()).pathname==="/api/guru/buku/kuis")draftPosts.push(r.url())});
  await sp.route("**/*",r=>{
   const request=r.request(),url=new URL(request.url());
   // Page route runs before context routes. Block script requests and
   // static JS preloads; other requests fall through to the context's
   // original loopback-origin allow-list, never route.continue() here.
   if(request.resourceType()==="script"||url.pathname.startsWith("/_next/static/")&&/\.m?js$/.test(url.pathname)){
    blockedScripts.push({path:url.pathname,type:request.resourceType()});return r.abort();
   }
   return r.fallback();
  });
  const response=await sp.goto(web+"/b/"+book,{waitUntil:"domcontentloaded",timeout:90000});
  assert.ok(response&&response.status()===200);
  assert.equal(response.url(),web+"/b/"+book);
  documentHtml=await response.text(); // complete streamed server response
  // Parse actual server HTML into an inert document: no inline or fetched
  // scripts execute here. Select DOM nodes rather than escaped Flight text.
  const raw=await sp.evaluate(html=>{
   const doc=new DOMParser().parseFromString(html,"text/html");
   const normalize=s=>s?.replace(/\s+/g," ").trim();
   const buttons=[...doc.querySelectorAll("button")].filter(b=>normalize(b.textContent)==="Buat draf kuis");
   const button=buttons.length===1?buttons[0]:null;
   const section=button?.closest("section");
   return {count:buttons.length,disabled:!!button?.disabled,disabledAttr:!!button?.hasAttribute("disabled"),
    status:!!section&&[...section.querySelectorAll('[role="status"]')].some(s=>normalize(s.textContent)==="Menyiapkan fitur draf…")};
  },documentHtml);
  assert.deepEqual(raw,{count:1,disabled:true,disabledAttr:true,status:true});
  // Inline Next streaming scripts may reveal a hidden SSR segment; only
  // the actual browser-visible button is acceptable. Never pick a hidden
  // duplicate or allow an already-hydrated button to satisfy the check.
  const ssrButton=sp.getByRole("button",{name:"Buat draf kuis",exact:true});
  await ssrButton.waitFor({state:"visible"});
  assert.equal(await ssrButton.count(),1);
  assert.equal(await ssrButton.isDisabled(),true);
  assert.equal(await ssrButton.evaluate(b=>b instanceof HTMLButtonElement&&b.disabled&&b.hasAttribute("disabled")),true);
  await ssrButton.locator("xpath=ancestor::section[1]").getByRole("status").filter({hasText:"Menyiapkan fitur draf…"}).waitFor({state:"visible"});
  assert.ok(blockedScripts.some(s=>s.path.startsWith("/_next/static/")&&/\.m?js$/.test(s.path)),"No Next hydration script request was intercepted");
  // Native .click() on a disabled control fires no handler. Keep the
  // independently observed write-count and actual draft POST assertions.
  await ssrButton.evaluate(button=>button.click());
  assert.equal(draftPosts.length,0);
  assert.equal(await db.quiz.count({where:{creatorId:teacher.id}}),beforeDraftCount);
 }catch(e){
  // This fixture uses invented identities and isolated DB. No production
  // secrets or real student data; do not save response headers/auth tokens.
  // The raw document could contain fixture auth fields, so capture only
  // a sanitized inert button summary/DOM (rather than the entire HTML).
  const evidence=await sp.evaluate(html=>{
   const parse=html?new DOMParser().parseFromString(html,"text/html"):null;
   const summarize=doc=>doc?[...doc.querySelectorAll("button")].filter(b=>b.textContent?.includes("Buat draf kuis")).map(b=>({html:b.outerHTML,status:b.closest("section")?.querySelector('[role="status"]')?.textContent??null})):null;
   return {source:summarize(parse),rendered:summarize(document)};
  },documentHtml).catch(()=>null);
  console.error("SSR fixture diagnostics",JSON.stringify({blockedScripts,draftPostCount:draftPosts.length,evidence}));
  await sp.screenshot({path:out+"/ssr-guard-failure.png",fullPage:true}).catch(()=>{});
  throw e;
 }finally{await ssr.close()}
 stage("Authenticated SSR draft control disabled with preparation status and zero writes");
 await goto(tp,"/b/"+book);
 await tp.locator("button:enabled").filter({hasText:"Buat draf kuis"}).waitFor();
 const draftResponse=tp.waitForResponse(r=>r.url()===web+"/api/guru/buku/kuis"&&r.request().method()==="POST");
 await tp.getByRole("button",{name:"Buat draf kuis"}).click();const draft=await draftResponse;assert.equal(draft.status(),201);
 createdQuiz=(await draft.json()).quiz.id;
 assert.equal(await db.quiz.count({where:{creatorId:teacher.id}}),beforeDraftCount+1);
 assert.equal((await db.quiz.findUniqueOrThrow({where:{id:createdQuiz}})).status,"DRAFT");
 assert.equal(await db.quizAssignment.count({where:{quizId:createdQuiz}}),0);
 await tp.getByRole("link",{name:"Tinjau soal, terbitkan, lalu pilih kelas"}).click();
 await tp.getByText(book+" · Edisi UK").waitFor();
 await tp.getByRole("checkbox",{name:/Saya sudah meninjau soal/}).check();
 const publishResponse=tp.waitForResponse(r=>r.url()===web+"/api/guru/quiz/"+createdQuiz+"/publish"&&r.request().method()==="POST");
 await tp.getByRole("button",{name:"Terbitkan kuis saja"}).click();assert.equal((await publishResponse).status(),200);
 assert.equal(await db.quizAssignment.count({where:{quizId:createdQuiz}}),0);
 await tp.getByRole("button",{name:/QA QR Class/}).click();
 const date=(new Date(Date.now()+3*24*60*60*1000)).toISOString().slice(0,10);
 const wall=date+"T15:00", expected=date+"T08:00:00.000Z";
 await tp.getByLabel("Tenggat (opsional)",{exact:true}).fill(wall);
 await tp.getByLabel("Zona waktu tenggat").selectOption("WITA");
 await tp.getByRole("status").filter({hasText:/14\.00 WIB/}).waitFor();
 await tp.getByLabel("Zona waktu tenggat").selectOption("WIB");
 await tp.getByRole("status").filter({hasText:/15\.00 WIB/}).waitFor();
 const invalid=await tc.request.post(web+"/api/guru/quiz/"+createdQuiz+"/assign",{data:{groupIds:[group],bookCode:book,dueDate:wall}});
 assert.equal(invalid.status(),400);assert.equal(await db.quizAssignment.count({where:{quizId:createdQuiz}}),0);
 const sendResponse=tp.waitForResponse(r=>r.url()===web+"/api/guru/quiz/"+createdQuiz+"/assign"&&r.request().method()==="POST");
 await tp.getByRole("button",{name:"Kirim ke 1 kelas"}).click();
 const sent=await sendResponse;assert.equal(sent.status(),200);
 const linked=(await sent.json()).assignments[0];assert.equal(linked.bookCode,book);
 assert.equal(sent.request().postDataJSON().dueDate,expected);
 assert.equal(linked.dueDate,expected);
 assert.equal((await db.quizAssignment.findUniqueOrThrow({where:{id:linked.id}})).dueDate.toISOString(),expected);
 const repeat=await tc.request.post(web+"/api/guru/quiz/"+createdQuiz+"/assign",{data:{groupIds:[group],bookCode:book,dueDate:date+"T09:00:00.000Z"}});
 assert.equal(repeat.status(),200);assert.equal((await repeat.json()).assignments[0].dueDate,expected);
 stage("Correct canonical deadline and unchanged existing mapping on replay");
 stage("Teacher reviewed original draft, explicitly published, then assigned exact QR");
 const pc=await context(),pp=await login(pc,pupil,"/b/"+book);
 await goto(pp,"/b/"+book);
 const link=pp.getByRole("link",{name:"Kerjakan tugas",exact:true});await link.waitFor();
 assert.equal(await link.getAttribute("href"),"/arena/tugas/"+linked.id+"/take");
 await pp.getByText(/Tenggat .*15\.00.*WIB/).waitFor();
 await viewport(pp,"exact-pupil-qr");
 const start=pp.waitForResponse(r=>r.url()===web+"/api/murid/quiz/"+linked.id&&r.request().method()==="POST"&&r.request().postDataJSON()?.action==="start");
 await link.click();const started=await start;assert.ok(started.ok());
 const submissionId=(await started.json()).submission.id;
 const active=await pc.request.get(web+"/api/murid/quiz/"+linked.id);assert.equal(active.status(),200);
 assert.ok(!JSON.stringify(await active.json()).includes("customAnswer"));
 await goto(pp,"/b/"+wrongCode);await pp.getByText(/Belum ada tugas aktif untuk kode ini di kelasmu/).waitFor();
 assert.equal(await pp.getByRole("link",{name:"Kerjakan tugas",exact:true}).count(),0);
 stage("Authenticated own pupil scans QR into real task, unrelated QR does not surface it");
 const oc=await context(),op=await login(oc,outsider,"/b/"+book);
 await goto(op,"/b/"+book);await op.getByText(/Belum ada tugas aktif untuk kode ini di kelasmu/).waitFor();
 assert.equal(await op.getByRole("link",{name:"Kerjakan tugas",exact:true}).count(),0);
 assert.equal((await oc.request.get(web+"/api/murid/quiz/"+linked.id)).status(),403);
 const submit=await pc.request.post(web+"/api/murid/quiz/"+linked.id,{data:{action:"submit",submissionId}});
 assert.equal(submit.status(),200);const submitted=await submit.json();
 const storedSubmission=await db.quizSubmission.findUniqueOrThrow({where:{id:submissionId}});
 const storedAnswers=await db.quizAnswer.findMany({where:{submissionId},orderBy:{id:"asc"}});
 const storedEvidence=await db.learningEvidence.findMany({where:{userId:pupil.id,activityId:submissionId},orderBy:{id:"asc"}});
 await db.quizAssignment.update({where:{id:linked.id},data:{dueDate:new Date(Date.now()-60000)}});
 await goto(pp,"/b/"+book);
 await pp.getByText(/Belum ada tugas aktif untuk kode ini di kelasmu/).waitFor();
 const expired=await pc.request.post(web+"/api/murid/quiz/"+linked.id,{data:{action:"start"}});
 assert.equal(expired.status(),403);
 const replay=await pc.request.post(web+"/api/murid/quiz/"+linked.id,{data:{action:"submit",submissionId}});
 assert.equal(replay.status(),200);const replayed=await replay.json();assert.equal(replayed.replayed,true);assert.equal(replayed.score,submitted.score);
 assert.deepEqual(await db.quizSubmission.findUniqueOrThrow({where:{id:submissionId}}),storedSubmission);
 assert.deepEqual(await db.quizAnswer.findMany({where:{submissionId},orderBy:{id:"asc"}}),storedAnswers);
 assert.deepEqual(await db.learningEvidence.findMany({where:{userId:pupil.id,activityId:submissionId},orderBy:{id:"asc"}}),storedEvidence);
 stage("Expired synthetic deadline removes task and rejects new start, committed submit replays without writes");
 await oc.close();await pc.close();await tc.close();
 stage("Nonmember cannot see or open exact assignment");
 console.log("Book classroom browser fixture PASS (mobile emulation, not physical Android)");
}finally{
 if(browser)await browser.close();
 if(next){next.kill("SIGTERM");await Promise.race([new Promise(resolve=>next.once("exit",resolve)),sleep(4000)]);if(next.exitCode===null)next.kill("SIGKILL")}
 await db.notifikasi.deleteMany({where:{userId:{in:users}}});
 await db.learningEvidence.deleteMany({where:{userId:{in:users}}});
 await db.nilai.deleteMany({where:{groupId:group}});
 await db.group.deleteMany({where:{id:group}});
 if(createdQuiz)await db.quiz.deleteMany({where:{id:createdQuiz}});
 await db.studentGuardianConsent.deleteMany({where:{studentAuthId:{in:ids}}});
 await db.user.deleteMany({where:{id:{in:users}}});
 for(const id of ids)await admin.auth.admin.deleteUser(id);
 await db.$disconnect();await new Promise(resolve=>proxy.close(resolve));
}
