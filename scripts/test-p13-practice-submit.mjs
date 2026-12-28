// Offline P13 practice-only route/component regression. No database, auth provider,
// file uploads, storage cleanup, reward system or email connection.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const routePath = "../app/api/murid/penugasan/[id]/submit/route.ts";
const pagePath = "../app/arena/tugas/[assignId]/kerjakan/page.tsx";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

function compile(source, dependencies = {}, globals = {}, filename = "fixture.ts") {
  const { outputText } = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, URL, console, ...globals,
    require(name) { assert.ok(Object.hasOwn(dependencies, name), "Unexpected import: "+name); return dependencies[name]; },
  });
  return exports;
}

const content = compile(read("../lib/penugasan-content.ts"));
const practiceState = compile(read("../lib/penugasan-praktik-state.ts"));
const syntheticContent = JSON.stringify({
  praktik: { petunjuk: "Contoh QA sintetis" },
  latihan: [{ soal: "Contoh latihan?", opsi: ["A","B"], jawaban: 1 }],
  kuis: [{ soal: "Contoh kuis?", opsi: ["A","B"], jawaban: 1 }],
});

function fixture({ kind = "PRAKTIK", member = true, signedIn = true, taskExists = true, submission = null } = {}) {
  const effects = [];
  let reads = 0;
  const task = {
    id: "task-qa", jenis: kind, judul: "QA", groupId: "class-qa",
    unit: { content: syntheticContent, xpReward: 50, coinReward: 10 },
    group: { members: member ? [{ id: "member-qa" }] : [] },
    submissions: submission ? [submission] : [],
  };
  const db = {
    penugasan: { findUnique: async ({ where, include }) => {
      reads++;
      assert.equal(where.id, task.id);
      assert.equal(include.group.include.members.where.userId, "pupil-qa");
      assert.equal(include.submissions.where.userId, "pupil-qa");
      assert.equal(include.submissions.select.praktikDinilai, true);
      return taskExists ? task : null;
    } },
    penugasanSubmission: { upsert: async value => effects.push(["submission",value]) },
    user: { update: async value => effects.push(["coins",value]) },
  };
  const { POST } = compile(read(routePath), {
    "next/server": { NextResponse: { json: (body, init={}) => Response.json(body,init) } },
    "@/lib/db": { db },
    "@/lib/supabase/server": { getUser: async () => signedIn ? { id:"pupil-qa", role:"MURID" } : null },
    "@/lib/penugasan-content": content,
    "@/lib/penugasan-praktik-state": practiceState,
    "@/lib/penilaian/upsert-nilai": { upsertNilaiOtomatis: async value => effects.push(["rekap",value]) },
    "@/lib/award-xp": { awardXp: async (...value) => effects.push(["xp",value]) },
  });
  async function submit(answers = {}) {
    return POST(new Request("http://localhost/qa", {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ answers }),
    }), { params:Promise.resolve({ id:task.id }) });
  }
  return { submit, effects, get reads(){return reads;} };
}

for (const [label, submission] of [
  ["missing submission",null],
  ["no attachment",{status:"IN_PROGRESS",praktikUrl:null,praktikDinilai:false}],
  ["invalid legacy URL",{status:"COMPLETED",score:100,praktikUrl:"javascript:invalid",praktikDinilai:false}],
  ["legacy 100 with no work",{status:"COMPLETED",score:100,praktikUrl:null,praktikDinilai:false}],
]) {
  test("practice-only "+label+" does not complete or award",async()=>{
    const f=fixture({submission});
    const response=await f.submit();
    assert.equal(response.status,409);
    assert.equal((await response.json()).code,"PRAKTIK_REQUIRED");
    assert.equal(f.effects.length,0);
  });
}

