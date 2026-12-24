import { hasSkill, SKILLS, type SkillId } from "./question-metadata/taxonomy";
import type { LearnerSkillState } from "./learner-state/types";
import { focusTask } from "./learning-focus";

const DAY = 86400000;
export const REVIEW_AFTER_DAYS = 7;
const MIN_SAMPLE = 5;
export type LearningGuidance = {
  kind: "START" | "PRACTICE" | "REVIEW" | "EXTEND";
  skill: SkillId | null;
  title: string;
  explanation: string;
  action: string;
  sample: { correct: number; total: number } | null;
};

export function learningGuidance(states: readonly LearnerSkillState[] | null | undefined, now: number = Date.now()): LearningGuidance {
  const candidates = (states ?? []).flatMap(state => {
    const last = state.lastPracticedAt ? Date.parse(state.lastPracticedAt) : NaN;
    if (!hasSkill(state.skill) || !Number.isFinite(last) || last > now
        || !Number.isInteger(state.recentAttemptCount) || state.recentAttemptCount < MIN_SAMPLE
        || !Number.isInteger(state.recentCorrectCount) || state.recentCorrectCount < 0 || state.recentCorrectCount > state.recentAttemptCount) return [];
    const age = Math.floor((now - last) / DAY);
    const ratio = state.recentCorrectCount / state.recentAttemptCount;
    const kind = age >= REVIEW_AFTER_DAYS ? "REVIEW" : ratio < 0.8 || state.masteryState !== "PROFICIENT" ? "PRACTICE" : "EXTEND";
    // Newly observed gaps get attention first, then refresh older evidence.
    const rank = kind === "PRACTICE" && ratio < 0.8 ? 0 : kind === "REVIEW" ? 1 : kind === "PRACTICE" ? 2 : 3;
    return [{ state, skill: state.skill, age, ratio, kind, rank, last }] as const;
  }).sort((a, b) => a.rank - b.rank || a.ratio - b.ratio || a.last - b.last || a.skill.localeCompare(b.skill));
  const chosen = candidates[0];
  if (!chosen) return {
    kind: "START", skill: null, title: "Mulai dari satu latihan",
    explanation: "Belum ada cukup jawaban yang dinilai pada satu keterampilan. Latihan berikutnya membantu menentukan saran yang lebih sesuai.",
    action: "Pilih satu unit Jalur Cerdas dan coba jawab sendiri.", sample: null,
  };
  const { state, skill, age, kind } = chosen;
  const label = SKILLS[skill];
  const sample = { correct: state.recentCorrectCount, total: state.recentAttemptCount };
  const observed = `${sample.correct} dari ${sample.total} jawaban terakhir yang dinilai sudah tepat.`;
  const explanation = kind === "REVIEW" ? `${observed} Sudah ${age} hari sejak latihan terakhir untuk keterampilan ini. Coba ingat kembali tanpa melihat jawaban.`
    : kind === "EXTEND" ? `${observed} Coba gunakan kemampuan ini dalam contoh yang berbeda.`
    : `${observed} Periksa langkahmu, lalu coba soal atau contoh baru.`;
  return {
    kind, skill,
    title: kind === "REVIEW" ? `Segarkan ${label.toLowerCase()}` : kind === "EXTEND" ? `Terapkan ${label.toLowerCase()}` : `Latih ${label.toLowerCase()}`,
    explanation, action: focusTask(skill).read, sample,
  };
}
