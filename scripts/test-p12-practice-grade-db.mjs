// Only for the disposable PostgreSQL service in the smoke CI job.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";

const EXPECTED_URL = "postgresql://smoke:smoke@localhost:5432/smoke";
assert.equal(process.env.BC_P12_GRADE_DB_TEST, "1", "Smoke fixture opt-in required");
assert.equal(process.env.DATABASE_URL, EXPECTED_URL, "Only the disposable loopback smoke DB is permitted");
assert.equal(process.env.DIRECT_URL, EXPECTED_URL, "Only the disposable loopback smoke DB is permitted");

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");
const { NextResponse } = require("next/server");
const prisma = new PrismaClient({ datasourceUrl: EXPECTED_URL });

function load(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,URL,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), "Unexpected import: " + name);
      return dependencies[name];
    },
    console,
  });
  return exports;
}

const rollback = new Error("rollback every synthetic record");
const qa = "p12-smoke-" + randomUUID();
const teacherA = qa + "-teacher-a";
const teacherB = qa + "-teacher-b";
const pupilA = qa + "-pupil-a";
const pupilB = qa + "-pupil-b";
const groupId = qa + "-group";
const assignmentId = qa + "-task";

try {
  await prisma.$transaction(async (db) => {
    // Auth only is mocked. The route, role helper, NextResponse, Prisma,
    // PostgreSQL constraints, notification table and Rekap helper are real.
    await db.user.createMany({
      data: [
        [teacherA, "GURU"], [teacherB, "GURU"], [pupilA, "MURID"], [pupilB, "MURID"],
      ].map(([id, role]) => ({ id, role, fullName: "Synthetic QA", supabaseId: id, email: id + "@example.invalid" })),
    });
    await db.group.create({ data: { id: groupId, teacherId: teacherA, name: "QA", grade: "4", accessCode: qa } });
    await db.groupMember.create({ data: { groupId, userId: pupilA } });
    const level = await db.learningLevel.create({ data: { type: qa, level: 1, title: "QA", order: 1 } });
    const unit = await db.learningUnit.create({ data: { levelId: level.id, title: "QA", order: 1 } });
    await db.penugasan.create({ data: {
      id: assignmentId, unitId: unit.id, groupId, teacherId: teacherA, judul: "QA", jenis: "PRAKTIK",
    } });
    const kategori = await db.nilaiKategori.create({ data: { groupId, nama: "Praktik" } });
    const manual = await db.nilai.create({ data: {
      groupId, userId: pupilA, kategoriId: kategori.id, skor: 97,
      sumberType: "MANUAL", sumberId: assignmentId + ":praktik",
    } });

    let role = { id: teacherA, role: "GURU", isFounder: false };
    // Fixture already runs inside the rollback transaction; reuse its client for the row lock.
    const scopedDb = new Proxy(db,{get(target,key){return key==="$transaction" ? async fn=>fn(db) : Reflect.get(target,key);}});
    const deps = {
      "next/server": { NextResponse },
      "@/lib/db": { db: scopedDb },
      "@/lib/supabase/server": { getUser: async () => role },
      "@/lib/teacher/students": load("../lib/teacher/students.ts", { "@/lib/db": { db } }),
      "@/lib/penilaian/upsert-nilai": load("../lib/penilaian/upsert-nilai.ts", { "@/lib/db": { db } }),
    };
    deps["@/lib/penugasan-praktik-state"]=load("../lib/penugasan-praktik-state.ts",{});
    deps["@/lib/penilaian/praktik-sync"] = load("../lib/penilaian/praktik-sync.ts", deps);
    const { POST } = load("../app/api/guru/penugasan/[id]/nilai-praktik/route.ts", deps);
    const { GET } = load("../app/api/guru/penugasan/[id]/route.ts", deps);
    const params = { params: Promise.resolve({ id: assignmentId }) };
    const submit = (data) => POST(new Request("http://localhost/qa", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }), params);

    async function snapshot() {
      return JSON.stringify(await Promise.all([
        db.penugasanSubmission.findMany({ where: { penugasanId: assignmentId }, orderBy: { id: "asc" } }),
        db.nilai.findMany({ where: { groupId }, orderBy: { id: "asc" } }),
        db.notifikasi.findMany({ where: { userId: { in: [pupilA, pupilB] } }, orderBy: { id: "asc" } }),
      ]));
    }
    const before = await snapshot();
    assert.equal((await submit({ userId: pupilB, nilai: 80 })).status, 404);
    assert.equal(await snapshot(), before);
    role = { id: teacherB, role: "GURU", isFounder: false };
    assert.equal((await submit({ userId: pupilA, nilai: 80 })).status, 403);
    assert.equal(await snapshot(), before);
    role = { id: teacherA, role: "GURU", isFounder: false };
    assert.equal((await submit({ userId: pupilA, nilai: null })).status, 400);
    assert.equal(await snapshot(), before);

    const graded = await submit({ userId: pupilA, nilai: 0, catatan: "Synthetic zero" });
    assert.equal(graded.status, 200);
    assert.equal((await graded.json()).data.nilai, 0);
    const submission = await db.penugasanSubmission.findUniqueOrThrow({
      where: { penugasanId_userId: { penugasanId: assignmentId, userId: pupilA } },
    });
    assert.equal(submission.praktikNilai, 0);
    assert.equal(submission.praktikDinilai, true);
    assert.equal(submission.praktikCatatan, "Synthetic zero");
    const projected = await db.nilai.findMany({ where: {
      groupId, userId: pupilA, kategoriId: kategori.id, sumberType: "PENUGASAN", sumberId: assignmentId + ":praktik",
    } });
    assert.equal(projected.length, 1);
    assert.equal(projected[0].skor, 0);
    assert.equal((await db.nilai.findUniqueOrThrow({ where: { id: manual.id } })).skor, 97);
    assert.equal(await db.notifikasi.count({ where: { userId: pupilA } }), 1);
    assert.equal(await db.notifikasi.count({ where: { userId: pupilB } }), 0);

    const response = await GET(new Request("http://localhost/qa"), params);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.murid.length, 1);
    assert.equal(data.murid[0].userId, pupilA);
    assert.equal(data.murid[0].praktikNilai, 0);
    assert.equal(data.murid[0].praktikDinilai, true);
    assert.equal(data.murid[0].praktikRekap,"synced");
    assert.equal((await submit({userId:pupilA,syncOnly:true})).status,200);
    assert.equal(await db.notifikasi.count({where:{userId:pupilA}}),1);
    assert.equal((await submit({userId:pupilA,nilai:0,catatan:"Synthetic zero"})).status,200);
    assert.equal(await db.notifikasi.count({where:{userId:pupilA}}),1);
    const duplicate=await db.nilai.create({data:{groupId,userId:pupilA,kategoriId:kategori.id,skor:20,sumberType:"PENUGASAN",sumberId:assignmentId+":praktik"}});
    const conflict=await submit({userId:pupilA,syncOnly:true});
    assert.equal(conflict.status,202);assert.equal((await conflict.json()).data.rekap,"conflict");
    await db.nilai.delete({where:{id:duplicate.id}});
    assert.equal((await submit({userId:pupilA,syncOnly:true})).status,200);

    throw rollback;
  }, { maxWait: 10000, timeout: 30000 });
  assert.fail("Expected transaction rollback");
} catch (error) {
  if (error !== rollback) throw error;
  assert.equal(await prisma.user.count({ where: { id: { in: [teacherA, teacherB, pupilA, pupilB] } } }), 0);
  assert.equal(await prisma.group.count({ where: { id: groupId } }), 0);
  assert.equal(await prisma.penugasan.count({ where: { id: assignmentId } }), 0);
  console.log("P12 practice grade PostgreSQL smoke: role/membership, zero, projection, manual isolation, GET readback, transaction rollback PASS");
} finally {
  await prisma.$disconnect();
}