for (const [label, submission] of [
  ["new attachment",{status:"IN_PROGRESS",praktikUrl:"https://example.invalid/qa",praktikDinilai:false}],
  ["legacy 100 with attachment",{status:"COMPLETED",score:100,praktikUrl:"https://example.invalid/qa",praktikDinilai:false}],
]) {
  test("practice-only "+label+" returns pending and no numeric auto grade or side effect",async()=>{
    const f=fixture({submission});
    for(let i=0;i<2;i++){
      const r=await f.submit();
      assert.equal(r.status,200);
      const {data}=await r.json();
      assert.equal(data.score,null);
      assert.equal(data.praktikStatus,"MENUNGGU_NILAI");
      assert.equal(data.total,0);
    }
    assert.equal(f.effects.length,0,"repeated readback does not write, reward or notify");
  });
}

test("manual offline 0 and feedback are authoritative, no forced upload or rewrite",async()=>{
  const f=fixture({submission:{status:"IN_PROGRESS",praktikUrl:null,praktikDinilai:true,praktikNilai:0,praktikCatatan:"QA feedback"}});
  const r=await f.submit();
  assert.equal(r.status,200);
  const {data}=await r.json();
  assert.equal(data.score,null);
  assert.equal(data.praktikStatus,"DINILAI");
  assert.equal(data.praktikNilai,0);
  assert.equal(data.praktikCatatan,"QA feedback");
  assert.equal(f.effects.length,0);
});

test("valid teacher grade with attachment also remains untouched",async()=>{
  const f=fixture({submission:{status:"IN_PROGRESS",praktikUrl:"https://example.invalid/qa",praktikDinilai:true,praktikNilai:80,praktikCatatan:"QA"}});
  const {data}=await (await f.submit()).json();
  assert.equal(data.praktikNilai,80);
  assert.equal(data.score,null);
  assert.equal(f.effects.length,0);
});

test("session/consent denial, unrelated member and missing assignment never write",async()=>{
  // Existing getUser returns null when session or linked consent is not valid.
  const noSession=fixture({signedIn:false});
  assert.equal((await noSession.submit()).status,401);
  assert.equal(noSession.reads,0);
  assert.equal(noSession.effects.length,0);
  for(const opts of [{member:false},{taskExists:false}]){
    const f=fixture(opts);
    assert.equal((await f.submit()).status,404);
    assert.equal(f.effects.length,0);
  }
});

for(const kind of ["LATIHAN","KUIS","MATERI"]){
  for(const [answer, expected] of [[1,100],[0,0]]){
    test(kind+" question grading still returns "+expected,async()=>{
      const f=fixture({kind});
      const key=kind==="KUIS"?"k0":"l0";
      const r=await f.submit({[key]:answer});
      assert.equal(r.status,200);
      const {data}=await r.json();
      assert.equal(data.score,expected);
      assert.equal(data.total,1);
      assert.equal(f.effects.length,4);
      assert.equal(f.effects[0][0],"submission");
      assert.equal(f.effects[0][1].create.score,expected);
      assert.equal(f.effects[1][0],"rekap");
      assert.equal(f.effects[1][1].skor,expected);
      assert.equal(f.effects[2][0],"xp");
      assert.equal(f.effects[3][0],"coins");
    });
  }
}

test("repeat completed quiz does not award again (existing behavior retained)",async()=>{
  const f=fixture({kind:"KUIS",submission:{status:"COMPLETED"}});
  assert.equal((await f.submit({k0:0})).status,200);
  assert.equal(f.effects.filter(e=>e[0]==="xp"||e[0]==="coins").length,0);
});

const pageSource=read(pagePath);
const callbackStart=pageSource.indexOf("  const submit = async () => {");
const callbackEnd=pageSource.indexOf("\n  const uploadPraktik",callbackStart);
assert.ok(callbackStart>=0&&callbackEnd>callbackStart);
const callback=pageSource.slice(callbackStart,callbackEnd);

