import { hasStudentConsentAccess, STUDENT_CONSENT_REQUIRED } from "@/lib/auth/student-consent-access";
import { NextRequest, NextResponse } from "next/server";
import { sessionAuthId } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { sanitizeSoalForStudent } from "@/lib/security";
import { jenisSoal, nilaiJawaban, sajianMurid } from "@/lib/soal/jenis";
import { isMasterBankDeliverable, toDeliverySoal } from "@/lib/question-bank/delivery-gate";
import { LEARNING_EVIDENCE_VERSION } from "@/lib/learning-loop/evidence";
import { withQuizTransaction, isFinalQuizSubmission, safeQuizSubmission, safeCustomOptions, customQuizCorrectIndex } from "@/lib/quiz/assignment-policy";
import { trackAchievement } from "@/lib/gamification/achievement-engine";

function soalUntukMurid(soal: { id: string; text: string; type: string; options: string[]; correctAnswer: string; difficulty?: string } | undefined) {
  if (!soal) return null;
  const aman = sanitizeSoalForStudent(soal);
  if (!aman) return null;
  const jenis = jenisSoal(soal.type);
  const sajian = sajianMurid(soal);
  if (jenis === "ISIAN_SINGKAT") return { ...aman, type: jenis, options: [] };
  if (jenis === "MENJODOHKAN") return { ...aman, type: jenis, options: sajian.options, kanan: sajian.kanan };
  return { ...aman, type: jenis };
}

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

    const assignment = await db.quizAssignment.findUnique({
      where: { id },
      include: {
        quiz: {
          include: {
            questions: {
              orderBy: { orderIndex: "asc" },
            },
          },
        },
        group: { select: { id: true, name: true, isActive: true, teacherId: true } },
      },
    });

    if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });

    const memberships = await db.groupMember.findMany({
      where: { userId: dbUser.id, groupId: assignment.groupId },
    });
    if (memberships.length === 0 || !assignment.group.isActive) {
      return NextResponse.json({ error: "Not a member of this group" }, { status: 403 });
    }

    if (!assignment.isPublished || (assignment.bookCode && (assignment.quiz.status !== "PUBLISHED" || assignment.quiz.creatorId !== assignment.group.teacherId))) {
      return NextResponse.json({ error: "Quiz not published yet" }, { status: 403 });
    }

    const now = new Date();
    if (assignment.dueDate && new Date(assignment.dueDate) < now) {
      return NextResponse.json({ error: "Quiz deadline has passed" }, { status: 403 });
    }

    const existingSub = await db.quizSubmission.findFirst({
      where: {
        assignmentId: id,
        userId: dbUser.id,

      },
      orderBy: { attemptNumber: "desc" },
    });

    if (existingSub && isFinalQuizSubmission(existingSub.status)) {
      if (existingSub.attemptNumber >= assignment.quiz.maxAttempts && assignment.quiz.maxAttempts > 0) {
        return NextResponse.json({ error: "Max attempts reached", submission: safeQuizSubmission(existingSub) }, { status: 403 });
      }
    }

    const soalIds = assignment.quiz.questions.filter(q => q.sourceType === "SOAL").map(q => q.sourceId);
    const soals = soalIds.length > 0 ? await db.soal.findMany({ where: { id: { in: soalIds } } }) : [];

    // P0.6 containment (serve-time): kuis terbit membaca `Soal` live. Bila ada
    // butir MASTER_BANK yang belum lolos review konten, blokir seluruh
    // assignment — jangan pernah menyajikan konten karantina ke murid.
    const blocked = soals.filter(s => s.source === "MASTER_BANK" && !isMasterBankDeliverable(toDeliverySoal(s as any)));
    if (blocked.length > 0 || soals.length !== new Set(soalIds).size) {
      return NextResponse.json({
        error: "Latihan ini berisi soal yang belum lolos verifikasi kualitas dan untuk sementara tidak dapat diakses. Minta gurumu mengirim ulang latihan dengan soal baru (AI Generate).",
        code: "QUIZ_CONTENT_QUARANTINED",
        blockedCount: blocked.length,
      }, { status: 422 });
    }

    const soalMap = new Map(soals.map(s => [s.id, s]));

    const questions = assignment.quiz.questions.map(q => ({
      id: q.id,
      orderIndex: q.orderIndex,
      points: q.points,
      sourceType: q.sourceType,
      sourceId: q.sourceId,
      soal: q.sourceType === "SOAL" ? soalUntukMurid(soalMap.get(q.sourceId)) : null,
      customText: q.customText,
      customType: q.customType,
      customOptions: safeCustomOptions(q.customOptions),
    }));

    const existingAnswers = existingSub?.status === "IN_PROGRESS" ? await db.quizAnswer.findMany({
      where: { submissionId: existingSub.id, quizQuestionId: { in: assignment.quiz.questions.map(q => q.id) } },
      select: { quizQuestionId: true, answerIndex: true, answerText: true },
    }) : [];
    return NextResponse.json({
      assignment: {
        id: assignment.id,
        dueDate: assignment.dueDate,
        notes: assignment.notes,
        group: { id: assignment.group.id, name: assignment.group.name, isActive: assignment.group.isActive },
      },
      quiz: {
        id: assignment.quiz.id,
        title: assignment.quiz.title,
        description: assignment.quiz.description,
        type: assignment.quiz.type,
        timeLimit: assignment.quiz.timeLimit,
        shuffleQuestions: assignment.quiz.shuffleQuestions,
        shuffleOptions: assignment.quiz.shuffleOptions,
        showResults: assignment.quiz.showResults,
        maxAttempts: assignment.quiz.maxAttempts,
      },
      questions,
      existingSubmission: existingSub ? safeQuizSubmission(existingSub) : null,
      existingAnswers,
    });
  } catch (error) {
    console.error("GET /api/murid/quiz/[id] error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

/**
 * A POST must target an actual attempt. Only start creates/resumes an attempt;
 * answer/submit never auto-create. The client carries the exact submission id,
 * so a late retry cannot inadvertently open or grade a later attempt.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authId = await sessionAuthId();
    if (!authId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || !["start", "answer", "submit"].includes(body.action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
    const action = body.action;
    const result = await withQuizTransaction(async tx => {
      const dbUser = await tx.user.findUnique({ where: { supabaseId: authId } });
      if (!dbUser || dbUser.role !== "MURID") return { response: NextResponse.json({ error: "Murid only" }, { status: 403 }) };
      if (!(await hasStudentConsentAccess(dbUser.role, authId, tx))) {
        return { response: NextResponse.json(STUDENT_CONSENT_REQUIRED, { status: 403 }) };
      }
      const assignment = await tx.quizAssignment.findUnique({
        where: { id },
        include: { quiz: { include: { questions: { orderBy: { orderIndex: "asc" } } } }, group: { select: { isActive: true, teacherId: true } } },
      });
      if (!assignment) return { response: NextResponse.json({ error: "Assignment not found" }, { status: 404 }) };
      const membership = await tx.groupMember.findUnique({
        where: { groupId_userId: { groupId: assignment.groupId, userId: dbUser.id } },
      });
      if (!membership || !assignment.group.isActive || !assignment.isPublished || (assignment.bookCode && (assignment.quiz.status !== "PUBLISHED" || assignment.quiz.creatorId !== assignment.group.teacherId))) {
        return { response: NextResponse.json({ error: "Tugas tidak tersedia untuk kelas ini." }, { status: 403 }) };
      }
      const now = new Date();
      const latest = await tx.quizSubmission.findFirst({
        where: { assignmentId: id, userId: dbUser.id },
        orderBy: { attemptNumber: "desc" },
      });
      // Prefer an explicit submission id for mutations. No arbitrary
      // submission id, no automatic start, no stale attempt overwrites.
      let active = latest;
      if (action !== "start") {
        if (typeof body.submissionId === "string" && body.submissionId) {
          active = await tx.quizSubmission.findFirst({
            where: { id: body.submissionId, assignmentId: id, userId: dbUser.id },
          });
        } else {
          // Cached WebView/browser JS from before this API contract may omit
          // submissionId. Only the sole existing first attempt is unambiguous;
          // never create here, and never bind an id-less request to a retake.
          const unambiguousLegacy = body.submissionId === undefined &&
            latest?.attemptNumber === 1 &&
            await tx.quizSubmission.count({ where: { assignmentId: id, userId: dbUser.id } }) === 1;
          if (!unambiguousLegacy) {
            return { response: NextResponse.json({ error: "Muat ulang halaman untuk melanjutkan sesi kuis." }, { status: 409 }) };
          }
          active = latest;
        }
        if (!active) return { response: NextResponse.json({ error: "Submission not found" }, { status: 404 }) };
        if (action === "submit" && isFinalQuizSubmission(active.status)) {
          const submission = safeQuizSubmission(active);
          // A successful submit can be safely retried after the deadline;
          // this branch performs no writes and never re-grades the attempt.
          return { response: NextResponse.json({ submission, score: submission.score, correctCount: submission.correctCount, wrongCount: submission.wrongCount, skippedCount: submission.skippedCount, pointsEarned: submission.pointsEarned, pointsTotal: submission.pointsTotal, replayed: true }) };
        }
        if (active.status !== "IN_PROGRESS" || latest?.id !== active.id) {
          return { response: NextResponse.json({ error: "Sesi kuis sudah berakhir. Muat ulang halaman." }, { status: 409 }) };
        }
      }
      if (assignment.dueDate && new Date(assignment.dueDate) < now) {
        return { response: NextResponse.json({ error: "Quiz deadline has passed" }, { status: 403 }) };
      }

      const questions = assignment.quiz.questions;
      if (!questions.length) return { response: NextResponse.json({ error: "Kuis belum memiliki soal." }, { status: 422 }) };
      const soalIds = [...new Set(questions.filter(q => q.sourceType === "SOAL").map(q => q.sourceId))];
      const soals = soalIds.length ? await tx.soal.findMany({ where: { id: { in: soalIds } } }) : [];
      const soalMap = new Map(soals.map(s => [s.id, s]));
      const blocked = soals.filter(s => s.source === "MASTER_BANK" && !isMasterBankDeliverable(toDeliverySoal(s as any)));
      if (blocked.length > 0 || soals.length !== soalIds.length) {
        return { response: NextResponse.json({ error: "Latihan belum dapat diakses. Minta guru memperbarui soal.", code: "QUIZ_CONTENT_QUARANTINED", blockedCount: blocked.length }, { status: 422 }) };
      }

      if (action === "start") {
        const expected = body.attemptNumber;
        const latestNumber = latest?.attemptNumber ?? 0;
        const canResume = latest?.status === "IN_PROGRESS" || latest?.status === "NOT_STARTED";
        const desired = canResume ? latestNumber : latestNumber + 1;
        // Old clients may resume the first attempt, but an intentional retry
        // after a final attempt must use the explicit next attempt number.
        if ((expected === undefined && latestNumber > 0 && !canResume) ||
            (expected !== undefined && (!Number.isInteger(expected) || expected !== desired))) {
          return { response: NextResponse.json({ error: "Sesi kuis berubah. Muat ulang halaman." }, { status: 409 }) };
        }
        if (assignment.quiz.maxAttempts > 0 && desired > assignment.quiz.maxAttempts) {
          return { response: NextResponse.json({ error: "Max attempts reached" }, { status: 403 }) };
        }
        if (latest?.status === "IN_PROGRESS") return { response: NextResponse.json({ submission: safeQuizSubmission(latest), resumed: true }) };
        if (latest?.status === "NOT_STARTED") {
          const submission = await tx.quizSubmission.update({
            where: { id: latest.id }, data: { status: "IN_PROGRESS", startedAt: now },
          });
          return { response: NextResponse.json({ submission: safeQuizSubmission(submission), resumed: true }) };
        }
        const submission = await tx.quizSubmission.create({
          data: { assignmentId: id, userId: dbUser.id, status: "IN_PROGRESS", attemptNumber: desired, startedAt: now },
        });
        return { response: NextResponse.json({ submission: safeQuizSubmission(submission) }, { status: 201 }) };
      }

      if (!active || (assignment.quiz.maxAttempts > 0 && active.attemptNumber > assignment.quiz.maxAttempts)) {
        return { response: NextResponse.json({ error: "Max attempts reached" }, { status: 403 }) };
      }
      if (action === "answer") {
        if (assignment.quiz.timeLimit && active.startedAt && now.getTime() >= active.startedAt.getTime() + assignment.quiz.timeLimit * 60000) {
          return { response: NextResponse.json({ error: "Waktu kuis telah habis. Kumpulkan jawaban yang tersimpan." }, { status: 403 }) };
        }
        const { quizQuestionId, answerIndex, answerText } = body;
        const question = typeof quizQuestionId === "string" && questions.find(q => q.id === quizQuestionId);
        if (!question) return { response: NextResponse.json({ error: "Soal bukan bagian dari kuis ini." }, { status: 400 }) };
        if ((answerIndex !== undefined && answerIndex !== null && (!Number.isInteger(answerIndex) || answerIndex < 0)) ||
            (answerText !== undefined && answerText !== null && (typeof answerText !== "string" || answerText.length > 4000))) {
          return { response: NextResponse.json({ error: "Jawaban tidak valid." }, { status: 400 }) };
        }
        const source = question.sourceType === "SOAL" ? soalMap.get(question.sourceId) : null;
        const options = source ? source.options : Array.isArray(question.customOptions) ? question.customOptions : [];
        if (answerIndex != null && answerIndex >= options.length) {
          return { response: NextResponse.json({ error: "Pilihan jawaban tidak valid." }, { status: 400 }) };
        }
        const answers = await tx.quizAnswer.findMany({
          where: { submissionId: active.id, quizQuestionId: question.id }, take: 2,
        });
        // Existing duplicate legacy rows are not silently deduplicated.
        if (answers.length > 1 || answers.some(a => a.manuallyGraded)) {
          return { response: NextResponse.json({ error: "Jawaban perlu diperiksa guru." }, { status: 409 }) };
        }
        const data = { answerIndex: answerIndex ?? null, answerText: answerText || null };
        const answer = answers[0]
          ? await tx.quizAnswer.update({ where: { id: answers[0].id }, data })
          : await tx.quizAnswer.create({ data: { submissionId: active.id, quizQuestionId: question.id, ...data } });
        return { response: NextResponse.json({ answer: { id: answer.id, quizQuestionId: answer.quizQuestionId, answerIndex: answer.answerIndex, answerText: answer.answerText } }) };
      }

      // The only remaining action is submit; all scoring and evidence writes
      // use this same transaction. Serializability prevents a concurrent
      // answer/manual grade from being overwritten by a stale submit.
      const answers = await tx.quizAnswer.findMany({ where: { submissionId: active.id } });
      const seen = new Set<string>();
      const byQuestion = new Map(questions.map(q => [q.id, q]));
      for (const a of answers) {
        if (!byQuestion.has(a.quizQuestionId) || seen.has(a.quizQuestionId) || a.manuallyGraded) {
          return { response: NextResponse.json({ error: "Jawaban perlu diperiksa guru." }, { status: 409 }) };
        }
        seen.add(a.quizQuestionId);
      }
      let correctCount = 0, wrongCount = 0, skippedCount = 0, pointsEarned = 0, pointsTotal = 0;
      let pendingManual = false;
      for (const qq of questions) {
        pointsTotal += qq.points;
        const answer = answers.find(a => a.quizQuestionId === qq.id);
        if (!answer || (answer.answerIndex === null && !answer.answerText?.trim())) {
          skippedCount++;
          continue;
        }
        const source = qq.sourceType === "SOAL" ? soalMap.get(qq.sourceId) : null;
        const customIndex = source ? null : customQuizCorrectIndex(qq);
        const isCorrect = source
          ? nilaiJawaban(source, { answerIndex: answer.answerIndex, answerText: answer.answerText })
          : customIndex !== null ? answer.answerIndex === customIndex : null;
        if (isCorrect === null) { pendingManual = true; continue; }
        if (isCorrect) { correctCount++; pointsEarned += qq.points; } else wrongCount++;
        await tx.quizAnswer.update({
          where: { id: answer.id }, data: { isCorrect, pointsEarned: isCorrect ? qq.points : 0 },
        });
      }
      const activeId = active.id;
      const finalAnswers = await tx.quizAnswer.findMany({
        where: { submissionId: activeId },
        select: { quizQuestionId: true, answerIndex: true, answerText: true, isCorrect: true, pointsEarned: true },
      });
      const finalByQuestion = new Map(finalAnswers.map(a => [a.quizQuestionId, a]));
      // Same approved BANK_SOAL skill policy as before; no fabricated metadata.
      const kodeSoals = [...new Set(soals.map(s => s.kodeSoal).filter((k): k is string => Boolean(k)))];
      const metaRows = kodeSoals.length ? await tx.questionMetadata.findMany({
        where: { source: "BANK_SOAL", status: "APPROVED", skill: { not: null }, questionId: { in: kodeSoals } },
        select: { questionId: true, skill: true, difficulty: true },
      }) : [];
      const metaByKode = new Map(metaRows.map(m => [m.questionId, m]));
      const classroomEvidence = questions.flatMap(q => {
        const answer = finalByQuestion.get(q.id);
        const soal = q.sourceType === "SOAL" ? soalMap.get(q.sourceId) : null;
        if (!soal?.kodeSoal) return [];
        const meta = metaByKode.get(soal.kodeSoal);
        if (!meta?.skill || !["READING", "WRITING", "LISTENING", "SPEAKING", "GRAMMAR", "VOCABULARY", "LITERATURE"].includes(meta.skill)) return [];
        const selectedAnswer = answer ? answer.answerIndex !== null ? String(answer.answerIndex) : answer.answerText || null : null;
        return [{
          userId: dbUser.id, source: "BANK_SOAL", activityId: activeId, questionId: soal.kodeSoal,
          selectedAnswer, isCorrect: answer?.isCorrect ?? null, score: answer?.pointsEarned ?? 0,
          skill: meta.skill as import("@prisma/client").LearningSkillType, difficulty: meta.difficulty ?? null,
          metadata: { version: LEARNING_EVIDENCE_VERSION, sourceType: q.sourceType, sourceId: q.sourceId, aktivitas: "CLASSROOM_QUIZ" },
        }];
      });
      // Delete/create evidence inside the same transaction as final score.
      await tx.learningEvidence.deleteMany({ where: { userId: dbUser.id, source: { in: ["LATIHAN", "BANK_SOAL"] }, activityId: activeId } });
      if (classroomEvidence.length) await tx.learningEvidence.createMany({ data: classroomEvidence, skipDuplicates: true });
      const score = !pendingManual && pointsTotal > 0 ? (pointsEarned / pointsTotal) * 100 : null;
      const timeSpent = active.startedAt ? Math.max(0, Math.floor((now.getTime() - active.startedAt.getTime()) / 1000)) : 0;
      const updated = await tx.quizSubmission.update({
        where: { id: active.id },
        data: { status: "SUBMITTED", submittedAt: now, score, pointsEarned, pointsTotal, correctCount, wrongCount, skippedCount, timeSpent },
      });
      return { completedUserId: dbUser.id, response: NextResponse.json({ submission: safeQuizSubmission(updated), score, correctCount, wrongCount, skippedCount, pointsEarned, pointsTotal }) };
    });
    if ("completedUserId" in result && result.completedUserId) {
      trackAchievement(result.completedUserId, "ach-kuis-10").catch(() => {});
      trackAchievement(result.completedUserId, "ach-kuis-100").catch(() => {});
    }
    return result.response;
  } catch (error) {
    console.error("POST /api/murid/quiz/[id] error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
