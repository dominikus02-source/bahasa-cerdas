import assert from "node:assert/strict"
import { summarizeQuizAttempts } from "../lib/teacher/gradebook-quiz-scores.ts"

const attempt = (userId, attemptNumber, status, score = null, hasPendingManualAnswer = false) =>
  ({ userId, attemptNumber, status, score, hasPendingManualAnswer })
const summary = rows =>
  Object.fromEntries(summarizeQuizAttempts(rows).map(({ userId, result }) => [userId, result]))

assert.deepEqual(summary([
  attempt("zero", 1, "SUBMITTED", 0),
  attempt("score-preserved", 1, "SUBMITTED", 87.5),
  attempt("score-preserved", 2, "IN_PROGRESS"),
  attempt("ongoing", 1, "IN_PROGRESS"),
  attempt("unstarted", 1, "NOT_STARTED"),
  attempt("awaiting-score", 1, "SUBMITTED"),
]), {
  zero: { state: "scored", score: 0 },
  "score-preserved": { state: "scored", score: 87.5 },
  ongoing: { state: "in-progress" },
  "awaiting-score": { state: "manual-review" },
})

// Same mixed quiz: skipped essay must not hide another student's valid score.
assert.deepEqual(summary([
  attempt("essay-skipped", 1, "SUBMITTED", 0),
  attempt("essay-answered", 1, "SUBMITTED", 0, true),
  attempt("essay-graded", 1, "GRADED", 76),
]), {
  "essay-skipped": { state: "scored", score: 0 },
  "essay-answered": { state: "manual-review" },
  "essay-graded": { state: "scored", score: 76 },
})
assert.deepEqual(summary([
  attempt("retry", 2, "GRADED", 80),
  attempt("retry", 3, "SUBMITTED", 20, true),
  attempt("retry", 4, "IN_PROGRESS"),
]), { retry: { state: "manual-review" } })
assert.deepEqual(summary([attempt("retry", 3, "SUBMITTED", 20), attempt("retry", 2, "GRADED", 80)]), {
  retry: { state: "scored", score: 20 },
})
console.log("Gradebook quiz scores: 4 synthetic scenarios passed")
