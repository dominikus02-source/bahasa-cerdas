import { hasStudentConsentAccess, STUDENT_CONSENT_REQUIRED } from "@/lib/auth/student-consent-access";
import { NextRequest, NextResponse } from "next/server";
import { sessionAuthId } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { sanitizeSoalForStudent } from "@/lib/security";
import { correctOptionIndex } from "@/lib/soal/answer-key";
import { tampilkanKunci } from "@/lib/soal/jenis";
import { isMasterBankDeliverable, toDeliverySoal } from "@/lib/question-bank/delivery-gate";
import { isFinalQuizSubmission, safeQuizSubmission, safeCustomOptions, customQuizCorrectIndex } from "@/lib/quiz/assignment-policy";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authId = await sessionAuthId();
    if (!authId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const dbUser = await db.user.findUnique({ where: { supabaseId: authId } });
    if (!dbUser || dbUser.role !== "MURID") return NextResponse.json({ error: "Murid only" }, { status: 403 });
    if (!(await hasStudentConsentAccess(dbUser.role, authId))) {
      return NextResponse.json(STUDENT_CONSENT_REQUIRED, { status: 403 });
    }

    const submission = await db.quizSubmission.findUnique({
      where: { id },
      include: {
        assignment: {
          include: {
            group: { select: { isActive: true, teacherId: true } },
            quiz: {
              include: {
                questions: {
                  orderBy: { orderIndex: "asc" },
                },
              },
            },
          },
        },
        answers: {
          orderBy: { quizQuestionId: "asc" },
        },
      },
    });

    if (!submission || submission.userId !== dbUser.id) {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    // Result history is private to its owner. Never expose an active attempt,
    // raw quiz question rows, or keys after the teacher hides detail.
    const isPostSubmit = isFinalQuizSubmission(submission.status);
    if (!isPostSubmit) return NextResponse.json({ error: "Kuis belum dikumpulkan." }, { status: 403 });
    const membership = await db.groupMember.findUnique({
      where: { groupId_userId: { groupId: submission.assignment.groupId, userId: dbUser.id } },
    });
    const quiz = submission.assignment.quiz;
    const showDetailedResults = Boolean(membership && submission.assignment.group.isActive && submission.assignment.isPublished && quiz.showResults && (!submission.assignment.bookCode || (quiz.status === "PUBLISHED" && quiz.creatorId === submission.assignment.group.teacherId)));
    const showAnswerKeys = showDetailedResults && quiz.showCorrectAnswer;
    const summary = { ...safeQuizSubmission(submission), passingScore: quiz.passingScore ?? 70, showDetailedResults, showAnswerKeys };
    // Keep own score history after class departure/archive/unpublish without
    // returning quiz content or keys.
    if (!showDetailedResults) return NextResponse.json({ submission: { ...summary, answers: [] } });

    // Enrich answers with soal data
    const soalIds = submission.assignment.quiz.questions
      .filter(q => q.sourceType === "SOAL")
      .map(q => q.sourceId);

    const soals = soalIds.length > 0 ? await db.soal.findMany({ where: { id: { in: soalIds } } }) : [];

    // P0.6 containment (serve-time): hasil juga membaca `Soal` live. Jangan
    // menyajikan ulang butir MASTER_BANK yang belum lolos review konten.
    const blocked = soals.filter(s => s.source === "MASTER_BANK" && !isMasterBankDeliverable(toDeliverySoal(s as any)));
    if (blocked.length > 0) {
      return NextResponse.json({
        error: "Hasil latihan ini berisi soal yang belum lolos verifikasi kualitas dan untuk sementara tidak dapat ditampilkan.",
        code: "QUIZ_CONTENT_QUARANTINED",
        blockedCount: blocked.length,
      }, { status: 422 });
    }

    const soalMap = new Map(soals.map(s => [s.id, s]));

    const enrichedAnswers = submission.answers.flatMap(a => {
      const quizQ = submission.assignment.quiz.questions.find(q => q.id === a.quizQuestionId);
      if (!quizQ) return []; // exclude legacy foreign-question rows
      const soal = quizQ.sourceType === "SOAL" ? soalMap.get(quizQ.sourceId) : null;
      const safeSoal = soal ? sanitizeSoalForStudent(soal) : null;
      const customIndex = quizQ.sourceType === "CUSTOM" ? customQuizCorrectIndex(quizQ) : null;
      return [{
        id: a.id, quizQuestionId: a.quizQuestionId,
        answerIndex: a.answerIndex, answerText: a.answerText,
        isCorrect: showAnswerKeys ? a.isCorrect : null,
        pointsEarned: showAnswerKeys ? a.pointsEarned : null,
        timeSpent: a.timeSpent,
        question: {
          sourceType: quizQ.sourceType, sourceId: quizQ.sourceId,
          customText: quizQ.customText,
          customOptions: safeCustomOptions(quizQ.customOptions),
          orderIndex: quizQ.orderIndex,
          ...(showAnswerKeys && customIndex !== null ? { customCorrectAnswer: customIndex } : {}),
          soal: safeSoal ? {
            ...safeSoal,
            ...(showAnswerKeys && soal ? {
              correctOptionIndex: correctOptionIndex(soal.options, soal.correctAnswer),
              kunciTampil: tampilkanKunci(soal),
            } : {}),
          } : null,
        },
      }];
    });

    return NextResponse.json({ submission: { ...summary, answers: enrichedAnswers } });
  } catch (error) {
    console.error("GET /api/murid/quiz/submission/[id] error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
