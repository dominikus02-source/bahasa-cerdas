// P13 school-ready practice vertical smoke. Disposable CI PostgreSQL only.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";

const EXPECTED_URL = "postgresql://smoke:smoke@localhost:5432/smoke";
assert.equal(process.env.BC_P13_PRACTICE_DB_TEST,"1","Smoke-only opt-in required");
assert.equal(process.env.DATABASE_URL,EXPECTED_URL,"Only disposable loopback smoke database");
assert.equal(process.env.DIRECT_URL,EXPECTED_URL,"Only disposable loopback smoke database");
const require = createRequire(import.meta.url);
const {PrismaClient}=require("@prisma/client");
const {NextResponse}=require("next/server");
const prisma=new PrismaClient({datasourceUrl:EXPECTED_URL});

function load(path, deps={}){
  const {outputText}=ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  const exports={};
  runInNewContext(outputText,{
    exports,console,URL,crypto:{randomUUID},
    require(name){assert.ok(Object.hasOwn(deps,name),"Unexpected import: "+name);return deps[name];},
  });
  return exports;
}
const rollback=new Error("rollback synthetic P13 school");
const qa="p13-smoke-"+randomUUID();
const teacher=qa+"-teacher", foreignTeacher=qa+"-foreign-teacher", pupil=qa+"-pupil", foreignPupil=qa+"-foreign-pupil";
const group=qa+"-class", foreignGroup=qa+"-foreign-class";
let assignmentId=null, unitId=null, levelId=null;

