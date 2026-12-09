import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { getTeacherStudentIds } from "@/lib/teacher/students";
import { isTeacherOrStudent } from "@/lib/simulation/SimulationAnalyticsService";
import { teacherOwnsStudent } from "@/lib/simulation/teacher-review-access";
import { buildAnswerReview, type ReviewQuestion, type ReviewRecord } from "@/lib/assessment/review";

export const dynamic = "force-dynamic";

/**
 * GET /api/guru/simulasi/tinjauan?murid=&paket=
 * Pilihan, kunci, penjelasan, dan skor per seksi.
 * Hanya murid yang duduk di kelas guru pemanggil.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isTeacherOrStudent(user)) return NextResponse.json({ error: "Khusus guru" }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const muridId = searchParams.get("murid") || "";
    const paketId = searchParams.get("paket") || "";
    if (!muridId || !paketId) {
      return NextResponse.json({ error: "Parameter murid dan paket wajib diisi" }, { status: 400 });
    }

    const classStudentIds = await getTeacherStudentIds(user.id);
    if (!teacherOwnsStudent(muridId, classStudentIds)) {
      return NextResponse.json({ error: "Murid ini tidak ada di kelas Anda" }, { status: 403 });
    }

    const [murid, paket, progres] = await Promise.all([
      db.user.findUnique({ where: { id: muridId }, select: { id: true, fullName: true } }),
      db.paketKompetensi.findUnique({ where: { id: paketId }, select: { id: true, title: true, type: true } }),
      db.progresKompetensi.findFirst({
        where: { userId: muridId, paketId },
        orderBy: { attemptNumber: "desc" },
      }),
    ]);

    if (!progres) {
      return NextResponse.json({ error: "Hasil latihan murid ini belum ada" }, { status: 404 });
    }

    const details = progres.answerDetails as {
      snapshot?: { questions?: ReviewQuestion[] };
      userAnswers?: ReviewRecord[];
    } | null;
    const questions = Array.isArray(details?.snapshot?.questions) ? details!.snapshot!.questions! : [];
    const ids = questions.map((q) => q.id).filter((id): id is string => typeof id === "string" && id.length > 0);
    const explanations: Record<string, string | null> = {};
    if (ids.length > 0) {
      const isUkbi = (paket?.type || "").includes("UKBI");
      const rows = isUkbi
        ? await db.uKBIQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, explanation: true } })
        : await db.tKAQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, explanation: true } });
      for (const row of rows) explanations[row.id] = row.explanation;
    }

    return NextResponse.json({
      murid: { id: murid?.id || muridId, nama: murid?.fullName || "Murid" },
      paket: paket ? { id: paket.id, title: paket.title, type: paket.type } : null,
      attemptNumber: progres.attemptNumber,
      totalScore: progres.totalScore,
      percentage: progres.percentage,
      predikat: progres.predikat,
      sectionScores: progres.sectionScores,
      review: buildAnswerReview(questions, details?.userAnswers || [], explanations),
    });
  } catch (error) {
    console.error("GET /api/guru/simulasi/tinjauan", error);
    return NextResponse.json({ error: "Gagal memuat tinjauan" }, { status: 500 });
  }
}
