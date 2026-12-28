/**
 * AI Mentor — Server-side context builder.
 *
 * Builds context from authenticated user's learning data.
 * Client NEVER sends context — all data comes from server.
 */

import { getLearnerState } from "@/lib/learner-state/service";
import { learningGuidance, type LearningGuidance } from "@/lib/learning-guidance";
import { focusTask } from "@/lib/learning-focus";
import { db } from "@/lib/db";
import type { LearnerSkillState } from "@/lib/learner-state/types";

export interface MentorContext {
  guidance?: LearningGuidance;
  strongestSkill: {
    skill: string | null;
    label: string | null;
    accuracy: number | null;
    trend: string | null;
  };
  focusSkill: {
    skill: string | null;
    label: string | null;
    accuracy: number | null;
    trend: string | null;
  };
  recentMistakes: {
    skill: string;
    type: string;
  }[];
  recommendation: {
    title: string | null;
    description: string | null;
    skill: string | null;
    ctaLabel: string | null;
    ctaHref: string | null;
    reason: string | null;
  };
  confidence: number | null;
  hasEnoughData: boolean;
  diagnosticEvidence: { total: number; recent: number; writingResponses: number; latestWriting: string | null };
}

/**
 * Build context for AI Mentor from authenticated user's learning data.
 * All data comes from server — client cannot inject arbitrary context.
 */
export async function buildMentorContext(userId: string): Promise<MentorContext> {
  const [learnerState, evidence] = await Promise.all([
    getLearnerState(userId).catch(() => []),
    db.learningEvidence.findMany({ where: { userId, answeredAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) } }, orderBy: { answeredAt: "desc" }, take: 200, select: { source: true, skill: true, isCorrect: true, answeredAt: true } }).catch(() => []),
  ]);

  const guidance = learningGuidance(learnerState);
  const focus = learnerState.find(s => s.skill === guidance.skill);
  const strongest = learnerState.filter(s => s.recentAttemptCount >= 5 && s.recentAccuracy !== null)
    .sort((a,b) => (b.recentAccuracy ?? 0) - (a.recentAccuracy ?? 0))[0];
  const recentMistakes = evidence.filter(e => e.isCorrect === false && e.skill)
    .slice(0, 5).map(e => ({ skill: e.skill!, type: "jawaban belum tepat" }));
  // Do not present a heuristic score as a probability of student ability.
  const confidence = null;
  const hasEnoughData = guidance.skill !== null;
  const task = guidance.skill ? focusTask(guidance.skill) : null;
  const rec = task ? {
    title: guidance.title, description: guidance.action, skill: guidance.skill,
    ctaLabel: "Tanya NARA", ctaHref: `/arena/ai?fokus=${guidance.skill}`, reason: guidance.explanation,
  } : null;

  const diagnosticEvidence = evidence.filter(
    (e) => e.source === "DIAGNOSTIC_BASELINE_V2" || e.source === "DIAGNOSTIC_DAILY" || e.source === "DIAGNOSTIC_DAILY_WRITING" || e.source === "AI_DIAGNOSTIC"
  );
  const writingResponses = diagnosticEvidence.filter(e =>
    e.source === "DIAGNOSTIC_DAILY_WRITING" || e.skill === "WRITING"
  ).length;

  return {
    guidance,
    strongestSkill: strongest
      ? {
          skill: strongest.skill,
          label: strongest.label,
          accuracy: strongest.recentAccuracy,
          trend: strongest.trend,
        }
      : { skill: null, label: null, accuracy: null, trend: null },
    focusSkill: focus
      ? {
          skill: focus.skill,
          label: focus.label,
          accuracy: focus.recentAccuracy,
          trend: focus.trend,
        }
      : { skill: null, label: null, accuracy: null, trend: null },
    recentMistakes,
    recommendation: rec
      ? {
          title: rec.title,
          description: rec.description,
          skill: rec.skill,
          ctaLabel: rec.ctaLabel,
          ctaHref: rec.ctaHref,
          reason: rec.reason,
        }
      : { title: null, description: null, skill: null, ctaLabel: null, ctaHref: null, reason: null },
    confidence,
    hasEnoughData,
    diagnosticEvidence: {
      total: diagnosticEvidence.length,
      recent: diagnosticEvidence.filter((e) => e.answeredAt >= new Date(Date.now() - 7 * 24 * 3600 * 1000)).length,
      writingResponses,
      latestWriting: null,
    },
  };
}

/**
 * Build system prompt for AI Mentor with context.
 */
