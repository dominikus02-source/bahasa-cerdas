-- Read only. One row per first-answer week (WIB). Only mature student-item pairs.
-- Paired accuracy compares the same items, not transfer to unseen questions.
WITH mature AS (
  SELECT date_trunc('week', e."createdAt" + interval '7 hours')::date AS week_wib,
         e."userId", e.metadata->'jalurV1' AS m
  FROM "LearningEvidence" e JOIN "User" u ON u.id = e."userId"
  WHERE e.source = 'JALUR_CERDAS' AND u.role = 'MURID'
    AND e."createdAt" <= (statement_timestamp() AT TIME ZONE 'UTC') - interval '7 days'
    AND jsonb_typeof(e.metadata #> '{jalurV1,first}') = 'boolean'
    AND e.metadata #> '{jalurV1,changed}' IS NULL
), outcomes AS (
  SELECT week_wib, "userId", (m->>'first')::boolean AS initial,
         (m->>'review')::boolean AS review, m ? 'correctedAt' AS corrected
  FROM mature
)
SELECT week_wib, count(DISTINCT "userId") AS students, count(*) AS eligible,
       count(*) FILTER (WHERE NOT initial) AS initially_wrong,
       count(*) FILTER (WHERE corrected) AS ever_corrected,
       count(DISTINCT "userId") FILTER (WHERE review IS NOT NULL) AS returning_students,
       count(review) AS paired, round(100.0 * count(review) / count(*), 1) AS coverage_pct,
       round(100 * avg(initial::int) FILTER (WHERE review IS NOT NULL), 1) AS paired_initial_pct,
       round(100 * avg(review::int), 1) AS paired_review_pct,
       count(*) FILTER (WHERE NOT initial AND review) AS wrong_to_right,
       count(*) FILTER (WHERE initial AND NOT review) AS right_to_wrong
FROM outcomes GROUP BY week_wib ORDER BY week_wib DESC;
