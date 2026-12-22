// Run from repository root: node scripts/test-jalur-bukti.mjs | psql -X -v ON_ERROR_STOP=1
// Use a disposable PostgreSQL instance. All tables are temporary.
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
const read = path => readFileSync(path, "utf8")
const raw = read("lib/jalur-cerdas/bukti-belajar.ts").split("db.$executeRaw`")[1].split("`")[0]
let n = 0
const sql = raw.replace(/\$\{[^}]+\}/g, () => "$" + ++n)
assert.equal(n, 9)
const ddl = read("prisma/migrations/manual/2026-08-15_learning_evidence.sql")
  .split('CREATE INDEX IF NOT EXISTS')[0].replace("TABLE IF NOT EXISTS", "TEMP TABLE")
  .replace('"LearningSkillType"', "text").replace('"Difficulty"', "text")
const report = read("scripts/jalur-laporan-ulang.sql")
console.log(`
BEGIN;
${ddl}
CREATE TEMP TABLE "User"(id text PRIMARY KEY, role text);
INSERT INTO "User" VALUES ('s','MURID'),('t','GURU');
PREPARE record_answer(text,text,text,text,text,text,boolean,bigint,text) AS ${sql};
`)
let id = 0
function answer(q, correct, item="a", user="s") {
  const json = JSON.stringify({jalurV1:{item,first:correct}})
  console.log(`EXECUTE record_answer('${++id}','${user}','JALUR_CERDAS','u','${q}','${correct}',${correct},${+correct},'${json}');`)
}
answer("1",false)
answer("1",false)
answer("1",true)
answer("2",true)
answer("3",true)
answer("4",true)
answer("5",false)
answer("1",true,"a","t")
console.log(`
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM "LearningEvidence") = 6;
  ASSERT (SELECT bool_and(metadata #> '{jalurV1,review}' IS NULL) FROM "LearningEvidence");
  ASSERT (SELECT metadata #> '{jalurV1,correctedAt}' IS NOT NULL FROM "LearningEvidence"
    WHERE "userId"='s' AND "questionId"='1');
END $$;
UPDATE "LearningEvidence" SET "createdAt" = "createdAt" - interval '8 days';
UPDATE "LearningEvidence" SET metadata = '{"version":"1.0"}' WHERE "questionId"='5';
`)
answer("1",true)
answer("1",false)
answer("2",false)
answer("2",true)
answer("4",true,"changed")
answer("5",true)
answer("1",true,"a","t")
answer("6",true)
console.log(`
CREATE TEMP TABLE report AS ${report}
TABLE report;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM report) = 1;
  ASSERT (SELECT students=1 AND eligible=3 AND paired=2 AND coverage_pct=66.7
    AND paired_initial_pct=50 AND paired_review_pct=50 AND wrong_to_right=1
    AND right_to_wrong=1 AND ever_corrected=1 AND initially_wrong=1 FROM report);
  ASSERT (SELECT NOT "isCorrect" AND score=0 AND "selectedAnswer"='false'
    FROM "LearningEvidence" WHERE "userId"='s' AND "questionId"='1');
  ASSERT (SELECT metadata = '{"version":"1.0"}'::jsonb FROM "LearningEvidence" WHERE "questionId"='5');
END $$;
ROLLBACK;
`)