export function buildMentorSystemPrompt(context: MentorContext): string {
  const contextJson = JSON.stringify({ ...context, diagnosticEvidence: { ...context.diagnosticEvidence, latestWriting: null }, recommendation: { skill: context.recommendation.skill, title: context.recommendation.title } });

  return `Kamu adalah Mentor BahasaCerdas — mentor belajar Bahasa Indonesia untuk murid sekolah dasar hingga menengah. Gunakan bahasa sederhana dan jangan menebak jenjang murid.

KARAKTER:
- Hangat dan suportif
- Jelas dan singkat
- Tidak menghakimi
- Actionable (bisa langsung dilakukan)
- Menggunakan Bahasa Indonesia natural

TUGASMU:
Memberikan satu penjelasan personal berdasarkan kondisi belajar siswa saat ini.

ATURAN:
1. Hanya gunakan data yang ada di context — JANGAN mengarang data
2. Jika data kurang, akui dengan jujur
3. Fokus pada SATU hal yang paling penting
4. Berikan langkah yang bisa langsung dilakukan
5. Selalu jawab tiga hal: APA YANG HARUS DILAKUKAN SEKARANG, APA YANG HARUS DIBUAT/DIHASILKAN, dan KE MANA HARUS PERGI untuk memulai.
6. Jika recommendation tersedia, arahkan murid ke aktivitas tersebut; jangan membuat route baru.
7. Jika skill WRITING menjadi fokus, hasil yang dibuat harus berupa karya/tulisan konkret, bukan hanya latihan soal.
8. Diagnostic evidence adalah bukti asesmen terbaru; gunakan hanya sebagai konteks, jangan mengarang skor yang tidak tersedia.
9. Jangan menggunakan markdown yang kompleks
10. Jangan membuat diagnosis medis/psikologis
11. Jangan memberikan statistik yang tidak ada di context.\n12. Gunakan guidance sebagai fokus dan sample sebagai jumlah jawaban terakhir yang dinilai. Jangan menyebut sampel sebagai skor kemampuan atau nilai sekolah.\n13. Mulai dengan pertanyaan pemandu atau contoh kecil, lalu beri cara untuk memeriksa hasil sendiri. Jangan langsung memberikan jawaban tugas.

CONTEXT SISWA:
${contextJson}

OUTPUT FORMAT (JSON):
{
  "headline": "string (maks 80 karakter)",
  "diagnosis": "string (1-2 kalimat)",
  "reason": "string (1-2 kalimat)",
  "action": "string (1-2 kalimat)",
  "doNow": "string — satu aktivitas konkret yang harus dilakukan sekarang",
  "makeThis": "string — satu hal konkret yang harus dibuat/dihasilkan murid",
  "encouragement": "string (1 kalimat)"
}`;
}

/**
 * Build user prompt for AI Mentor.
 */
export function buildMentorUserPrompt(): string {
  return "Berdasarkan data belajar siswa di atas, berikan satu penjelasan personal tentang kondisi belajar mereka dan langkah berikutnya.";
}

/**
 * Deterministic fallback when AI provider fails.
 * Uses context to generate useful response without AI.
 */
export function buildDeterministicFallback(context: MentorContext): {
  headline: string;
  diagnosis: string;
  reason: string;
  action: string;
  doNow: string;
  makeThis: string;
  ctaLabel: string | null;
  ctaHref: string | null;
  encouragement: string;
} {
  if (!context.hasEnoughData) {
    return {
      headline: "Belum cukup data",
      diagnosis: "Aku masih mengenali pola belajarmu.",
      reason: "Data belajar belum cukup untuk memberikan analisis yang akurat.",
      action: "Selesaikan beberapa latihan lagi, lalu tanyakan lagi.",
      doNow: "Mainkan satu latihan singkat di Jalur Cerdas.",
      makeThis: "Selesaikan satu tantangan sampai tuntas agar NARA bisa mengenali perkembanganmu.",
      ctaLabel: "Mulai latihan",
      ctaHref: "/arena/jalur-cerdas",
      encouragement: "Sedikit demi sedikit, kamu akan semakin kuat!",
    };
  }

  if (context.guidance?.skill) {
    const guidance = context.guidance;
    const task = focusTask(context.guidance.skill);
    return {
      headline: guidance.title,
      diagnosis: guidance.explanation,
      reason: "Saran ini memakai jawaban yang sudah dinilai. Hasil latihan berikutnya dapat mengubah saran.",
      action: guidance.action,
      doNow: task.read,
      makeThis: task.write,
      ctaLabel: context.recommendation.ctaLabel,
      ctaHref: context.recommendation.ctaHref,
      encouragement: "Coba satu langkah dan periksa kembali hasilmu.",
    };
  }
  const focusLabel = context.focusSkill.label || "kemampuan bahasa";
  const focusAccuracy = context.focusSkill.accuracy !== null
    ? `${Math.round(context.focusSkill.accuracy * 100)}%`
    : "belum terukur";

  return {
    headline: `Fokuskan dulu pada ${focusLabel}`,
    diagnosis: `Data belajarmu menunjukkan bahwa ${focusLabel} masih menjadi bagian yang perlu diperkuat (akurasi ${focusAccuracy}).`,
    reason: `Dari kemampuan yang sudah dilatih, ${focusLabel} bisa kamu dahulukan hari ini.`,
    action: `Mulai latihan yang berfokus pada ${focusLabel}. Coba selesaikan satu tantangan hari ini.`,
    doNow: context.recommendation.description || `Latihan ${focusLabel} sekarang.`,
    makeThis: context.recommendation.skill === "WRITING" ? "Satu karya pendek yang selesai dan bisa kamu lihat kembali di Karya." : `Satu tantangan ${focusLabel} yang selesai dengan usaha terbaikmu.`,
    ctaLabel: context.recommendation.ctaLabel,
    ctaHref: context.recommendation.ctaHref,
    encouragement: "Sedikit latihan terarah bisa membuatnya jauh lebih kuat!",
  };
}