function uiSubmit({ canFinish=true, serverResponse, kind="PRAKTIK", uploading=false }={}){
  const states=[],calls=[];
  const {submit}=compile(callback+"\nexport {submit};",{},{
    submitting:false,isPraktikOnly:kind==="PRAKTIK",isKuis:kind==="KUIS",practiceCanFinish:canFinish,
    uploading,sendingLink:false,assignId:"task-qa",answers:{},
    setSubmitting:x=>states.push(["submitting",x]),
    setError:x=>states.push(["error",x]),
    setResult:x=>states.push(["result",x]),
    setPhase:x=>states.push(["phase",x]),
    fetch:async (...args)=>{calls.push(args);return serverResponse();},
  });
  return {submit,states,calls};
}

test("actual UI callback blocks missing/uploading work before network",async()=>{
  for(const opts of [{canFinish:false},{uploading:true}]){
    const f=uiSubmit(opts);
    await f.submit();
    assert.equal(f.calls.length,0);
    assert.ok(f.states.some(s=>s[0]==="error"&&s[1]));
  }
});

test("actual UI callback accepts honest pending/manual zero, rejects stale fake numeric response",async()=>{
  for(const data of [
    {score:null,correct:0,total:0,praktikStatus:"MENUNGGU_NILAI"},
    {score:null,correct:0,total:0,praktikStatus:"DINILAI",praktikNilai:0,praktikCatatan:"QA"},
  ]){
    const f=uiSubmit({serverResponse:()=>Response.json({data})});
    await f.submit();
    assert.equal(f.calls.length,1);
    assert.equal(f.states.find(s=>s[0]==="result")[1].score,null);
    assert.equal(f.states.find(s=>s[0]==="phase")[1],"done");
    if(data.praktikStatus==="DINILAI")assert.equal(f.states.find(s=>s[0]==="result")[1].praktikNilai,0);
  }
  const bad=uiSubmit({serverResponse:()=>Response.json({data:{score:100,total:0,correct:0}})});
  await bad.submit();
  assert.ok(!bad.states.some(s=>s[0]==="result"||s[0]==="phase"));
  assert.ok(bad.states.some(s=>s[0]==="error"&&s[1]));
});

test("actual UI callback leaves error and no false success after failed practice readback",async()=>{
  const f=uiSubmit({serverResponse:()=>Response.json({error:"Kirim hasil praktik terlebih dahulu."},{status:409})});
  await f.submit();
  assert.ok(!f.states.some(s=>s[0]==="result"||s[0]==="phase"));
  assert.ok(f.states.some(s=>s[0]==="error"&&s[1]==="Kirim hasil praktik terlebih dahulu."));
});

const blockStart=pageSource.indexOf("{result.praktikStatus ? (");
const blockEnd=pageSource.indexOf('<div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-6">',blockStart);
assert.ok(blockStart>=0&&blockEnd>blockStart);
const resultBlock=pageSource.slice(blockStart,blockEnd);
function renderResult(result){
  const jsx=(type,props)=>({type,props});
  const {render}=compile("export const render=()=> <>"+resultBlock+"</>;",{
    "react/jsx-runtime":{jsx,jsxs:jsx,Fragment:"fragment"}
  },{result,isKuis:false,hasPraktik:true,data:{submission:null}},"fixture.tsx");
  const texts=[];
  function walk(value){
    if(typeof value==="string"||typeof value==="number")texts.push(String(value));
    else if(Array.isArray(value))value.forEach(walk);
    else if(value?.props)walk(value.props.children);
  }
  walk(render());
  return texts.join(" ");
}
test("rendered pending practice branch never invents number/auto-Rekap",()=>{
  const text=renderResult({score:null,correct:0,total:0,praktikStatus:"MENUNGGU_NILAI"});
  assert.ok(text.includes("Hasil praktik terkirim")&&text.includes("Menunggu penilaian guru"));
  assert.ok(!text.includes("100")&&!text.includes("otomatis masuk ke rekap guru"));
});
test("rendered teacher feedback includes actual zero and no auto-Rekap claim",()=>{
  const text=renderResult({score:null,correct:0,total:0,praktikStatus:"DINILAI",praktikNilai:0,praktikCatatan:"QA feedback"});
  assert.ok(text.includes("Nilai dari guru")&&text.includes("0")&&text.includes("QA feedback"));
  assert.ok(!text.includes("otomatis masuk ke rekap guru"));
});

