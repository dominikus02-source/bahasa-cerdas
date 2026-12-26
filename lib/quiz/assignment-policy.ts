import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/**
 * Serializable transactions close the read/create windows for attempts and
 * answers without adding a migration. A concurrent Prisma serialization
 * conflict or duplicate unique attempt is retried only after rollback.
 */
export async function withQuizTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(work, { isolationLevel: "Serializable" });
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
      if (attempt >= 2 || (code !== "P2034" && code !== "P2002")) throw error;
    }
  }
}

export function isFinalQuizSubmission(status: string) {
  return status === "SUBMITTED" || status === "GRADED" || status === "LATE";
}

export function safeQuizSubmission<T extends {
  id: string; status: string; attemptNumber: number;
  startedAt: Date | null; submittedAt: Date | null; gradedAt: Date | null;
  score: number | null; pointsEarned: number | null; pointsTotal: number | null;
  correctCount: number; wrongCount: number; skippedCount: number; timeSpent: number | null;
}>(row: T) {
  return {
    id: row.id, status: row.status, attemptNumber: row.attemptNumber,
    startedAt: row.startedAt, submittedAt: row.submittedAt, gradedAt: row.gradedAt,
    score: row.score, pointsEarned: row.pointsEarned, pointsTotal: row.pointsTotal,
    correctCount: row.correctCount, wrongCount: row.wrongCount, skippedCount: row.skippedCount,
    timeSpent: row.timeSpent,
  };
}

/** Custom option payloads may be arbitrary JSON; only student-visible text
 * may cross the boundary, never flags, scoring metadata or embedded keys. */
export function safeCustomOptions(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.map(item => typeof item === "string" ? item :
    item && typeof item === "object" && "text" in item && typeof item.text === "string" ? item.text : "");
}


/** Only an explicit in-range canonical custom option index is auto-gradable.
 * Free text, legacy labels and keyless custom prompts stay for teacher review. */
export function customQuizCorrectIndex(question: { customAnswer: string | null; customOptions: unknown }): number | null {
  const options = safeCustomOptions(question.customOptions);
  const key = question.customAnswer;
  if (!options || options.length < 2 || options.some(option => !option.trim()) || key == null || !/^(?:0|[1-9]\d*)$/.test(key)) return null;
  const index = Number(key);
  return Number.isSafeInteger(index) && index < options.length ? index : null;
}
