// Offline route regression: node --test scripts/test-p12-practice-grade.mjs
// Transpile the actual handler, injecting only in-memory dependencies.
// Unknown imports fail closed; never initialize Supabase, Prisma, or a network client.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";

function load(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), "Unexpected import: " + name);
      return dependencies[name];
    },
    console,
  });
  return exports;
}

function fixture({ role = "GURU", owner = true, founder = false } = {}) {
  const writes = [];
  let grade = null;
  let rows = [];
  let mode = "normal";
  let beforeLock = null;
  const user = { id: owner ? "teacher-a" : "teacher-b", role, isFounder: founder };
  const assignment = { id: "task-a", groupId: "class-a", judul: "QA", group: { teacherId: "teacher-a" } };
  const db = {
    penugasan: { findUnique: async ({ where }) => where.id === assignment.id ? assignment : null },
    groupMember: { findFirst: async ({ where, select }) => {
      assert.equal(select.id, true);
      assert.equal(where.groupId, "class-a");
      return where.userId === "pupil-a" ? { id: "membership-a" } : null;
    } },
    penugasanSubmission: { findUnique: async()=>grade, upsert: async (data) => { grade={...data.update}; writes.push(["submission", data]); } },
    nilai: { findMany: async()=>rows.filter(row=>row.sumberType==="PENUGASAN") },
    $queryRaw: async()=>grade?[grade]:[],
    $transaction: async (fn)=>{if(beforeLock){const hook=beforeLock;beforeLock=null;await hook();}return fn(db);},
    notifikasi: { create: async (data) => writes.push(["notification", data]) },
  };
  const teacherModule = load("../lib/teacher/students.ts", { "@/lib/db": { db } });
  const upsertNilaiOtomatis=async (data)=>{
    writes.push(["rekap",data]);
    if(mode==="throw") throw Error("synthetic projection failed");
    if(mode==="return_error") return {status:"error"};
    if(mode==="no_readback") return {status:"created"};
    const row={userId:data.userId,groupId:data.groupId,skor:data.skor,keterangan:data.keterangan,sumberType:"PENUGASAN",kategori:{groupId:data.groupId,nama:"Praktik"}};
    rows=rows.filter(r=>r.sumberType!=="PENUGASAN").concat(row);
    return {status:"updated"};
  };
  const sync = load("../lib/penilaian/praktik-sync.ts", {"@/lib/db":{db},"@/lib/penilaian/upsert-nilai":{upsertNilaiOtomatis}});
  const { POST } = load("../app/api/guru/penugasan/[id]/nilai-praktik/route.ts", {
    "next/server": { NextResponse: { json: (body, init = {}) => ({ body, status: init.status ?? 200 }) } },
    "@/lib/db": { db },
    "@/lib/supabase/server": { getUser: async () => user },
    "@/lib/penilaian/praktik-sync": sync,
    "@/lib/teacher/students": teacherModule,
  });
  async function submit(body, id = "task-a") {
    return POST({ json: async () => body }, { params: Promise.resolve({ id }) });
  }
  return { submit, writes, getGrade:()=>grade, setGrade:g=>{grade=g;}, sync, getRows:()=>rows, setRows:r=>rows=r, setMode:m=>mode=m, beforeLock:fn=>beforeLock=fn };
}

for (const [label, body, options, status] of [
  ["out-of-class", { userId: "pupil-b", nilai: 80 }, {}, 404],
  ["removed member", { userId: "removed-member", nilai: 80 }, {}, 404],
  ["non-owner teacher", { userId: "pupil-a", nilai: 80 }, { owner: false }, 403],
  ["outside class even as admin", { userId: "pupil-b", nilai: 80 }, { role: "ADMIN", owner: false }, 404],
  ["outside class even as founder", { userId: "pupil-b", nilai: 80 }, { founder: true, owner: false }, 404],
  ["learner role rejected", { userId: "pupil-a", nilai: 80 }, { role: "MURID" }, 401],
  ["null body", null, {}, 400],
  ["missing score", { userId: "pupil-a" }, {}, 400],
  ["missing user", { nilai: 80 }, {}, 400],
  ...[null, "", " ", false, true, [], {}, -1, 101, Infinity, "Infinity", "0x10", "NaN"].map((nilai, i) =>
    ["invalid score #" + i, { userId: "pupil-a", nilai }, {}, 400]),
]) {
  test(label + ": no submission, notification, or rekap", async () => {
    const { submit, writes } = fixture(options);
    assert.equal((await submit(body)).status, status);
    assert.equal(writes.length, 0);
  });
}

