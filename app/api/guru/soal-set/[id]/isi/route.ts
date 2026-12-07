import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { paketSchema, siapkanSoal } from "@/lib/soal/siapkan";
import { kelasTersimpan } from "@/lib/kelas/nomor";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) {
      return NextResponse.json({ error: "Masuk sebagai guru untuk menyimpan soal." }, { status: 401 });
    }

    const parsed = paketSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Periksa soal sebelum menyimpan." }, { status: 400 });
    }

    const set = await db.soalSet.findUnique({ where: { id } });
    if (!set || set.creatorId !== dbUser.id) {
      return NextResponse.json({ error: "Paket soal tidak ditemukan." }, { status: 404 });
    }

    const kelas = kelasTersimpan(parsed.data.kelas);
    const siap = parsed.data.questions.map((soal) =>
      siapkanSoal(soal, kelas, dbUser.id, parsed.data.asal),
    );
    const gagal = siap.findIndex((item) => !item.ok);
    if (gagal >= 0) {
      const item = siap[gagal];
      return NextResponse.json({ error: `Soal ${gagal + 1}: ${item.ok ? "" : item.error}` }, { status: 400 });
    }

    const sekarang = Date.now();
    await db.$transaction(async (tx) => {
      await tx.soalSet.update({
        where: { id },
        data: {
          title: parsed.data.title,
          kelas,
          topik: parsed.data.topik || null,
        },
      });

      const dipertahankan = parsed.data.questions.flatMap((soal) => (soal.id ? [soal.id] : []));
      await tx.soal.updateMany({
        where: {
          soalSetId: id,
          uploaderId: dbUser.id,
          ...(dipertahankan.length > 0 ? { id: { notIn: dipertahankan } } : {}),
        },
        data: { soalSetId: null },
      });

      for (let index = 0; index < parsed.data.questions.length; index += 1) {
        const soal = parsed.data.questions[index];
        const data = siap[index];
        if (!data.ok) continue;
        if (soal.id) {
          const updated = await tx.soal.updateMany({
            where: { id: soal.id, uploaderId: dbUser.id, OR: [{ soalSetId: id }, { soalSetId: null }] },
            data: { ...data.data, soalSetId: id },
          });
          if (updated.count !== 1) {
            throw new Error("SOAL_BUKAN_MILIK");
          }
        } else {
          await tx.soal.create({
            data: { ...data.data, soalSetId: id, createdAt: new Date(sekarang + index) },
          });
        }
      }
    });

    const updated = await db.soalSet.findUnique({
      where: { id },
      include: { questions: { orderBy: { createdAt: "asc" } }, _count: { select: { questions: true } } },
    });
    return NextResponse.json({ set: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "SOAL_BUKAN_MILIK") {
      return NextResponse.json({ error: "Soal itu bukan bagian dari paket ini." }, { status: 404 });
    }
    console.error("PUT /api/guru/soal-set/[id]/isi error:", error);
    return NextResponse.json({ error: "Perubahan belum tersimpan. Coba lagi." }, { status: 500 });
  }
}
