// Only run against a throwaway CI smoke database (no production credentials).
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { computeLearningEngagement, computeLearningRetention } from "../lib/admin/learning-retention";

const dbUrl = new URL(process.env.DATABASE_URL ?? "");
assert(["localhost", "127.0.0.1"].includes(dbUrl.hostname) && dbUrl.pathname === "/smoke" && dbUrl.username === "smoke", "Disposable smoke database required");
const db = new PrismaClient();

async function main() {
  await db.$transaction(async tx => {
    // Temporary relations shadow application tables on this connection only.
    // They are removed automatically on transaction completion.
    await tx.$executeRaw`CREATE TEMP TABLE "PlayerProfile" ("userId" text, "createdAt" timestamp) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "LearningEvidence" ("userId" text, "answeredAt" timestamp, "isCorrect" boolean, "score" float) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "UserUnitProgress" ("userId" text, "completedAt" timestamp, "completed" boolean) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "StudentKarya" ("userId" text, "createdAt" timestamp) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "QuizSubmission" ("userId" text, "submittedAt" timestamp) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "PenugasanSubmission" ("userId" text, "penugasanId" text, "submittedAt" timestamp, "completedAt" timestamp, "status" text, "score" int, "praktikUrl" text, "praktikDinilai" boolean, "praktikNilai" int) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "Penugasan" (id text, jenis text NOT NULL) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "ProgresKompetensi" ("userId" text, "finishedAt" timestamp, "status" text) ON COMMIT DROP`;
    // In WIB old profiles are Nov 20, recent Dec 22, and newest Dec 24.
    await tx.$executeRaw`INSERT INTO "PlayerProfile" VALUES ('old', '2026-11-19 17:00:00'), ('late', '2026-11-20 00:00:00'), ('recent', '2026-12-22 00:00:00'), ('new', '2026-12-23 17:01:00')`;
    await tx.$executeRaw`INSERT INTO "LearningEvidence" VALUES
      ('old','2026-11-20 16:59:59', TRUE, NULL),
      ('old','2026-11-20 17:00:00', FALSE, NULL),
      ('old','2026-11-21 01:00:00', TRUE, NULL),
      ('old','2026-11-26 17:00:00', TRUE, NULL),
      ('old','2026-12-19 17:00:00', TRUE, NULL),
      ('late','2026-11-28 17:00:00', TRUE, NULL),
      ('late','2026-11-20 17:00:00', NULL, NULL),
      ('recent','2026-12-22 17:00:00', TRUE, NULL),
      ('new','2026-12-23 18:00:00', TRUE, NULL)`;
    await tx.$executeRaw`INSERT INTO "StudentKarya" VALUES ('old','2026-11-21 02:00:00')`;
    await tx.$executeRaw`INSERT INTO "UserUnitProgress" VALUES ('late','2026-11-20 18:00:00', FALSE)`;
    const since = new Date("2026-11-01T00:00:00Z");
    const until = new Date("2026-12-24T00:00:00Z");
    const result = await computeLearningRetention(tx, since, until, null);
    assert.deepEqual(result.summary.d1, { eligible: 3, returned: 2, rate: 66.7 });
    assert.deepEqual(result.summary.d7, { eligible: 2, returned: 1, rate: 50 });
    assert.deepEqual(result.summary.d30, { eligible: 2, returned: 1, rate: 50 });
    const filtered = await computeLearningRetention(tx, since, until, ["recent", "new"]);
    assert.deepEqual(filtered.summary.d1, { eligible: 1, returned: 1, rate: 100 });
    assert.equal(filtered.summary.d30.rate, null);
    const empty = await computeLearningRetention(tx, since, until, []);
    assert.equal(empty.summary.d1.rate, null);
    assert.equal(empty.cohorts.length, 0);
    // Multiple learning events from one user in one WIB day count once.
    const learning = await computeLearningEngagement(tx, since, until, null);
    assert.deepEqual(learning, { learners: 4, learningDays: 7 });
    assert.deepEqual(await computeLearningEngagement(tx, since, until, []), { learners: 0, learningDays: 0 });
    console.log("PASS actual SQL: exact day D1/D7/D30, complete observation windows, filter scope, unique learner-days");
    // P14 evidence regression: the historical PRAKTIK-only empty completion
    // at 17:00 UTC (00:00 WIB D1) used to create a false learner return.
    // All names, rows, timestamps and URLs below are invented.
    await tx.$executeRaw`INSERT INTO "PlayerProfile" VALUES
      ('legacy-practice','2026-11-19 17:00:00'), ('real-exercise','2026-11-19 17:00:00'),
      ('actual-practice','2026-11-19 17:00:00'), ('offline-zero','2026-11-19 17:00:00'),
      ('invalid-work','2026-11-19 17:00:00'), ('current-target','2026-12-22 17:00:00')`;
    await tx.$executeRaw`INSERT INTO "Penugasan" VALUES
      ('p1','PRAKTIK'),('p7','PRAKTIK'),('p30','PRAKTIK'),
      ('m1','MATERI'),('k7','KUIS'),('l30','LATIHAN')`;
    await tx.$executeRaw`INSERT INTO "PenugasanSubmission" VALUES
      -- legacy empty practice scores: never learner evidence, even exact target day
      ('legacy-practice','p1',NULL,'2026-11-20 17:00:00','COMPLETED',100,NULL,FALSE,NULL),
      ('legacy-practice','p7',NULL,'2026-11-26 17:00:00','COMPLETED',100,NULL,FALSE,NULL),
      ('legacy-practice','p30',NULL,'2026-12-19 17:00:00','COMPLETED',100,NULL,FALSE,NULL),
      -- nonpractice completedAt remains evidence; submittedAt branch scope unchanged
      ('real-exercise','m1',NULL,'2026-11-20 17:00:00','COMPLETED',87,NULL,FALSE,NULL),
      ('real-exercise','k7',NULL,'2026-11-26 17:00:00','COMPLETED',0,NULL,FALSE,NULL),
      ('real-exercise','l30','2026-12-19 17:00:00',NULL,'COMPLETED',70,NULL,FALSE,NULL),
      -- actual work submitted, including a real teacher zero later; use submission time
      ('actual-practice','p1','2026-11-20 17:00:00','2026-11-22 00:00:00','COMPLETED',NULL,'https://example.invalid/work',TRUE,0),
      ('actual-practice','p7','2026-11-26 17:00:00',NULL,'IN_PROGRESS',NULL,'http://example.invalid/work',FALSE,NULL),
      ('actual-practice','p30','2026-12-19 17:00:00',NULL,'IN_PROGRESS',NULL,'https://example.invalid/work',FALSE,NULL),
      -- teacher offline grade (no work) and suspect timestamp without work never count
      ('offline-zero','p1',NULL,'2026-11-20 17:00:00','COMPLETED',100,NULL,TRUE,0),
      ('offline-zero','p7','2026-11-26 17:00:00',NULL,'IN_PROGRESS',NULL,NULL,TRUE,0),
      ('invalid-work','p1','2026-11-20 17:00:00',NULL,'IN_PROGRESS',NULL,'   ',FALSE,NULL),
      ('invalid-work','p7','2026-11-26 17:00:00',NULL,'IN_PROGRESS',NULL,'javascript:invalid',FALSE,NULL),
      ('invalid-work','p30','2026-12-19 17:00:00',NULL,'IN_PROGRESS',NULL,'https://',FALSE,NULL),
      -- current target day is not a complete WIB day; engagement may count it
      ('current-target','p1','2026-12-23 18:00:00',NULL,'IN_PROGRESS',NULL,'https://example.invalid/work',FALSE,NULL)`;
    await tx.$executeRaw`INSERT INTO "LearningEvidence" VALUES ('actual-practice','2026-11-20 18:00:00',TRUE,NULL)`;
    const ids = ["legacy-practice","real-exercise","actual-practice","offline-zero","invalid-work","current-target"];
    const corrected = await computeLearningRetention(tx, since, until, ids);
    for (const rate of [corrected.summary.d1, corrected.summary.d7, corrected.summary.d30])
      assert.deepEqual(rate, { eligible: 5, returned: 2, rate: 40 });
    assert.deepEqual(await computeLearningEngagement(tx, since, until, ids), { learners: 3, learningDays: 7 });
    for (const id of ["legacy-practice","offline-zero","invalid-work"]) {
      const absent = await computeLearningRetention(tx, since, until, [id]);
      assert.deepEqual(absent.summary.d1, { eligible:1, returned:0, rate:0 });
      assert.deepEqual(await computeLearningEngagement(tx, since, until, [id]), { learners:0, learningDays:0 });
    }
    const current = await computeLearningRetention(tx, since, until, ["current-target"]);
    assert.deepEqual(current.summary.d1, { eligible:0, returned:0, rate:null });
    assert.deepEqual(await computeLearningEngagement(tx, since, until, ["current-target"]), { learners:1, learningDays:1 });
    // A later completedAt did not count as a separate event for the PRAKTIK
    // submission; duplicate outcomes on the same WIB day counted once.
    assert.deepEqual(await computeLearningEngagement(tx, since, until, ["actual-practice"]), { learners:1, learningDays:3 });
    // A successful empty aggregate is zero; an unavailable SQL result is not.
    await assert.rejects(()=>computeLearningEngagement({$queryRaw: async()=>[]} as unknown as typeof tx, since, until, ids), /unavailable/);
    console.log("PASS actual SQL: practice legacy completion/offline grade excluded, actual work and nonpractice preserved; mature D1/D7/D30 and unique learner-days");

  });
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
