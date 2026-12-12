import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { normalizeAnswerKey } from "@/lib/soal/answer-key";
import { kelasTersimpan } from "@/lib/kelas/nomor";

/** Salinan selalu pribadi. Kunci ikut tersalin agar paket bisa dipakai. */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) {
      return NextResponse.json({ error: "Masuk sebagai guru untuk menyalin soal." }, { status: 401 });
    }

    const sumber = await db.soalSet.findUnique({
      where: { id },
      include: { questions: { orderBy: { createdAt: "asc" } } },
    });
    if (!sumber || (sumber.creatorId !== dbUser.id && !sumber.isPublic)) {
      return NextResponse.json({ error: "Paket soal tidak ditemukan." }, { status: 404 });
    }
    if (sumber.questions.length === 0) {
      return NextResponse.json({ error: "Paket ini belum berisi soal." }, { status: 400 });
    }

    const sekarang = Date.now();
    const judul = `Salinan ${sumber.title}`.slice(0, 120);
    const set = await db.soalSet.create({
      data: {
        title: judul,
        kelas: kelasTersimpan(sumber.kelas),
        topik: sumber.topik,
        subject: sumber.subject,
        isPublic: false,
        creatorId: dbUser.id,
        coverColor: "from-violet-500 to-purple-600",
        questions: {
          create: sumber.questions.map((soal, index) => {
            const resolved = normalizeAnswerKey(soal.options, soal.correctAnswer);
            return {
              text: soal.text,
              type: soal.type,
              options: soal.options,
              correctAnswer: resolved.ok ? resolved.canonical : soal.correctAnswer,
              explanation: soal.explanation,
              kelas: kelasTersimpan(sumber.kelas),
              topik: soal.topik,
              subject: soal.subject,
              source: "MANUAL",
              difficulty: soal.difficulty,
              uploaderId: dbUser.id,
              createdAt: new Date(sekarang + index),
            };
          }),
        },
      },
      include: {
        questions: { orderBy: { createdAt: "asc" } },
        _count: { select: { questions: true } },
      },
    });

    return NextResponse.json({ set }, { status: 201 });
  } catch (error) {
    console.error("POST /api/guru/soal-set/[id]/salin error:", error);
    return NextResponse.json({ error: "Soal belum tersalin. Coba lagi." }, { status: 500 });
  }
}
