// Learning retention uses complete local calendar days, based on durable outcomes.
import { Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { retentionRate, wibDate, startOfWibWeek } from "./retention-math";

type QueryDb = Pick<PrismaClient, "$queryRaw">;
const DAY = 86400000;
const OFFSETS = [1, 7, 14, 21, 28, 30] as const;

function scopedIds(ids: string[] | null) {
  if (ids === null) return Prisma.sql`TRUE`;
  if (!ids.length) return Prisma.sql`FALSE`;
  return Prisma.sql`"userId" = ANY(${ids})`;
}

// All date columns are UTC timestamp (Prisma DateTime). Only outcome data
// is selected. No text, responses, coins, XP, or heartbeat events are read.
function learningEvents(from: Date, until: Date, ids: string[] | null) {
  const scope = scopedIds(ids);
  return Prisma.sql`
    SELECT "userId", "answeredAt" AS ts FROM "LearningEvidence"
      WHERE "answeredAt" >= ${from} AND "answeredAt" < ${until} AND ${scope}
      AND ("isCorrect" IS NOT NULL OR "score" IS NOT NULL)
    UNION ALL SELECT "userId", "completedAt" FROM "UserUnitProgress"
      WHERE "completed" = TRUE AND "completedAt" >= ${from} AND "completedAt" < ${until} AND ${scope}
    UNION ALL SELECT "userId", "createdAt" FROM "StudentKarya"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${until} AND ${scope}
    UNION ALL SELECT "userId", "submittedAt" FROM "QuizSubmission"
      WHERE "submittedAt" >= ${from} AND "submittedAt" < ${until} AND ${scope}
    -- PRAKTIK-only legacy auto-completion (including old empty score 100)
    -- is not submission evidence. Keep the old non-practice fallback exactly.
    UNION ALL SELECT s."userId", s."completedAt" FROM "PenugasanSubmission" s
      JOIN "Penugasan" p ON p.id = s."penugasanId"
      WHERE p.jenis <> 'PRAKTIK'
        AND s."completedAt" >= ${from} AND s."completedAt" < ${until}
        AND s."submittedAt" IS NULL AND ${scope}
    -- A recorded HTTP(S)-scheme work reference and submittedAt is evidence
    -- of a practice handoff, not verification of the URL or content itself.
    -- Offline teacher grades (even true zero) do not establish learner activity.
    UNION ALL SELECT s."userId", s."submittedAt" FROM "PenugasanSubmission" s
      JOIN "Penugasan" p ON p.id = s."penugasanId"
      WHERE s."submittedAt" >= ${from} AND s."submittedAt" < ${until} AND ${scope}
        AND (p.jenis <> 'PRAKTIK' OR s."praktikUrl" ~* '^[[:space:]]*https?:/*[^[:space:]/?#]+')
    UNION ALL SELECT "userId", "finishedAt" FROM "ProgresKompetensi"
      WHERE "status" = 'COMPLETED' AND "finishedAt" >= ${from} AND "finishedAt" < ${until} AND ${scope}
  `;
}

type Row = { week: string | null; day: number; users: number; eligible: number; returned: number };

export async function computeLearningRetention(db: QueryDb, since: Date, until: Date, ids: string[] | null) {
  // The summary uses the selected acquisition period. The weekly view uses
  // the latest ten calendar weeks ending on the observation date.
  const cutoff = wibDate(until);
  const weekStart = new Date(startOfWibWeek(until).getTime() - 9 * 7 * DAY);
  const from = new Date(Math.min(since.getTime(), weekStart.getTime()));
  const rows = await db.$queryRaw<Row[]>(Prisma.sql`
    WITH profiles AS (
      SELECT "userId", "createdAt", ("createdAt" + interval '7 hours')::date AS day0
      FROM "PlayerProfile"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${until} AND ${scopedIds(ids)}
    ), days AS (
      SELECT DISTINCT e."userId", (e.ts + interval '7 hours')::date AS day
      FROM (${learningEvents(from, until, ids)}) e
      JOIN profiles p ON p."userId" = e."userId" AND e.ts >= p."createdAt"
    ), targets AS (
      SELECT p."createdAt", date_trunc('week', p.day0::timestamp)::date AS week,
        o.n, (p.day0 + o.n) < ${cutoff}::date AS mature,
        d."userId" IS NOT NULL AS returned
      FROM profiles p
      CROSS JOIN (VALUES (1), (7), (14), (21), (28), (30)) o(n)
      LEFT JOIN days d ON d."userId" = p."userId" AND d.day = p.day0 + o.n
    )
    SELECT NULL::text AS week, n::int AS day, COUNT(*)::int AS users,
      COUNT(*) FILTER (WHERE mature)::int AS eligible,
      COUNT(*) FILTER (WHERE mature AND returned)::int AS returned
    FROM targets WHERE "createdAt" >= ${since} GROUP BY n
    UNION ALL
    SELECT week::text, n::int AS day, COUNT(*)::int AS users,
      COUNT(*) FILTER (WHERE mature)::int AS eligible,
      COUNT(*) FILTER (WHERE mature AND returned)::int AS returned
    FROM targets WHERE "createdAt" >= ${weekStart} GROUP BY week, n
    ORDER BY week DESC NULLS FIRST, day
  `);
  const read = (week: string | null, day: number) => {
    const row = rows.find(r => r.week === week && r.day === day);
    return retentionRate(row?.eligible ?? 0, row?.returned ?? 0);
  };
  const summary = Object.fromEntries(OFFSETS.map(day => [day, read(null, day)]));
  const weeks = [...new Set(rows.flatMap(row => row.week === null ? [] : [row.week]))];
  return {
    summary: { d1: summary[1], d7: summary[7], d30: summary[30] },
    cohorts: weeks.map(week => ({
      week, users: rows.find(r => r.week === week)?.users ?? 0,
      w1: read(week, 7), w2: read(week, 14), w3: read(week, 21), w4: read(week, 28),
    })),
  };
}

export async function computeLearningEngagement(db: QueryDb, since: Date, until: Date, ids: string[] | null) {
  const [row] = await db.$queryRaw<{ learners: number; learningDays: number }[]>(Prisma.sql`
    SELECT COUNT(DISTINCT "userId")::int AS learners, COUNT(*)::int AS "learningDays"
    FROM (
      SELECT DISTINCT "userId", (ts + interval '7 hours')::date
      FROM (${learningEvents(since, until, ids)}) e
    ) learner_days
  `);
  // COUNT always returns a row, even for no events. Missing query output is
  // unavailable, not a measured zero.
  if (!row) throw new Error("Learning engagement unavailable");
  return { learners: row.learners, learningDays: row.learningDays };
}