const listPath="../app/api/murid/penugasan/route.ts";
function listFixture({kind="PRAKTIK",submission=null,member=true,signedIn=true,taskExists=true}={}){
  const effects=[];let reads=0;
  const task={
    id:"task-qa",jenis:kind,judul:"QA",groupId:"class-qa",
    unit:{id:"unit-qa",title:"QA",xpReward:50,coinReward:10},
    group:{name:"Class QA",grade:"VII",members:member?[{id:"membership"}]:[]},
    submissions:submission?[{id:"sub-qa",...submission}]:[],
  };
  const db={
    groupMember:{findMany:async({where})=>{
      reads++;assert.equal(where.userId,"pupil-qa");return member?[{groupId:task.groupId}]:[];
    }},
    penugasan:{
      findMany:async({where,include})=>{
        reads++;assert.equal(where.groupId.in[0],task.groupId);
        assert.equal(include.submissions.where.userId,"pupil-qa");return taskExists?[task]:[];
      },
      findUnique:async({where,include})=>{
        reads++;assert.equal(where.id,task.id);
        assert.equal(include.group.include.members.where.userId,"pupil-qa");
        assert.equal(include.submissions.where.userId,"pupil-qa");return taskExists?task:null;
      },
    },
    penugasanSubmission:{upsert:async value=>{
      effects.push(value);
      return {id:"sub-qa",...(submission||{}),...(submission?value.update:value.create)};
    }},
  };
  const {GET,PATCH}=compile(read(listPath),{
    "next/server":{NextResponse:{json:(body,init={})=>Response.json(body,init)}},
    "@/lib/db":{db},"@/lib/supabase/server":{getUser:async()=>signedIn?{id:"pupil-qa"}:null},
    "@/lib/penugasan-praktik-state":practiceState,
  });
  return {get:()=>GET(),patch:(status)=>PATCH(new Request("http://localhost/qa",{
    method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({penugasanId:task.id,status})
  })),rawPatch:body=>PATCH(new Request("http://localhost/qa",{method:"PATCH",headers:{"Content-Type":"application/json"},body})),effects,get reads(){return reads;}};
}
const noWork={status:"COMPLETED",score:100,praktikUrl:null,praktikDinilai:false};
const pendingWork={status:"COMPLETED",score:100,praktikUrl:"https://example.invalid/qa",praktikDinilai:false};
const offlineZero={status:"IN_PROGRESS",score:100,praktikUrl:null,praktikDinilai:true,praktikNilai:0,praktikCatatan:"QA feedback"};

