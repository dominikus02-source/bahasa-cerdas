-- Additive only; legacy assignment rows remain NULL.
ALTER TABLE "QuizAssignment" ADD COLUMN "bookCode" TEXT;
CREATE INDEX "QuizAssignment_bookCode_idx" ON "QuizAssignment"("bookCode");
