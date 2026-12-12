import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { periksaKunci } from "@/lib/soal/jenis";
import { kelasTersimpan } from "@/lib/kelas/nomor";

const badanSchema = z.object({
  jenis: z.enum(["LATIHAN", "TUGAS", "UJIAN"]),
});

const LABEL = { LATIHAN: "Latihan", TUGAS: "Tugas", UJIAN: "Ujian" } as const;

/** Menyalin paket ke kuis yang sudah ada, lalu guru mengirim lewat halaman penugasan. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) {
      return NextResponse.json({ error: "Masuk sebagai guru untuk mengirim soal." }, { status: 401 });
    }

    const parsed = badanSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Pilih Latihan, Tugas, atau Ujian." }, { status: 400 });
    }

    const set = await db.soalSet.findUnique({
      where: { id },
      include: { questions: { orderBy: { createdAt: "asc" } } },
    });
    if (!set || set.creatorId !== dbUser.id) {
      return NextResponse.json({ error: "Paket soal tidak ditemukan." }, { status: 404 });
    }
    if (set.questions.length === 0) {
      return NextResponse.json({ error: "Paket ini belum berisi soal." }, { status: 400 });
    }

    const belumSah = set.questions.findIndex(
      (soal) => !periksaKunci(soal).ok,
    );
    if (belumSah >= 0) {
      return NextResponse.json({ error: "Lengkapi kunci sebelum mengirim." }, { status: 422 });
    }

    const jenis = parsed.data.jenis;
    const quiz = await db.quiz.create({
      data: {
        title: set.title,
        description: `${LABEL[jenis]} dari bank soal pribadi.`,
        type: jenis,
        status: "PUBLISHED",
        kelas: kelasTersimpan(set.kelas),
        subject: "Bahasa Indonesia",
        topik: set.topik,
        difficulty: "MEDIUM",
        showResults: true,
        showCorrectAnswer: true,
        creatorId: dbUser.id,
        questions: {
          create: set.questions.map((soal, index) => ({
            sourceType: "SOAL",
            sourceId: soal.id,
            orderIndex: index,
            points: 1,
          })),
        },
      },
    });

    return NextResponse.json({ quizId: quiz.id }, { status: 201 });
  } catch (error) {
    console.error("POST /api/guru/soal-set/[id]/kirim error:", error);
    return NextResponse.json({ error: "Kuis belum dibuat. Coba lagi." }, { status: 500 });
  }
}