for (const [nilai, expected, options] of [
  [0, 0, {}], ["0", 0, {}], [87.4, 87, {}], [100, 100, {}],
  [92, 92, { role: "ADMIN", owner: false }],
]) {
  test("valid enrolled manual grade " + JSON.stringify(nilai), async () => {
    const { submit, writes } = fixture(options);
    const result = await submit({ userId: "pupil-a", nilai });
    assert.equal(result.status, 200);
    assert.equal(result.body.data.nilai, expected);
    assert.equal(writes.length, 3);
    assert.equal(writes[0][0], "submission");
    assert.equal(writes[0][1].create.praktikNilai, expected);
    assert.equal(writes[0][1].update.praktikNilai, expected);
    assert.equal(writes[0][1].create.status, "IN_PROGRESS"); // Preserve offline/manual grading.
    assert.equal(writes[1][0], "notification");
    assert.equal(writes[1][1].data.userId, "pupil-a");
    assert.equal(writes[2][0], "rekap");
    assert.equal(writes[2][1].skor, expected);
    assert.equal(writes[2][1].groupId, "class-a");
  });
}

for (const mode of ["throw","return_error","no_readback"]) {
  test("P13 saved but sync pending after "+mode, async()=>{
    const t=fixture();t.setMode(mode);
    const saved=await t.submit({userId:"pupil-a",nilai:0,catatan:"zero"});
    assert.equal(saved.status,202);assert.equal(saved.body.status,"saved_sync_pending");assert.equal(t.getGrade().praktikNilai,0);
    assert.equal(t.writes.filter(x=>x[0]==="notification").length,1);
    t.setMode("normal");
    const repair=await t.submit({userId:"pupil-a",syncOnly:true});
    assert.equal(repair.status,200);assert.equal(repair.body.data.nilai,0);assert.equal(repair.body.data.catatan,"zero");
    assert.equal(t.writes.filter(x=>x[0]==="submission").length,1);
    assert.equal(t.writes.filter(x=>x[0]==="notification").length,1);
    assert.equal(t.getRows()[0].skor,0);
    const sequential=await t.submit({userId:"pupil-a",nilai:0,catatan:"zero"});
    assert.equal(sequential.status,200);assert.equal(t.writes.length,4);
  });
}
test("P13 sync-only cannot inject grade/note or access unrelated pupil",async()=>{
  const t=fixture();
  assert.equal((await t.submit({userId:"pupil-a",syncOnly:true})).status,409);
  assert.equal((await t.submit({userId:"pupil-a",syncOnly:true,nilai:90})).status,400);
  assert.equal((await t.submit({userId:"pupil-b",syncOnly:true})).status,404);
  assert.equal(t.writes.length,0);
});
test("P13 duplicates and wrong group are conflict; manual 97 is untouched",async()=>{
  const t=fixture();
  const manual={userId:"pupil-a",groupId:"class-a",skor:97,sumberType:"MANUAL",kategori:{groupId:"class-a",nama:"Praktik"}};
  t.setRows([manual]);
  await t.submit({userId:"pupil-a",nilai:0});
  assert.equal(t.getRows()[0].skor,97);assert.equal(t.getRows()[1].skor,0);
  t.setRows([...t.getRows(),{...t.getRows()[1]}]);
  let r=await t.submit({userId:"pupil-a",syncOnly:true});assert.equal(r.status,202);assert.equal(r.body.data.rekap,"conflict");
  t.setRows([manual,{...t.getRows()[1],groupId:"wrong-class"}]);
  r=await t.submit({userId:"pupil-a",syncOnly:true});assert.equal(r.status,202);assert.equal(r.body.data.rekap,"conflict");
  assert.equal(t.getRows()[0].skor,97);assert.equal(t.writes.filter(x=>x[0]==="rekap").length,1);
});
test("P13 delayed older 40 after newer 85 canonical: stale projection rejected",async()=>{
  const t=fixture();
  t.beforeLock(async()=>{
    const newer=await t.submit({userId:"pupil-a",nilai:85,catatan:"newer"});
    assert.equal(newer.status,200);
  });
  const delayed=await t.submit({userId:"pupil-a",nilai:40,catatan:"older"});
  assert.equal(delayed.status,409);assert.equal(delayed.body.status,"superseded");assert.equal(delayed.body.success,false);
  assert.equal(delayed.body.data.nilai,85);
  assert.equal(t.getGrade().praktikNilai,85);
  assert.equal(t.getRows()[0].skor,85);
  assert.equal(t.writes.filter(x=>x[0]==="rekap").length,1);
});

test("P13 client parses 0 and pending only for intended pupil; unknown result requires readback",()=>{
  const {parsePraktikSave,rekapMessage}=load("../lib/penilaian/praktik-review.ts",{});
  const pending={success:true,status:"saved_sync_pending",data:{userId:"pupil-a",nilai:0,catatan:null,dinilai:true,rekap:"pending"}};
  assert.equal(parsePraktikSave(pending,"pupil-a").nilai,0);
  assert.equal(parsePraktikSave(pending,"pupil-b"),null);
  assert.equal(parsePraktikSave({...pending,status:"saved_synced"},"pupil-a"),null);
  assert.equal(parsePraktikSave({...pending,data:{...pending.data,nilai:null}},"pupil-a"),null);
  assert.match(rekapMessage("conflict"),/bertentangan/);
});

