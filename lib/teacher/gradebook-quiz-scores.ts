type Attempt = {
  userId: string
  attemptNumber: number
  status: string
  score: number | null
  hasPendingManualAnswer: boolean
}

export type QuizDisplayScore =
  | { state: "scored"; score: number }
  | { state: "manual-review" }
  | { state: "in-progress" }

export function summarizeQuizAttempts(attempts: Attempt[]) {
  const latestByUser = new Map<string, Attempt>()
  const isSubmitted = (attempt: Attempt) => attempt.status === "SUBMITTED" || attempt.status === "GRADED"
  for (const attempt of attempts) {
    if (!isSubmitted(attempt) && attempt.status !== "IN_PROGRESS") continue
    const previous = latestByUser.get(attempt.userId)
    if (!previous || (isSubmitted(attempt) && !isSubmitted(previous)) ||
        (isSubmitted(attempt) === isSubmitted(previous) && attempt.attemptNumber > previous.attemptNumber)) {
      latestByUser.set(attempt.userId, attempt)
    }
  }
  return Array.from(latestByUser, ([userId, attempt]): { userId: string; result: QuizDisplayScore } => {
    if (attempt.status === "IN_PROGRESS") return { userId, result: { state: "in-progress" } }
    if ((attempt.status === "SUBMITTED" && attempt.hasPendingManualAnswer) || attempt.score === null || !Number.isFinite(attempt.score)) {
      return { userId, result: { state: "manual-review" } }
    }
    return { userId, result: { state: "scored", score: attempt.score } }
  })
}
