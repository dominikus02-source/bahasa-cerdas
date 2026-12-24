// P13.2 two-independent-client PostgreSQL integration. Disposable smoke DB only.
// CI: BC_P13_PRAKTIK_RACE_TEST=1 node scripts/test-p13-praktik-race-db.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setTimeout as delay } from "node:timers/promises";
import ts from "typescript";

const EXPECTED_URL="postgresql://smoke:smoke@localhost:5432/smoke";
assert.equal(process.env.BC_P13_PRAKTIK_RACE_TEST,"1","Explicit synthetic QA opt-in required");
assert.equal(process.env.DATABASE_URL,EXPECTED_URL,"Disposable smoke DB only");
assert.equal(process.env.DIRECT_URL,EXPECTED_URL,"Disposable smoke DB only");
assert.ok(!process.env.DATABASE_URL_POOLED,"No pooled/other DB allowed");

const require=createRequire(import.meta.url);
const { PrismaClient }=require("@prisma/client");
const { NextResponse }=require("next/server");
const A=new PrismaClient({datasourceUrl:EXPECTED_URL});
const B=new PrismaClient({datasourceUrl:EXPECTED_URL});
const qa="p13-praktik-race-"+randomUUID();
const teacher=qa+"-teacher", pupil=qa+"-pupil", outsider=qa+"-outsider";
const groupId=qa+"-group", assignmentId=qa+"-assignment", levelId=qa+"-level", unitId=qa+"-unit";
const categoryId=qa+"-category", manualId=qa+"-manual";
const sourceId=assignmentId+":praktik";
const identity={id:teacher,role:"GURU",isFounder:false};
const pending=[];
const releases=[];
const deferred=()=>{
  let resolve,reject;
  const promise=new Promise((a,b)=>{resolve=a;reject=b;});
  return {promise,resolve,reject};
};
async function bounded(p,label,ms=8000) {
  let timer;
  try { return await Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Timeout: "+label)),ms);})]); }
  finally { clearTimeout(timer); }
}
function load(path,dependencies) {
  const source=readFileSync(new URL(path,import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  runInNewContext(outputText,{exports,console,URL,require(name){
    assert.ok(Object.hasOwn(dependencies,name),"Unexpected import: "+name);
    return dependencies[name];
  }});
  return exports;
}
function routeFor(client,hooks={}) {
  // No transaction simulation: delegate to a real Prisma transaction. Hooks
  // only establish deterministic request scheduling and inspect backend PID.
  const db=new Proxy(client,{
    get(target,key){
      if(key==="$transaction") return async(fn,opts)=>{
        if(hooks.beforeProjection) await hooks.beforeProjection();
        return target.$transaction(async(tx)=>{
          if(hooks.onProjectionTransaction) {
            const [pid]=await tx.$queryRaw`SELECT pg_backend_pid()::int AS pid`;
            hooks.onProjectionTransaction(pid.pid);
          }
          return fn(tx);
        },opts);
      };
      const value=Reflect.get(target,key,target);
      return typeof value==="function"?value.bind(target):value;
    },
  });
  const deps={"next/server":{NextResponse},"@/lib/db":{db},"@/lib/supabase/server":{getUser:async()=>identity}};
  deps["@/lib/teacher/students"]=load("../lib/teacher/students.ts",deps);
  const realUpsert=load("../lib/penilaian/upsert-nilai.ts",deps);
  deps["@/lib/penilaian/upsert-nilai"]={...realUpsert,upsertNilaiOtomatis:async(args,tx)=>{
    assert.ok(tx,"Projection helper must receive the same lock transaction");
    if(hooks.beforeUpsert) await hooks.beforeUpsert(args);
    if(hooks.returnError) return {status:"error",error:"Synthetic returned error"};
    return realUpsert.upsertNilaiOtomatis(args,tx);
  }};
  deps["@/lib/penugasan-praktik-state"]=load("../lib/penugasan-praktik-state.ts",{});
  deps["@/lib/penilaian/praktik-sync"]=load("../lib/penilaian/praktik-sync.ts",deps);
  const {POST}=load("../app/api/guru/penugasan/[id]/nilai-praktik/route.ts",deps);
  const {GET}=load("../app/api/guru/penugasan/[id]/route.ts",deps);
  const params={params:Promise.resolve({id:assignmentId})};
  return {
    submit:async(data)=>{
      const response=await POST(new Request("http://localhost/qa",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
      }),params);
      return {status:response.status,body:await response.json()};
    },
    get:async()=>{
      const response=await GET(new Request("http://localhost/qa"),params);
      assert.equal(response.status,200);
      return (await response.json()).data;
    },
  };
}
const grade=()=>A.penugasanSubmission.findUniqueOrThrow({where:{penugasanId_userId:{penugasanId:assignmentId,userId:pupil}}});
const autos=()=>A.nilai.findMany({where:{userId:pupil,sumberType:"PENUGASAN",sumberId:sourceId}});
const notices=()=>A.notifikasi.count({where:{userId:pupil}});
async function checkProjection(expected) {
  const rows=await autos();
  assert.equal(rows.length,1,"One automatic source row expected");
  assert.equal(rows[0].skor,expected);
  assert.equal(rows[0].groupId,groupId);
  assert.equal(rows[0].kategoriId,categoryId);
  assert.equal((await A.nilai.findUniqueOrThrow({where:{id:manualId}})).skor,97,"Manual row changed");
}
async function checkLockWait(pid) {
  const until=Date.now()+4000;
  while(Date.now()<until) {
    const [activity]=await A.$queryRaw`SELECT wait_event_type FROM pg_stat_activity WHERE pid=${pid}`;
    if(activity?.wait_event_type==="Lock") return;
    await delay(25);
  }
  throw Error("PostgreSQL did not report the second transaction waiting on a row lock");
}

try {
  // Commit invented records so A and B can see the same canonical row.
  await A.$transaction(async(db)=>{
    await db.user.createMany({data:[[teacher,"GURU"],[pupil,"MURID"],[outsider,"MURID"]].map(([id,role])=>({
      id,role,fullName:"Synthetic P13 QA",supabaseId:id,email:id+"@example.invalid",
    }))});
    await db.group.create({data:{id:groupId,teacherId:teacher,name:"Synthetic QA",grade:"4",accessCode:qa}});
    await db.groupMember.create({data:{groupId,userId:pupil}});
    await db.learningLevel.create({data:{id:levelId,type:qa,level:1,title:"Synthetic QA",order:1}});
    await db.learningUnit.create({data:{id:unitId,levelId,title:"Synthetic QA",order:1}});
    await db.penugasan.create({data:{id:assignmentId,unitId,groupId,teacherId:teacher,judul:"Synthetic QA",jenis:"PRAKTIK"}});
    await db.nilaiKategori.create({data:{id:categoryId,groupId,nama:"Praktik"}});
    await db.nilai.create({data:{id:manualId,groupId,userId:pupil,kategoriId:categoryId,skor:97,sumberType:"MANUAL",sumberId:sourceId}});
  });
  const plainA=routeFor(A),plainB=routeFor(B);
  assert.equal((await plainA.submit({userId:outsider,nilai:99})).status,404);
  assert.equal(await notices(),0);
  assert.equal((await plainA.submit({userId:pupil,syncOnly:true})).status,409);

  // Scenario 1: older canonical 40 is committed but its projection is paused;
  // newer request through another client commits canonical 85 + projection.
  const beforeOld=deferred(), releaseOld=deferred();
  releases.push(releaseOld);
  const delayedRoute=routeFor(A,{beforeProjection:async()=>{beforeOld.resolve();await bounded(releaseOld.promise,"release older projection",15000);}});
  const older=delayedRoute.submit({userId:pupil,nilai:40,catatan:"older synthetic"});
  pending.push(older);
  await bounded(beforeOld.promise,"older reached projection");
  assert.equal((await grade()).praktikNilai,40);
  assert.equal((await autos()).length,0);
  const newer=await plainB.submit({userId:pupil,nilai:85,catatan:"newer synthetic"});
  assert.equal(newer.status,200);
  assert.equal(newer.body.status,"saved_synced");
  await checkProjection(85);
  releaseOld.resolve();
  const stale=await bounded(older,"older lock recheck");
  assert.equal(stale.status,409);
  assert.equal(stale.body.status,"superseded");assert.equal(stale.body.success,false);
  assert.equal(stale.body.data.nilai,85);
  assert.equal((await grade()).praktikNilai,85);
  await checkProjection(85);
  assert.equal(await notices(),2,"Two deliberately changed grades produce two notices");
  console.log("PASS PG two clients: older 40 paused, newer 85 persists, stale projection cannot overwrite");

  // Scenario 2: real zero is canonical, but projection returns an explicit
  // controlled error. Retrying uses server canonical score and note only.
  const failed=await routeFor(A,{returnError:true}).submit({userId:pupil,nilai:0,catatan:"genuine zero"});
  assert.equal(failed.status,202);
  assert.equal(failed.body.status,"saved_sync_pending");
  assert.equal((await grade()).praktikNilai,0);
  assert.equal((await grade()).praktikCatatan,"genuine zero");
  assert.equal((await autos())[0].skor,85);
  const read=await plainA.get();
  const member=read.murid.find(m=>m.userId===pupil);
  assert.equal(member.praktikNilai,0);
  assert.equal(member.praktikRekap,"pending");
  const noticeCount=await notices();
  assert.equal(noticeCount,3);
  assert.equal((await plainB.submit({userId:pupil,syncOnly:true,nilai:99})).status,400);
  // Remove the stale automatic synthetic projection to specifically exercise
  // create/create contention in the nonunique source index. Preserve manual.
  assert.equal((await A.nilai.deleteMany({where:{userId:pupil,groupId,sumberType:"PENUGASAN",sumberId:sourceId}})).count,1);
  assert.equal((await autos()).length,0);

  // A holds the real canonical row lock while waiting just before writing
  // Rekap; B enters a different backend and blocks on the same row. Both
  // routes see the zero already committed. Neither should regrade/notify.
  const writerInside=deferred(),releaseWriter=deferred(),pidA=deferred(),pidB=deferred();
  releases.push(releaseWriter);
  let firstUpserts=0, secondUpserts=0;
  const repairA=routeFor(A,{
    onProjectionTransaction:pid=>pidA.resolve(pid),
    beforeUpsert:async()=>{firstUpserts++; writerInside.resolve();await bounded(releaseWriter.promise,"release locked writer",7000);},
  });
  const repairB=routeFor(B,{
    onProjectionTransaction:pid=>pidB.resolve(pid),
    beforeUpsert:async()=>{secondUpserts++;},
  });
  const one=repairA.submit({userId:pupil,syncOnly:true});pending.push(one);
  await bounded(writerInside.promise,"A holds row lock");
  const two=repairB.submit({userId:pupil,nilai:0,catatan:"genuine zero"});pending.push(two);
  const [aPid,bPid]=await bounded(Promise.all([pidA.promise,pidB.promise]),"backend PIDs");
  assert.notEqual(aPid,bPid,"Require independently executing PostgreSQL backends");
  await checkLockWait(bPid);
  releaseWriter.resolve();
  const [first,second]=await bounded(Promise.all([one,two]),"both repairs");
  assert.equal(first.status,200);assert.equal(second.status,200);
  assert.equal(first.body.data.nilai,0);assert.equal(second.body.data.nilai,0);
  assert.equal(first.body.data.rekap,"synced");assert.equal(second.body.data.rekap,"synced");
  assert.equal(firstUpserts,1);assert.equal(secondUpserts,0,"Second lock holder re-read and skipped matching projection");
  assert.equal(await notices(),noticeCount,"No repeat notices for these same-grade retries");
  await checkProjection(0);
  console.log("PASS PG distinct backend PIDs and lock wait: concurrent same-zero repair, one projection, no tested duplicate notice, manual 97 untouched");

  // Conflict detection uses actual nonunique source schema and does not
  // auto-deduplicate or overwrite either automatic row/manual grade.
  const duplicate=await B.nilai.create({data:{userId:pupil,groupId,kategoriId:categoryId,skor:22,sumberType:"PENUGASAN",sumberId:sourceId}});
  const conflict=await plainA.submit({userId:pupil,syncOnly:true});
  assert.equal(conflict.status,202);
  assert.equal(conflict.body.data.rekap,"conflict");
  assert.deepEqual((await autos()).map(r=>r.skor).sort((a,b)=>a-b),[0,22]);
  assert.equal((await A.nilai.findUniqueOrThrow({where:{id:manualId}})).skor,97);
  await A.nilai.delete({where:{id:duplicate.id}});
  const repaired=await plainB.submit({userId:pupil,syncOnly:true});
  assert.equal(repaired.status,200); await checkProjection(0);
  assert.equal(await notices(),noticeCount);
  assert.equal((await plainB.get()).murid.find(m=>m.userId===pupil).praktikRekap,"synced");
  console.log("PASS PG duplicate conflict preserved; explicit synthetic cleanup then sync-only readback");

  // Separate race: two new identical canonical submissions. Projection row
  // uniqueness is verified; notifications for genuinely concurrent initial
  // saves are deliberately not asserted exactly once (no outbox/unique key).
  const concurrent=await Promise.all([plainA.submit({userId:pupil,nilai:72,catatan:"same new grade"}),plainB.submit({userId:pupil,nilai:72,catatan:"same new grade"})]);
  assert.ok(concurrent.every(r=>r.status===200 || r.status===202));
  assert.equal((await grade()).praktikNilai,72);
  const finalRepair=await plainA.submit({userId:pupil,syncOnly:true});
  assert.equal(finalRepair.status,200);await checkProjection(72);
  console.log("PASS PG two concurrent identical new grades: canonical and one projection; notification count intentionally not guaranteed");
  // Same score, newer normalized note during sync-only repair is superseded.
  const repairPaused=deferred(),releaseRepair=deferred();releases.push(releaseRepair);
  const delayedRepair=routeFor(A,{beforeProjection:async()=>{repairPaused.resolve();await bounded(releaseRepair.promise,"release old repair",15000);}});
  const waiting=delayedRepair.submit({userId:pupil,syncOnly:true});pending.push(waiting);
  await bounded(repairPaused.promise,"old repair reached projection");
  const revised=await plainB.submit({userId:pupil,nilai:72,catatan:"newer note"});
  assert.equal(revised.status,200);
  releaseRepair.resolve();
  const staleRepair=await bounded(waiting,"superseded repair");
  assert.equal(staleRepair.status,409);assert.equal(staleRepair.body.status,"superseded");assert.equal(staleRepair.body.data.catatan,"newer note");
  await checkProjection(72);
  const beforeBad=await notices();
  for(const malformed of [-1,101]){
    await A.penugasanSubmission.update({where:{penugasanId_userId:{penugasanId:assignmentId,userId:pupil}},data:{praktikNilai:malformed}});
    const beforeRows=JSON.stringify(await autos());
    const rejected=await plainB.submit({userId:pupil,syncOnly:true});
    assert.equal(rejected.status,409);assert.equal((await grade()).praktikNilai,malformed);
    assert.equal(JSON.stringify(await autos()),beforeRows,"malformed canonical cannot clamp or write projection");
    assert.equal(await notices(),beforeBad);
  }
  console.log("PASS PG superseded repair with same score/newer note; malformed legacy scores denied without mutation");

} finally {
  for(const release of releases)release.resolve();
  await Promise.allSettled(pending);
  try {
    // Standalone committed fixture cannot rely on a rollback across clients.
    // Every ID is unique, deletes are limited to exact synthetic IDs.
    await A.$transaction(async(db)=>{
      await db.group.deleteMany({where:{id:groupId}});
      await db.learningLevel.deleteMany({where:{id:levelId}});
      await db.user.deleteMany({where:{id:{in:[teacher,pupil,outsider]}}});
    });
    assert.equal(await A.group.count({where:{id:groupId}}),0);
    assert.equal(await A.penugasan.count({where:{id:assignmentId}}),0);
    assert.equal(await A.penugasanSubmission.count({where:{penugasanId:assignmentId}}),0);
    assert.equal(await A.nilai.count({where:{groupId}}),0);
    assert.equal(await A.nilaiKategori.count({where:{id:categoryId}}),0);
    assert.equal(await A.notifikasi.count({where:{userId:{in:[teacher,pupil,outsider]}}}),0);
    assert.equal(await A.learningLevel.count({where:{id:levelId}}),0);
    assert.equal(await A.learningUnit.count({where:{id:unitId}}),0);
    assert.equal(await A.user.count({where:{id:{in:[teacher,pupil,outsider]}}}),0);
    console.log("PASS PG fixture cleanup verified, exact synthetic IDs removed");
  } finally {
    await Promise.all([A.$disconnect(),B.$disconnect()]);
  }
}