try {
  await prisma.$transaction(async db=>{
    await db.user.createMany({data:[
      [teacher,"GURU"],[foreignTeacher,"GURU"],[pupil,"MURID"],[foreignPupil,"MURID"],
    ].map(([id,role])=>({id,role,fullName:"Synthetic QA",email:id+"@example.invalid",supabaseId:id}))});
    await db.group.create({data:{id:group,teacherId:teacher,name:"QA A",grade:"VII",accessCode:qa+"-a"}});
    await db.group.create({data:{id:foreignGroup,teacherId:foreignTeacher,name:"QA B",grade:"VII",accessCode:qa+"-b"}});
    await db.groupMember.createMany({data:[{groupId:group,userId:pupil},{groupId:foreignGroup,userId:foreignPupil}]});
    const maxLevel=(await db.learningLevel.aggregate({where:{type:"PANDUAN"},_max:{level:true}}))._max.level ?? 0;
    const level=await db.learningLevel.create({data:{type:"PANDUAN",level:maxLevel+1,title:"Synthetic P13 QA",order:1}});
    levelId=level.id;
    const unit=await db.learningUnit.create({data:{
      levelId,title:"Synthetic Practice QA",order:1,grade:"VII",xpReward:70,coinReward:17,
      content:JSON.stringify({praktik:{petunjuk:"Tulis deskripsi sintetis QA"},latihan:[{soal:"QA",opsi:["A","B"],jawaban:1}]}),
    }});
    unitId=unit.id;
    let actor={id:teacher,fullName:"Synthetic teacher",role:"GURU",isFounder:false};
    let teacherXp=0, studentXp=0;
    // The fixture owns the outer rollback transaction; reuse it for the canonical row lock.
    const scopedDb=new Proxy(db,{get(target,key){return key==="$transaction"?async fn=>fn(db):Reflect.get(target,key);}});
    const deps={
      "next/server":{NextResponse},"@/lib/db":{db:scopedDb},
      "@/lib/supabase/server":{getUser:async()=>actor},
      "@/lib/teacher/students":load("../lib/teacher/students.ts",{"@/lib/db":{db}}),
      "@/lib/penugasan-content":load("../lib/penugasan-content.ts"),
      "@/lib/penugasan-praktik-state":load("../lib/penugasan-praktik-state.ts"),
      "@/lib/penilaian/upsert-nilai":load("../lib/penilaian/upsert-nilai.ts",{"@/lib/db":{db}}),
      "@/lib/gamification/teacher-xp":{awardGuruXp:async()=>{teacherXp++;}},
      "@/lib/award-xp":{awardXp:async()=>{studentXp++;}},
      "@/lib/teacher/gradebook-quiz-scores":load("../lib/teacher/gradebook-quiz-scores.ts"),
    };
    deps["@/lib/penilaian/praktik-sync"]=load("../lib/penilaian/praktik-sync.ts",deps);
    const teacherTasks=load("../app/api/guru/penugasan/route.ts",deps);
    const pupilList=load("../app/api/murid/penugasan/route.ts",deps);
    const pupilDetail=load("../app/api/murid/penugasan/[id]/route.ts",deps);
    const pupilSubmit=load("../app/api/murid/penugasan/[id]/submit/route.ts",deps);
    const pupilWork=load("../app/api/murid/penugasan/[id]/praktik/route.ts",deps);
    const teacherGrade=load("../app/api/guru/penugasan/[id]/nilai-praktik/route.ts",deps);
    const teacherDetail=load("../app/api/guru/penugasan/[id]/route.ts",deps);
    const teacherBook=load("../app/api/guru/gradebook/route.ts",deps);
    const request=(body,method="POST")=>new Request("http://localhost/qa",{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const taskData=(groupIds)=>({unitId,groupIds,judul:"Praktik QA",jenis:"PRAKTIK"});

    // Actual owner-scoped creation on existing persisted PANDUAN.
    assert.equal((await teacherTasks.POST(request(taskData([foreignGroup])))).status,404);
    assert.equal(await db.penugasan.count({where:{unitId}}),0);
    let response=await teacherTasks.POST(request(taskData([group])));
    assert.equal(response.status,200);
    const created=(await response.json()).data;
    assert.equal(created.length,1);
    assignmentId=created[0].id;
    assert.equal(created[0].unitId,unitId);
    assert.equal(created[0].groupId,group);
    assert.equal(created[0].jenis,"PRAKTIK");
    assert.equal(teacherXp,1,"existing teacher XP trigger mocked, never paid/awarded");
    assert.equal(await db.notifikasi.count({where:{userId:pupil}}),1);
    assert.equal(await db.notifikasi.count({where:{userId:foreignPupil}}),0);
    const params={params:Promise.resolve({id:assignmentId})};
    const complete=()=>pupilSubmit.POST(request({answers:{}}),params);
    const patch=status=>pupilList.PATCH(request({penugasanId:assignmentId,status},"PATCH"));
    async function snapshot(){
      return JSON.stringify(await Promise.all([
        db.penugasanSubmission.findMany({where:{penugasanId:assignmentId}}),
        db.nilai.findMany({where:{groupId:group},orderBy:{id:"asc"}}),
        db.notifikasi.findMany({where:{userId:{in:[pupil,foreignPupil]}},orderBy:{id:"asc"}}),
        db.user.findUnique({where:{id:pupil},select:{xp:true,coins:true}}),
      ]));
    }
    actor=null;const empty=await snapshot();
    assert.equal((await complete()).status,401);assert.equal(await snapshot(),empty);
    actor={id:foreignPupil,role:"MURID",isFounder:false};
    assert.equal((await complete()).status,404);
    assert.equal((await patch("COMPLETED")).status,404);
    assert.equal(await snapshot(),empty);

    actor={id:pupil,role:"MURID",isFounder:false};
    response=await pupilDetail.GET(new Request("http://localhost/qa"),params);
    assert.equal(response.status,200);
    const detail=(await response.json()).data;
    assert.equal(detail.praktik.petunjuk,"Tulis deskripsi sintetis QA");
    assert.ok(!("latihan" in detail)&&!("kuis" in detail)&&!("belajar" in detail));
    assert.equal((await complete()).status,409);
    assert.equal((await patch("COMPLETED")).status,409);
    assert.equal(await snapshot(),empty);
    assert.equal(studentXp,0);

    // Invented legacy fake conclusion: reads hide it; no historical repair.
    await db.penugasanSubmission.create({data:{penugasanId:assignmentId,userId:pupil,status:"COMPLETED",score:100}});
    let raw=await snapshot();
    let listed=(await (await pupilList.GET()).json()).data.find(row=>row.id===assignmentId);
    assert.equal(listed.submission.status,"ASSIGNED");
    assert.equal(listed.submission.score,null);
    assert.equal(listed.xpReward,0);assert.equal(listed.coinReward,0);
    assert.equal((await complete()).status,409);assert.equal((await patch("COMPLETED")).status,409);
    assert.equal(await snapshot(),raw);

    // First synthetic link only; no file upload, fetch, dynamic storage import, or cleanup.
    response=await pupilWork.POST(request({url:"https://example.invalid/p13-work"}),params);
    assert.equal(response.status,200);
    raw=await snapshot();
    for(let i=0;i<2;i++){
      response=await complete();assert.equal(response.status,200);
      const data=(await response.json()).data;
      assert.equal(data.praktikStatus,"MENUNGGU_NILAI");assert.equal(data.score,null);
      const returned=(await (await patch("COMPLETED")).json()).data;
      assert.equal(returned.status,"IN_PROGRESS");assert.equal(returned.score,null);
    }
    assert.equal(await snapshot(),raw);
    assert.equal(studentXp,0);
    assert.equal(await db.nilai.count({where:{groupId:group}}),0);
    listed=(await (await pupilList.GET()).json()).data.find(row=>row.id===assignmentId);
    assert.equal(listed.submission.praktikStatus,"MENUNGGU_NILAI");
    assert.equal(listed.submission.score,null);

    const manualCategory=await db.nilaiKategori.create({data:{groupId:group,nama:"Manual QA"}});
    const manual=await db.nilai.create({data:{groupId:group,userId:pupil,kategoriId:manualCategory.id,skor:97,sumberType:"MANUAL",sumberId:assignmentId+":praktik"}});
    actor={id:teacher,fullName:"Synthetic teacher",role:"GURU",isFounder:false};
    response=await teacherGrade.POST(request({userId:pupil,nilai:0,catatan:"Synthetic feedback"}),params);
    assert.equal(response.status,200);
    const savedGrade=await response.json();
    assert.equal(savedGrade.data.nilai,0);assert.equal(savedGrade.status,"saved_synced");assert.equal(savedGrade.data.rekap,"synced");
    const rows=await db.nilai.findMany({where:{groupId:group,userId:pupil,sumberType:"PENUGASAN",sumberId:assignmentId+":praktik"}});
    assert.equal(rows.length,1);assert.equal(rows[0].skor,0);
    assert.equal((await db.nilai.findUniqueOrThrow({where:{id:manual.id}})).skor,97);
    response=await teacherBook.GET(new Request("http://localhost/qa?groupId="+group));
    assert.equal(response.status,200);
    const book=(await response.json()).data;
    assert.equal(book.students.length,1);
    const practiceCategory=book.kategoris.findIndex(k=>k.nama==="Praktik");
    assert.ok(practiceCategory>=0);
    assert.equal(book.students[0].scores[practiceCategory].skor,0);
    const progress=book.students[0].progress.find(p=>p.penugasanId===assignmentId);
    assert.equal(progress.score,0);assert.equal(progress.praktikStatus,"DINILAI");assert.equal(progress.completed,true);
    const teacherReadback=(await (await teacherDetail.GET(new Request("http://localhost/qa"),params)).json()).data;
    assert.equal(teacherReadback.murid[0].score,0);assert.equal(teacherReadback.murid[0].praktikStatus,"DINILAI");

    actor={id:pupil,role:"MURID",isFounder:false};
    raw=await snapshot();
    // Lost response after original work-save: same exact link retries return canonical
    // teacher0 and note without changing timestamps, projection or notification rows.
    for(let i=0;i<2;i++){
      const retry=await pupilWork.POST(request({url:"  https://example.invalid/p13-work  "}),params);
      assert.equal(retry.status,200);const body=await retry.json();
      assert.equal(body.unchanged,true);assert.equal(body.data.praktikNilai,0);assert.equal(body.data.praktikCatatan,"Synthetic feedback");
      assert.equal(await snapshot(),raw);
    }
    const replacement=await pupilWork.POST(request({url:"https://example.invalid/different-work"}),params);
    assert.equal(replacement.status,409);assert.equal((await replacement.json()).code,"PRAKTIK_ALREADY_GRADED");
    assert.equal(await snapshot(),raw);
    for(let i=0;i<2;i++){
      response=await complete();assert.equal(response.status,200);
      const data=(await response.json()).data;
      assert.equal(data.score,null);assert.equal(data.praktikStatus,"DINILAI");
      assert.equal(data.praktikNilai,0);assert.equal(data.praktikCatatan,"Synthetic feedback");
    }
    assert.equal(await snapshot(),raw);
    assert.equal(studentXp,0);
    listed=(await (await pupilList.GET()).json()).data.find(row=>row.id===assignmentId);
    assert.equal(listed.submission.score,0);assert.equal(listed.submission.hasFeedback,true);
    const saved=await db.penugasanSubmission.findUniqueOrThrow({where:{penugasanId_userId:{penugasanId:assignmentId,userId:pupil}}});
    assert.equal(saved.score,100,"legacy raw question score unchanged; not used as practice evaluation");
    assert.equal(saved.praktikNilai,0);
    assert.equal(await db.notifikasi.count({where:{userId:pupil}}),2,"one task and one grade notice; retries no duplicate");
    throw rollback;
  },{maxWait:10000,timeout:30000});
  assert.fail("Expected transaction rollback");
} catch(error) {
  if(error!==rollback)throw error;
  assert.equal(await prisma.user.count({where:{id:{in:[teacher,foreignTeacher,pupil,foreignPupil]}}}),0);
  assert.equal(await prisma.group.count({where:{id:{in:[group,foreignGroup]}}}),0);
  if(assignmentId)assert.equal(await prisma.penugasan.count({where:{id:assignmentId}}),0);
  if(levelId)assert.equal(await prisma.learningLevel.count({where:{id:levelId}}),0);
  console.log("P13 practice school flow PostgreSQL PASS: create→pupil pending→teacher zero→gradebook readback; no false grade/reward, rollback verified");
} finally { await prisma.$disconnect(); }
