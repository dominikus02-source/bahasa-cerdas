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
  const user = { id: owner ? "teacher-a" : "teacher-b", role, isFounder: founder };
  const assignment = { id: "task-a", groupId: "class-a", judul: "QA", group: { teacherId: "teacher-a" } };
  const db = {
    penugasan: { findUnique: async ({ where }) => where.id === assignment.id ? assignment : null },
    groupMember: { findFirst: async ({ where, select }) => {
      assert.equal(select.id, true);
      assert.equal(where.groupId, "class-a");
      return where.userId === "pupil-a" ? { id: "membership-a" } : null;
    } },
    penugasanSubmission: { upsert: async (data) => writes.push(["submission", data]) },
    notifikasi: { create: async (data) => writes.push(["notification", data]) },
  };
  const teacherModule = load("../lib/teacher/students.ts", { "@/lib/db": { db } });
  const { POST } = load("../app/api/guru/penugasan/[id]/nilai-praktik/route.ts", {
    "next/server": { NextResponse: { json: (body, init = {}) => ({ body, status: init.status ?? 200 }) } },
    "@/lib/db": { db },
    "@/lib/supabase/server": { getUser: async () => user },
    "@/lib/penilaian/upsert-nilai": { upsertNilaiOtomatis: async (data) => writes.push(["rekap", data]) },
    "@/lib/teacher/students": teacherModule,
  });
  async function submit(body, id = "task-a") {
    return POST({ json: async () => body }, { params: Promise.resolve({ id }) });
  }
  return { submit, writes };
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
