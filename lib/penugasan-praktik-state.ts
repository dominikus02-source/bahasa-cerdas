// Read-only practice state, shared by task submission and list/PATCH readback.
// Never uses legacy question score/status as a teacher evaluation.
export interface PracticeSubmission {
  status?: string | null;
  praktikUrl?: string | null;
  praktikDinilai?: boolean | null;
  praktikNilai?: number | null;
  praktikCatatan?: string | null;
}

export function practiceReadback(submission: PracticeSubmission | null | undefined) {
  const grade = submission?.praktikNilai;
  const graded = submission?.praktikDinilai === true && typeof grade === "number" &&
    Number.isFinite(grade) && grade >= 0 && grade <= 100;
  if (graded) {
    return { status: "COMPLETED" as const, score: grade, completedAt: null,
      praktikStatus: "DINILAI" as const, hasFeedback: Boolean(submission?.praktikCatatan) };
  }
  let attached = false;
  try {
    const protocol = submission?.praktikUrl ? new URL(submission.praktikUrl).protocol : "";
    attached = protocol === "http:" || protocol === "https:";
  } catch { /* Invalid legacy URL is not a confirmed attachment. */ }
  if (attached) return { status: "IN_PROGRESS" as const, score: null, completedAt: null,
    praktikStatus: "MENUNGGU_NILAI" as const, hasFeedback: false };
  return {
    status: submission?.status === "IN_PROGRESS" || submission?.status === "STARTED" ? "IN_PROGRESS" as const : "ASSIGNED" as const,
    score: null, completedAt: null, praktikStatus: "BELUM_KIRIM" as const, hasFeedback: false,
  };
}
