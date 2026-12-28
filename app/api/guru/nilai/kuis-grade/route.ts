import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { upsertNilaiOtomatis } from "@/lib/penilaian/upsert-nilai";
import { withQuizTransaction } from "@/lib/quiz/assignment-policy";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const dbUser = await db.user.findUnique({ where: { supabaseId: user.id } });
    if (!dbUser || !isTeacherOrStudent(dbUser)) {
      return NextResponse.json({ error: "Hanya guru" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const groupId = searchParams.get("groupId");
    if (!groupId) return NextResponse.json({ error: "groupId required" }, { status: 400 });

    const group = await db.group.findUnique({ where: { id: groupId }, select: { teacherId: true, isActive: true } });
    if (!group || !group.isActive || group.teacherId !== dbUser.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Fetch all SUBMITTED quiz submissions for this group with answers
    const submissions = await db.quizSubmission.findMany({
      where: {
        assignment: { groupId },
        status: "SUBMITTED",
      },
      include: {
        user: { select: { id: true, fullName: true, avatar: true } },
        assignment: { include: { quiz: { select: { title: true } } } },
        answers: {
          include: {
            quizQuestion: { select: { id: true, customText: true, customOptions: true, customAnswer: true, points: true } },
          },
        },
      },
      orderBy: { submittedAt: "desc" },
    });

    return NextResponse.json({ submissions });
  } catch (error) {
    console.error("GET /api/guru/nilai/kuis-grade error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => null);
    const submissionId = body?.submissionId;
    const answers: unknown = body?.answers;
    if (typeof submissionId !== "string" || !submissionId || !Array.isArray(answers) || !answers.length || answers.length > 500) {
      return NextResponse.json({ error: "submissionId dan answers wajib" }, { status: 400 });
    }
    return await withQuizTransaction(async tx => {
      const dbUser = await tx.user.findUnique({ where: { supabaseId: user.id } });
      if (!dbUser || !isTeacherOrStudent(dbUser)) return NextResponse.json({ error: "Hanya guru" }, { status: 403 });
      const submission = await tx.quizSubmission.findUnique({
        where: { id: submissionId },
        include: {
          answers: true,
          assignment: { include: {
            group: { select: { teacherId: true, isActive: true } },
            quiz: { include: { questions: { select: { id: true, points: true } } } },
          } },
        },
      });
      if (!submission || submission.assignment.group.teacherId !== dbUser.id || !submission.assignment.group.isActive) {
        return NextResponse.json({ error: "Submission not found" }, { status: 404 });
      }
      if (submission.status !== "SUBMITTED" && submission.status !== "GRADED") {
        return NextResponse.json({ error: "Kuis belum dikumpulkan." }, { status: 409 });
      }
      const questions = submission.assignment.quiz.questions;
      const qById = new Map(questions.map(q => [q.id, q]));
      const byAnswerId = new Map(submission.answers.map(a => [a.id, a]));
      const seenQuestions = new Set<string>();
      for (const old of submission.answers) {
        if (!qById.has(old.quizQuestionId) || seenQuestions.has(old.quizQuestionId)) {
          return NextResponse.json({ error: "Jawaban ganda atau di luar kuis. Perlu pemeriksaan data." }, { status: 409 });
        }
        seenQuestions.add(old.quizQuestionId);
      }

      // Validate the whole payload before the first write. Each answer must
      // belong to this exact submission and question; no cross-class grading.
      const updates = new Map<string, { isCorrect: boolean; pointsEarned: number; teacherComment: string | null }>();
      for (const a of answers) {
        const old = a && typeof a.quizAnswerId === "string" ? byAnswerId.get(a.quizAnswerId) : undefined;
        const q = old ? qById.get(old.quizQuestionId) : undefined;
        if (!old || !q || updates.has(old.id) || typeof a.isCorrect !== "boolean" ||
            !Number.isInteger(a.pointsEarned) || a.pointsEarned < 0 || a.pointsEarned > q.points ||
            (a.teacherComment != null && (typeof a.teacherComment !== "string" || a.teacherComment.length > 2000))) {
          return NextResponse.json({ error: "Jawaban atau bobot nilai tidak valid untuk kuis ini." }, { status: 400 });
        }
        updates.set(old.id, { isCorrect: a.isCorrect, pointsEarned: a.pointsEarned, teacherComment: a.teacherComment || null });
      }
      const pointsTotal = questions.reduce((sum, q) => sum + q.points, 0);
      if (!questions.length || pointsTotal <= 0 || questions.some(q => q.points < 0)) {
        return NextResponse.json({ error: "Bobot kuis tidak valid." }, { status: 409 });
      }
      const projected = submission.answers.map(a => ({ ...a, ...updates.get(a.id), manuallyGraded: updates.has(a.id) || a.manuallyGraded }));
      let pointsEarned = 0, correctCount = 0, wrongCount = 0, pendingCount = 0;
      for (const a of projected) {
        const q = qById.get(a.quizQuestionId)!;
        if (!Number.isInteger(a.pointsEarned) || a.pointsEarned < 0 || a.pointsEarned > q.points) {
          return NextResponse.json({ error: "Bobot nilai sebelumnya tidak valid. Perlu pemeriksaan." }, { status: 409 });
        }
        const hasResponse = a.answerIndex !== null || Boolean(a.answerText?.trim()) || a.manuallyGraded;
        if (!hasResponse) continue; // unanswered question contributes zero, stays in denominator
        if (a.isCorrect === true) correctCount++;
        else if (a.isCorrect === false) wrongCount++;
        else { pendingCount++; continue; }
        pointsEarned += a.pointsEarned;
      }
      const skippedCount = questions.length - correctCount - wrongCount - pendingCount;
      if (submission.status === "GRADED" && pendingCount) {
        return NextResponse.json({ error: "Nilai final tidak boleh dibuka kembali tanpa proses pemeriksaan." }, { status: 409 });
      }
      const score = pendingCount ? null : Math.round((pointsEarned / pointsTotal) * 100);
      const groupId = submission.assignment.groupId;
      // Preserve an existing manual override for this exact source. Detect
      // duplicate automatic projections instead of overwriting an arbitrary row.
      const prior = score === null ? [] : await tx.nilai.findMany({
        where: { userId: submission.userId, groupId, sumberId: submission.id, sumberType: { in: ["QUIZ", "MANUAL"] } },
        select: { id: true, sumberType: true },
      });
      const manualProtected = prior.some(n => n.sumberType === "MANUAL");
      if (!manualProtected && prior.filter(n => n.sumberType === "QUIZ").length > 1) {
        return NextResponse.json({ error: "Nilai ganda perlu diperiksa terlebih dahulu." }, { status: 409 });
      }
      for (const [id, data] of updates) {
        await tx.quizAnswer.update({ where: { id }, data: { ...data, manuallyGraded: true } });
      }
      await tx.quizSubmission.update({
        where: { id: submission.id },
        data: {
          status: pendingCount ? "SUBMITTED" : "GRADED", gradedAt: pendingCount ? null : new Date(),
          score, pointsEarned, pointsTotal, correctCount, wrongCount, skippedCount,
        },
      });
      if (score !== null && !manualProtected) {
        const saved = await upsertNilaiOtomatis({
          userId: submission.userId, groupId, kategoriNama: "Kuis", kategoriBobot: 100,
          skor: score, sumberType: "QUIZ", sumberId: submission.id,
          keterangan: `Kuis: ${submission.assignment.quiz.title} (nilai ${score})`,
          allowUpdateAuto: true, neverOverwriteManual: true,
        }, tx);
        if (saved.status === "error" || saved.status === "skipped_no_category") throw new Error("Quiz grade projection failed");
      }
      return NextResponse.json({ success: true, score, pendingManual: pendingCount, projection: manualProtected ? "manual-protected" : score === null ? "pending" : "synced" });
    });
  } catch (error) {
    console.error("POST /api/guru/nilai/kuis-grade error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
