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
    await tx.$executeRaw`CREATE TEMP TABLE "PenugasanSubmission" ("userId" text, "submittedAt" timestamp, "completedAt" timestamp) ON COMMIT DROP`;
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
  });
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
