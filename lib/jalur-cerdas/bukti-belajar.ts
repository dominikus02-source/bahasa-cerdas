import { createHash, randomUUID } from "node:crypto"
import { db } from "@/lib/db"
import { LEARNING_EVIDENCE_VERSION } from "@/lib/learning-loop/evidence"

type Bukti = {
  userId: string
  source: "JALUR_CERDAS"
  activityId: string
  questionId: string
  selectedAnswer: string
  isCorrect: boolean
  question: { id: string; tipe?: string }
}

// One atomic write. The latest answer remains available for completion.
// Only server-scored outcomes are retained at milestones, never extra answer text.
export async function upsertLearningEvidenceJalur(input: Bukti) {
  const item = createHash("sha256").update(JSON.stringify(input.question)).digest("hex")
  const metadata = JSON.stringify({
    version: LEARNING_EVIDENCE_VERSION,
    questionType: input.question.tipe ?? null,
    jalurV1: { item, first: input.isCorrect },
  })
  await db.$executeRaw`
    INSERT INTO "LearningEvidence" AS e
      (id, "userId", source, "activityId", "questionId", "selectedAnswer",
       "isCorrect", score, metadata, "createdAt", "answeredAt", "updatedAt")
    VALUES (${randomUUID()}, ${input.userId}, ${input.source}, ${input.activityId},
      ${input.questionId}, ${input.selectedAnswer}, ${input.isCorrect},
      ${input.isCorrect ? 1 : 0}, ${metadata}::jsonb,
      statement_timestamp() AT TIME ZONE 'UTC', statement_timestamp() AT TIME ZONE 'UTC',
      statement_timestamp() AT TIME ZONE 'UTC')
    ON CONFLICT ("userId", source, "activityId", "questionId") DO UPDATE SET
      "selectedAnswer" = excluded."selectedAnswer", "isCorrect" = excluded."isCorrect",
      score = excluded.score, "answeredAt" = excluded."answeredAt", "updatedAt" = excluded."updatedAt",
      metadata = CASE
        -- Legacy evidence has no trustworthy first answer. Never infer it.
        WHEN e.metadata->'jalurV1' IS NULL THEN e.metadata
        WHEN e.metadata #>> '{jalurV1,item}' IS DISTINCT FROM excluded.metadata #>> '{jalurV1,item}'
          THEN jsonb_set(e.metadata, '{jalurV1,changed}', 'true'::jsonb)
        WHEN e.metadata #> '{jalurV1,changed}' IS NOT NULL THEN e.metadata
        ELSE jsonb_set(e.metadata, '{jalurV1}', (e.metadata->'jalurV1')
          || CASE WHEN e.metadata #> '{jalurV1,first}' = 'false'::jsonb
                    AND excluded."isCorrect" AND e.metadata #> '{jalurV1,correctedAt}' IS NULL
                  THEN jsonb_build_object('correctedAt', excluded."answeredAt") ELSE '{}'::jsonb END
          || CASE WHEN excluded."answeredAt" >= e."createdAt" + interval '7 days'
                    AND e.metadata #> '{jalurV1,review}' IS NULL
                  THEN jsonb_build_object('review', excluded."isCorrect", 'reviewAt', excluded."answeredAt")
                  ELSE '{}'::jsonb END)
      END
  `
}