test("P13 same numeric score but different note and concurrent sync repair are superseded",async()=>{
  const t=fixture();
  const first=await t.submit({userId:"pupil-a",nilai:0,catatan:"first"});
  assert.equal(first.status,200);
  t.beforeLock(async()=>assert.equal((await t.submit({userId:"pupil-a",nilai:0,catatan:"new note"})).status,200));
  const repair=await t.submit({userId:"pupil-a",syncOnly:true});
  assert.equal(repair.status,409);assert.equal(repair.body.status,"superseded");assert.equal(repair.body.success,false);
  assert.equal(repair.body.data.nilai,0);assert.equal(repair.body.data.catatan,"new note");
  assert.equal(t.getGrade().praktikCatatan,"new note");
  assert.equal(t.writes.filter(x=>x[0]==="notification").length,2);
  t.beforeLock(async()=>assert.equal((await t.submit({userId:"pupil-a",nilai:0,catatan:"third note"})).status,200));
  const stale=await t.submit({userId:"pupil-a",nilai:0,catatan:"second note"});
  assert.equal(stale.status,409);assert.equal(stale.body.status,"superseded");assert.equal(stale.body.data.catatan,"third note");
});
test("P13 explicit concurrent marker and mismatched success cannot become this teacher's saved grade",()=>{
 const {praktikSaveSuperseded,parsePraktikSave}=load("../lib/penilaian/praktik-review.ts",{});
 const expected={nilai:40,catatan:"older"};
 const conflict={success:false,status:"superseded",data:{userId:"pupil-a",nilai:85,catatan:"newer"}};
 assert.equal(praktikSaveSuperseded(conflict,"pupil-a",expected),true);
 assert.equal(praktikSaveSuperseded(conflict,"pupil-b",expected),false);
 assert.equal(parsePraktikSave(conflict,"pupil-a"),null);
 const valid={success:true,status:"saved_synced",data:{userId:"pupil-a",nilai:85,catatan:"newer",dinilai:true,rekap:"synced"}};
 assert.equal(praktikSaveSuperseded(valid,"pupil-a",expected),true);
 assert.equal(praktikSaveSuperseded(valid,"pupil-a",{nilai:85,catatan:" newer "}),false);
 assert.equal(praktikSaveSuperseded(valid,"pupil-a",{nilai:85,catatan:"other"}),true);
});

test("invalid legacy canonical grade cannot trigger repair projection or clamping",async()=>{
 for(const nilai of [-1,101,null,NaN,Infinity,0.5]){
   const t=fixture();
   const malformed={praktikNilai:nilai,praktikDinilai:true,praktikCatatan:"invalid legacy"};
   t.setGrade(malformed);
   const r=await t.submit({userId:"pupil-a",syncOnly:true});
   assert.equal(r.status,409);
   assert.equal(t.writes.length,0,"no grade, notice or projection writes");
   assert.equal(await t.sync.syncPraktikRekap({id:"task-a",groupId:"class-a",judul:"QA"},"pupil-a",malformed),"pending");
   assert.equal(t.writes.length,0);
   assert.equal(t.sync.statusPraktikRekap([],{id:"task-a",groupId:"class-a",judul:"QA"},"pupil-a",malformed),null);
 }
 const valid=fixture();valid.setGrade({praktikNilai:0,praktikDinilai:true,praktikCatatan:null});
 assert.equal((await valid.submit({userId:"pupil-a",syncOnly:true})).status,200);
 assert.equal(valid.getRows()[0].skor,0);
 assert.equal(valid.writes.filter(x=>x[0]==="submission"||x[0]==="notification").length,0);
});

test("P13 decimal review 40.5 is rounded to 41 without false supersession",async()=>{
 const {normalizePraktikInput,praktikSaveSuperseded,parsePraktikSave}=load("../lib/penilaian/praktik-review.ts",{});
 for(const bad of [""," ","-1","101","NaN","Infinity"])assert.equal(normalizePraktikInput(bad),null);
 assert.equal(normalizePraktikInput("0").rounded,0);
 const requested=normalizePraktikInput("40.5");
 assert.equal(requested.raw,40.5);assert.equal(requested.rounded,41);
 const t=fixture();
 const saved=await t.submit({userId:"pupil-a",nilai:requested.raw,catatan:" decimal "});
 assert.equal(saved.status,200);assert.equal(saved.body.data.nilai,41);
 assert.equal(praktikSaveSuperseded(saved.body,"pupil-a",{nilai:requested.rounded,catatan:"decimal"}),false);
 assert.equal(parsePraktikSave(saved.body,"pupil-a").nilai,41);
 const ui=readFileSync(new URL("../components/kelas/SubmissionReview.tsx",import.meta.url),"utf8");
 assert.match(ui,/nilai:requested.raw,catatan:catatan.trim\(\)/);
 assert.match(ui,/praktikSaveSuperseded\(json,id,\{nilai:requested.rounded/);
});
