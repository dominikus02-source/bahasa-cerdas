import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { paketSchema, siapkanSemua } from "@/lib/soal/siapkan";
import { kelasTersimpan } from "@/lib/kelas/nomor";

/** Bank baru selalu pribadi. Berbagi publik lewat pembaruan isPublic terpisah. */
export async function POST(req: NextRequest) {
  try {
    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) {
      return NextResponse.json({ error: "Masuk sebagai guru untuk menyimpan soal." }, { status: 401 });
    }

    const parsed = paketSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Periksa soal sebelum menyimpan." }, { status: 400 });
    }

    const kelas = kelasTersimpan(parsed.data.kelas);
    const siap = siapkanSemua(parsed.data.questions, kelas, dbUser.id, parsed.data.asal);
    if (!siap.ok) return NextResponse.json({ error: siap.error }, { status: 400 });

    const sekarang = Date.now();
    const set = await db.soalSet.create({
      data: {
        title: parsed.data.title,
        kelas,
        topik: parsed.data.topik || null,
        subject: "Bahasa Indonesia",
        isPublic: false,
        creatorId: dbUser.id,
        coverColor: "from-violet-500 to-purple-600",
        questions: {
          create: siap.data.map((soal, index) => ({
            ...soal,
            createdAt: new Date(sekarang + index),
          })),
        },
      },
      include: {
        questions: { orderBy: { createdAt: "asc" } },
        _count: { select: { questions: true } },
      },
    });

    return NextResponse.json({ set }, { status: 201 });
  } catch (error) {
    console.error("POST /api/guru/soal-set/simpan error:", error);
    return NextResponse.json({ error: "Soal belum tersimpan. Coba lagi." }, { status: 500 });
  }
}
