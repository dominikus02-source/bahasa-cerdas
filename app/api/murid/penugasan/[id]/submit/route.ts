import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";
import { buildLatihan, buildKuis, gradeLatihan } from "@/lib/penugasan-content";
import { upsertNilaiOtomatis } from "@/lib/penilaian/upsert-nilai";
import { awardXp } from "@/lib/award-xp";
import { practiceReadback } from "@/lib/penugasan-praktik-state";

// Submit a Penugasan: grade the Latihan server-side, store the score, and push
// it into the teacher's Nilai rekap. XP is awarded once (first completion).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const answers: Record<string, string | number> = body?.answers ?? {};

    const penugasan = await db.penugasan.findUnique({
      where: { id },
      include: {
        unit: { select: { content: true, xpReward: true, coinReward: true } },
        group: { include: { members: { where: { userId: user.id }, select: { id: true } } } },
        submissions: { where: { userId: user.id }, select: { status: true, praktikUrl: true, praktikDinilai: true, praktikNilai: true, praktikCatatan: true } },
      },
    });

    if (!penugasan || penugasan.group.members.length === 0) {
      return NextResponse.json({ error: "Tugas tidak ditemukan", code: "TUGAS_NOT_FOUND" }, { status: 404 });
    }

    // Praktik-only completion is a readback of the student's existing work,
    // not an auto-graded attempt. Preserve any legitimate offline teacher
    // grade (including true zero), even if no attachment was required.
    if (penugasan.jenis === "PRAKTIK") {
      const submission = penugasan.submissions[0];
      const practice = practiceReadback(submission);
      if (practice.praktikStatus === "DINILAI") {
        return NextResponse.json({ success: true, data: {
          score: null, correct: 0, total: 0, praktikStatus: "DINILAI",
          praktikNilai: practice.score, praktikCatatan: submission?.praktikCatatan,
        } });
      }
      if (practice.praktikStatus !== "MENUNGGU_NILAI") {
        return NextResponse.json({ error: "Kirim hasil praktik terlebih dahulu.", code: "PRAKTIK_REQUIRED" }, { status: 409 });
      }
      return NextResponse.json({ success: true, data: {
        score: null, correct: 0, total: 0, praktikStatus: "MENUNGGU_NILAI",
      } });
    }

    let content: any = {};
    try { content = penugasan.unit.content ? JSON.parse(penugasan.unit.content) : {}; } catch { content = {}; }

    const isKuis = penugasan.jenis === "KUIS";
    // Practice-only assignments returned above; preserve existing question grading.
    const questions = isKuis ? buildKuis(content) : buildLatihan(content);
    const { correct, total, score } = gradeLatihan(questions, answers);

    const alreadyDone = penugasan.submissions[0]?.status === "COMPLETED";

    await db.penugasanSubmission.upsert({
      where: { penugasanId_userId: { penugasanId: id, userId: user.id } },
      update: { status: "COMPLETED", score, completedAt: new Date() },
      create: { penugasanId: id, userId: user.id, status: "COMPLETED", score, completedAt: new Date(), startedAt: new Date() },
    });

    // Best-effort side effects — never fail the submission.
    try {
      // Push only an actual question-based score into the teacher's rekap.
      if (total > 0) {
        await upsertNilaiOtomatis({
          userId: user.id,
          groupId: penugasan.groupId,
          kategoriNama: isKuis ? "Kuis" : "Tugas Harian",
          skor: score,
          sumberType: isKuis ? "QUIZ" : "PENUGASAN",
          sumberId: penugasan.id,
          keterangan: penugasan.judul,
        });
      }
      // Award XP + coins only on the first completion.
      if (!alreadyDone) {
        // Lewat pintu tunggal: batas per submit, kuota harian, boost, jejak
        // ledger, dan pembaruan xp/level/liga sekaligus.
        await awardXp(user.id, "PENUGASAN", penugasan.unit.xpReward || 0, penugasan.id)
        await db.user.update({
          where: { id: user.id },
          data: { coins: { increment: penugasan.unit.coinReward || 0 } },
        });
      }
    } catch (e) {
      console.error("penugasan submit side-effect error:", e);
    }

    return NextResponse.json({ success: true, data: { score, correct, total } });
  } catch (error) {
    console.error("POST /api/murid/penugasan/[id]/submit error:", error);
    return NextResponse.json({ error: "Tugas belum berhasil dikirim. Silakan coba lagi." }, { status: 500 });
  }
}
