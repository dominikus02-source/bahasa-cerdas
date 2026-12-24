import assert from "node:assert/strict";
import { summarizeClassFollowup, RECENT_EVIDENCE_DAYS } from "../lib/teacher/learning-followup";
import type { LearnerSkillState } from "../lib/learner-state/types";

const now = Date.parse("2026-12-24T07:00:00+07:00");
const days = (n: number) => new Date(now - n * 86_400_000).toISOString();
function state(overrides: Partial<LearnerSkillState> = {}): LearnerSkillState {
  return {
    skill: "READING", label: "Membaca", attemptCount: 20, correctCount: 14,
    accuracy: 0.7, recentAttemptCount: 10, recentCorrectCount: 4, recentAccuracy: 0.4,
    lastPracticedAt: days(1), firstPracticedAt: days(30),
    trend: "DECLINING", confidence: "HIGH", masteryState: "DEVELOPING",
    ...overrides,
  };
}

const learners = new Map<string, LearnerSkillState[]>([
  ["recent-low", [state(), state({ skill: "WRITING", recentAccuracy: 0.3, recentCorrectCount: 3 })]],
  ["declining", [state({ recentAccuracy: 0.7, recentCorrectCount: 7 })]],
  ["strong", [state({ recentAccuracy: 0.9, recentCorrectCount: 9 })]],
  ["sparse", [state({ attemptCount: 3, correctCount: 0, accuracy: 0, recentAttemptCount: 3, recentCorrectCount: 0, recentAccuracy: 0, trend: "INSUFFICIENT_DATA" })]],
  ["old", [state({ lastPracticedAt: days(RECENT_EVIDENCE_DAYS + 1) })]],
  ["empty", [state({ attemptCount: 0, correctCount: 0, accuracy: null, recentAttemptCount: 0, recentCorrectCount: 0, recentAccuracy: null, lastPracticedAt: null, firstPracticedAt: null, trend: "INSUFFICIENT_DATA" })]],
  ["boundary", [state({ lastPracticedAt: days(RECENT_EVIDENCE_DAYS) })]],
  ["unknown-date", [state({ lastPracticedAt: null })]],
  ["future-date", [state({ lastPracticedAt: days(-1) })]],
]);
const result = summarizeClassFollowup(learners, now);
assert.equal(result.examined, 9);
assert.equal(result.learnersWithEvidence, 8);
assert.equal(result.learnersWithRecentEvidence, 5);
assert.deepEqual(result.followups.map((row) => [row.learnerId, row.reason]), [
  ["recent-low", "RECENT_DIFFICULTY"],
  ["boundary", "RECENT_DIFFICULTY"],
  ["declining", "DECLINING"],
  ["old", "STALE_EVIDENCE"],
  ["empty", "NO_EVIDENCE"],
]);
assert.equal(result.followups[0].skill, "WRITING");
assert.equal(result.followups[0].correct, 3);
assert.equal(result.followups[0].attempts, 10);
assert.equal(result.followups.at(-1)?.attempts, null);
assert.deepEqual(summarizeClassFollowup(new Map(), now), {
  examined: 0, learnersWithEvidence: 0, learnersWithRecentEvidence: 0, followups: [],
});
const exact = summarizeClassFollowup(new Map([["stable", [state({ trend: "STABLE", recentAccuracy: 0.6, recentCorrectCount: 6 })]]]), now);
assert.equal(exact.followups.length, 0);
console.log("PASS P11 teacher followup: evidence, sparse data, date boundary, priority, one signal per learner, empty/unknown data");
