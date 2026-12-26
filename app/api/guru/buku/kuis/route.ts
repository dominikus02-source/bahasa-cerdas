import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { infoTugasBuku, kodeTugasBuku } from "@/lib/buku/tugas-kelas";

export async function GET(req: NextRequest) {
  const actor = await getUser();
  if (!actor || !isTeacherOrStudent(actor)) return NextResponse.json({ error: "Masuk sebagai guru." }, { status: 403 });
  const info = infoTugasBuku(new URL(req.url).searchParams.get("kode"));
  if (!info) return NextResponse.json({ error: "Kode latihan buku tidak ditemukan." }, { status: 404 });
  return NextResponse.json(info);
}

export async function POST(req: NextRequest) {
  const actor = await getUser();
  if (!actor || !isTeacherOrStudent(actor)) return NextResponse.json({ error: "Masuk sebagai guru." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const entry = kodeTugasBuku(body?.kode);
  const activity = entry?.aktivitas;
  if (!entry || !activity || !activity.questions.length) {
    return NextResponse.json({ error: "Belum ada paket latihan mandiri berbentuk kuis untuk kode ini." }, { status: 404 });
  }
  const questions = activity.questions;
  if (questions.some(q => q.pilihan.length < 2 || !Number.isInteger(q.jawaban) || q.jawaban < 0 || q.jawaban >= q.pilihan.length)) {
    return NextResponse.json({ error: "Paket pendamping memerlukan pemeriksaan." }, { status: 409 });
  }
  const quiz = await db.quiz.create({
    data: {
      creatorId: actor.id, title: activity.judul, kelas: String(entry.kelas), status: "DRAFT", type: "LATIHAN",
      description: `Latihan pendamping mandiri — ${entry.kode}. Bukan soal atau kunci penilaian resmi buku. Tinjau dan sesuaikan sebelum menerbitkan.`,
      showResults: true, showCorrectAnswer: false,
      questions: { create: questions.map((q, i) => ({
        sourceType: "CUSTOM", sourceId: entry.kode,
        customText: [q.stimulus, q.soal].filter(Boolean).join("\n\n"),
        customType: "PILIHAN_GANDA", customOptions: [...q.pilihan],
        customAnswer: String(q.jawaban), customExplanation: q.penjelasan, orderIndex: i, points: 1,
      })) },
    },
    select: { id: true, status: true },
  });
  return NextResponse.json({ quiz, kode: entry.kode }, { status: 201 });
}