for(const [name,submission,status,score,praktikStatus] of [
  ["legacy fake100 no work",noWork,"ASSIGNED",null,"BELUM_KIRIM"],
  ["legacy fake100 attached",pendingWork,"IN_PROGRESS",null,"MENUNGGU_NILAI"],
  ["offline real zero",offlineZero,"COMPLETED",0,"DINILAI"],
]){
  test("practice list "+name+" normalizes readback, never writes or advertises reward",async()=>{
    const f=listFixture({submission});
    const r=await f.get();
    assert.equal(r.status,200);
    const {data}=await r.json();
    const task=data[0];
    assert.equal(task.jenis,"PRAKTIK");
    assert.equal(task.xpReward,0);assert.equal(task.coinReward,0);
    assert.equal(task.submission.status,status);
    assert.equal(task.submission.score,score);
    assert.equal(task.submission.praktikStatus,praktikStatus);
    assert.equal(task.submission.hasFeedback,praktikStatus==="DINILAI");
    assert.ok(!("praktikUrl" in task.submission)&&!("praktikCatatan" in task.submission),"list exposes feedback availability, not raw attachment/note");
    assert.equal(f.effects.length,0);
  });
}
test("unstarted practice list remains available with no promised rewards",async()=>{
  const f=listFixture();
  const {data}=await (await f.get()).json();
  assert.equal(data[0].submission,null);
  assert.equal(data[0].xpReward,0);assert.equal(data[0].coinReward,0);
  assert.equal(f.effects.length,0);
});
test("list preserves actual existing question-task status/score/reward",async()=>{
  for(const kind of ["LATIHAN","KUIS","MATERI"]){
    const f=listFixture({kind,submission:{status:"COMPLETED",score:0}});
    const {data}=await (await f.get()).json();
    assert.equal(data[0].jenis,kind);
    assert.equal(data[0].submission.score,0);
    assert.equal(data[0].submission.status,"COMPLETED");
    assert.equal(data[0].xpReward,50);assert.equal(data[0].coinReward,10);
    assert.equal(f.effects.length,0);
  }
});
test("list membership/session boundaries still deny unrelated reads",async()=>{
  const f=listFixture({member:false});
  assert.equal((await (await f.get()).json()).data.length,0);
  assert.equal(f.reads,1);
  const g=listFixture({signedIn:false});
  assert.equal((await g.get()).status,401);
  assert.equal(g.reads,0);
});
test("direct PATCH practice COMPLETED without valid attachment or grade rejects without write",async()=>{
  for(const submission of [null,noWork,{...noWork,praktikUrl:"javascript:bad"},{...noWork,praktikDinilai:true,praktikNilai:null}]){
    const f=listFixture({submission});
    assert.equal((await f.patch("COMPLETED")).status,409);
    assert.equal(f.effects.length,0);
  }
});
test("direct PATCH completed/started on pending or graded practice is readback only",async()=>{
  for(const [submission,score,expected] of [[pendingWork,null,"MENUNGGU_NILAI"],[offlineZero,0,"DINILAI"]]){
    const f=listFixture({submission});
    for(const status of ["COMPLETED","IN_PROGRESS","STARTED"]){
      const response=await f.patch(status);
      assert.equal(response.status,200);
      const {data}=await response.json();
      assert.equal(data.score,score);
      assert.equal(data.praktikStatus,expected);
      assert.equal(data.status,expected==="DINILAI"?"COMPLETED":"IN_PROGRESS");
    }
    assert.equal(f.effects.length,0);
  }
});
test("valid practice IN_PROGRESS/STARTED continues to write start, not grade or complete",async()=>{
  for(const status of ["IN_PROGRESS","STARTED"]){
    const f=listFixture();
    const r=await f.patch(status);
    assert.equal(r.status,200);
    assert.equal((await r.json()).data.praktikStatus,"BELUM_KIRIM");
    assert.equal(f.effects.length,1);
    assert.equal(f.effects[0].create.status,status);
    assert.ok(!("score" in f.effects[0].create));
    assert.equal(f.effects[0].create.completedAt,undefined);
  }
});
test("malformed/arbitrary practice status, foreign member and consent/session must not mutate",async()=>{
  const f=listFixture();
  for(const raw of ["{", "null", JSON.stringify({penugasanId:"task-qa",status:42}),JSON.stringify({penugasanId:"task-qa",status:"GRADED"})]){
    assert.equal((await f.rawPatch(raw)).status,400);
    assert.equal(f.effects.length,0);
  }
  const foreign=listFixture({member:false});
  assert.equal((await foreign.patch("IN_PROGRESS")).status,404);assert.equal(foreign.effects.length,0);
  const denied=listFixture({signedIn:false});
  assert.equal((await denied.patch("IN_PROGRESS")).status,401);assert.equal(denied.reads,0);
});
test("existing non-practice PATCH STARTED/COMPLETED flow retained",async()=>{
  for(const kind of ["MATERI","LATIHAN","KUIS"]){
    for(const status of ["STARTED","IN_PROGRESS","COMPLETED"]){
      const f=listFixture({kind});
      assert.equal((await f.patch(status)).status,200);
      assert.equal(f.effects.length,1);
      assert.equal(f.effects[0].create.status,status);
      assert.equal(Boolean(f.effects[0].create.completedAt),status==="COMPLETED");
    }
  }
});

