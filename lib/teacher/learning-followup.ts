import type { LearnerSkillState } from "../learner-state/types";

export const RECENT_EVIDENCE_DAYS = 14;
const RECENT_MIN_ATTEMPTS = 5;
const DAY_MS = 86_400_000;

export type LearningFollowup = {
  learnerId: string;
  reason: "RECENT_DIFFICULTY" | "DECLINING" | "STALE_EVIDENCE" | "NO_EVIDENCE";
  skill: string | null;
  label: string | null;
  correct: number | null;
  attempts: number | null;
  lastPracticedAt: string | null;
};

export type ClassFollowupSummary = {
  examined: number;
  learnersWithEvidence: number;
  learnersWithRecentEvidence: number;
  followups: LearningFollowup[];
};

const dateMs = (date: string | null) => date ? Date.parse(date) : NaN;

function isRecent(state: LearnerSkillState, now: number): boolean {
  const at = dateMs(state.lastPracticedAt);
  return state.attemptCount > 0 && at <= now && at >= now - RECENT_EVIDENCE_DAYS * DAY_MS;
}

export function summarizeClassFollowup(statesByLearner: ReadonlyMap<string, readonly LearnerSkillState[]>, now: number): ClassFollowupSummary {
  let learnersWithEvidence = 0;
  let learnersWithRecentEvidence = 0;
  const followups: LearningFollowup[] = [];
  for (const [learnerId, states] of statesByLearner) {
    const evidence = states.filter((s) => s.attemptCount > 0);
    if (evidence.length) learnersWithEvidence++;
    const recent = evidence.filter((s) => isRecent(s, now));
    if (recent.length) learnersWithRecentEvidence++;

    // One actionable focus per learner. No inference from presence, XP, or sparse answers.
    const focus = recent.filter((s) => s.recentAttemptCount >= RECENT_MIN_ATTEMPTS
      && s.recentAccuracy != null && Number.isFinite(s.recentAccuracy)
      && (s.recentAccuracy < 0.6 || (s.trend === "DECLINING" && s.recentAccuracy < 0.8)))
      .sort((a, b) => (a.recentAccuracy ?? 1) - (b.recentAccuracy ?? 1) || a.skill.localeCompare(b.skill))[0];

    if (focus) {
      followups.push({
        learnerId,
        reason: (focus.recentAccuracy ?? 1) < 0.6 ? "RECENT_DIFFICULTY" : "DECLINING",
        skill: focus.skill, label: focus.label,
        correct: focus.recentCorrectCount, attempts: focus.recentAttemptCount,
        lastPracticedAt: focus.lastPracticedAt,
      });
    } else if (!recent.length) {
      const last = evidence.filter((s) => dateMs(s.lastPracticedAt) <= now)
        .sort((a, b) => dateMs(b.lastPracticedAt) - dateMs(a.lastPracticedAt))[0];
      if (evidence.length && !last) continue; // timestamp unknown; do not infer inactivity.
      followups.push({
        learnerId,
        reason: evidence.length ? "STALE_EVIDENCE" : "NO_EVIDENCE",
        skill: null, label: null, correct: null, attempts: null,
        lastPracticedAt: last?.lastPracticedAt ?? null,
      });
    }
  }
  // Review recent learning signals first, then invitations to collect evidence.
  const order = { RECENT_DIFFICULTY: 0, DECLINING: 1, STALE_EVIDENCE: 2, NO_EVIDENCE: 3 } as const;
  return {
    examined: statesByLearner.size, learnersWithEvidence, learnersWithRecentEvidence,
    followups: followups.sort((a, b) => order[a.reason] - order[b.reason]),
  };
}