const listSource=read("../app/arena/tugas/page.tsx");
const listFunctions=listSource.slice(listSource.indexOf("function bookTab"),listSource.indexOf("const dateFormat"));
const {bookTab,bookPracticeLabel}=compile(listFunctions+"\nexport { bookTab, bookPracticeLabel };");
test("actual list UI tab/label distinguishes legacy fake100, pending and manual0",()=>{
  const legacy={jenis:"PRAKTIK",submission:{status:"COMPLETED",score:100}};
  assert.equal(bookTab(legacy),"available");
  assert.equal(bookPracticeLabel(legacy),"Belum dikirim");
  const pending={jenis:"PRAKTIK",submission:{status:"IN_PROGRESS",score:null,praktikStatus:"MENUNGGU_NILAI"}};
  assert.equal(bookTab(pending),"inProgress");assert.equal(bookPracticeLabel(pending),"Menunggu penilaian");
  const graded={jenis:"PRAKTIK",submission:{status:"COMPLETED",score:0,praktikStatus:"DINILAI",hasFeedback:true}};
  assert.equal(bookTab(graded),"completed");assert.equal(bookPracticeLabel(graded),"Nilai 0 · Catatan guru");
  assert.equal(bookTab({jenis:"MATERI",submission:{status:"COMPLETED",score:0}}),"completed");
  assert.equal(bookPracticeLabel({jenis:"MATERI"}),null);
});

const footerStart=listSource.indexOf("{practiceLabel ? (");
const footerEnd=listSource.indexOf('<span className="inline-flex items-center ml-auto gap-1">',footerStart);
assert.ok(footerStart>=0&&footerEnd>footerStart);
function renderListFooter(task){
  const jsx=(type,props)=>({type,props});
  const {render}=compile("export const render=()=> <>"+listSource.slice(footerStart,footerEnd)+"</>;",{
    "react/jsx-runtime":{jsx,jsxs:jsx,Fragment:"fragment"},
  },{p:task,practiceLabel:bookPracticeLabel(task),tab:bookTab(task),a:null,score:task.submission?.score,Clock:"clock",CheckCircle:"check"},"fixture.tsx");
  const texts=[];function walk(value){
    if(typeof value==="string"||typeof value==="number")texts.push(String(value));
    else if(Array.isArray(value))value.forEach(walk);
    else if(value?.props)walk(value.props.children);
  }walk(render());return texts.join(" ");
}
test("rendered practice list never advertises XP/Koin or fake100 even if legacy data supplies rewards",()=>{
  const unstarted=renderListFooter({jenis:"PRAKTIK",xpReward:50,coinReward:10,submission:{status:"COMPLETED",score:100}});
  assert.ok(unstarted.includes("Belum dikirim")&&!/100|XP|Koin/.test(unstarted));
  const pending=renderListFooter({jenis:"PRAKTIK",xpReward:50,coinReward:10,submission:{status:"IN_PROGRESS",score:null,praktikStatus:"MENUNGGU_NILAI"}});
  assert.ok(pending.includes("Menunggu penilaian")&&!/XP|Koin/.test(pending));
  const graded=renderListFooter({jenis:"PRAKTIK",submission:{status:"COMPLETED",score:0,praktikStatus:"DINILAI",hasFeedback:true}});
  assert.ok(graded.includes("Nilai 0")&&graded.includes("Catatan guru"));
  const normal=renderListFooter({jenis:"LATIHAN",xpReward:50,coinReward:10,submission:null});
  assert.ok(normal.includes("50 XP")&&normal.includes("10 Koin"));
});
