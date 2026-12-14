import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { SUMBER_ARSIP } from "@/lib/soal/arsip";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { guardChoiceKey } from "@/lib/soal/answer-key";
import { bentukKelas } from "@/lib/kelas/nomor";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const kelas = searchParams.get("kelas");
    const topik = searchParams.get("topik");
    const source = searchParams.get("source");

    const where: Prisma.SoalWhereInput = { uploaderId: dbUser.id, source: { not: SUMBER_ARSIP } };
    const bentuk = kelas ? bentukKelas(kelas) : [];
    if (bentuk.length > 0) where.kelas = { in: bentuk };
    if (topik) where.topik = topik;
    if (source && source !== SUMBER_ARSIP) where.source = source;

    const soals = await db.soal.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });

    const kelasList = await db.soal.findMany({
      where: { uploaderId: dbUser.id, source: { not: SUMBER_ARSIP } },
      select: { kelas: true },
      distinct: ["kelas"],
      orderBy: { kelas: "asc" },
    });

    const topikList = await db.soal.findMany({
      where: { uploaderId: dbUser.id, source: { not: SUMBER_ARSIP }, topik: { not: null } },
      select: { topik: true },
      distinct: ["topik"],
      orderBy: { topik: "asc" },
    });

    return NextResponse.json({
      data: soals,
      total: soals.length,
      kelasList: kelasList.map(k => k.kelas),
      topikList: topikList.map(t => t.topik).filter(Boolean),
    });
  } catch (error) {
    console.error("GET /api/guru/soal error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { text, type, difficulty, options, correctAnswer, explanation, isHOTS, kelas, topik, kd, subject, source } = body;

    if (!text || !kelas) {
      return NextResponse.json({ error: "Pertanyaan dan kelas diperlukan" }, { status: 400 });
    }

    const optionList = Array.isArray(options) ? options.map((option: unknown) => String(option ?? "")) : [];
    const kunci = guardChoiceKey(optionList, correctAnswer);
    if (!kunci.ok) {
      return NextResponse.json({ error: kunci.error }, { status: kunci.status });
    }

    const soal = await db.soal.create({
      data: {
        text,
        type: type || "PILIHAN_GANDA",
        difficulty: difficulty || "MEDIUM",
        options: optionList.map((option) => option.trim()),
        correctAnswer: kunci.canonical,
        explanation: explanation || null,
        isHOTS: isHOTS || false,
        kelas,
        topik: topik || null,
        KD: kd || null,
        subject: subject || "Bahasa Indonesia",
        source: source || "MANUAL",
        uploaderId: dbUser.id,
      },
    });

    return NextResponse.json({ success: true, soal }, { status: 201 });
  } catch (error) {
    console.error("POST /api/guru/soal error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

const questionEditSchema = z.object({
  id: z.string().min(1), text: z.string().min(1).optional(),
  type: z.string().optional(), difficulty: z.string().optional(),
  options: z.array(z.string()).optional(), correctAnswer: z.string().optional(),
  explanation: z.string().nullable().optional(), isHOTS: z.boolean().optional(),
  kelas: z.string().min(1).optional(), topik: z.string().nullable().optional(),
  KD: z.string().nullable().optional(), subject: z.string().optional(),
  source: z.string().optional(), judul: z.string().nullable().optional(),
  semester: z.number().int().nullable().optional(), kompetensi: z.string().nullable().optional(),
  indikator: z.string().nullable().optional(), levelBerpikir: z.number().int().nullable().optional(),
  kataKunci: z.string().nullable().optional(), estimasiWaktu: z.number().int().nullable().optional(),
});

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();

    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = questionEditSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Periksa data soal yang ingin diubah." }, { status: 400 });
    const { id, ...data } = parsed.data;

    const existing = await db.soal.findUnique({ where: { id } });
    if (!existing || existing.uploaderId !== dbUser.id) {
      return NextResponse.json({ error: "Not found or not owner" }, { status: 404 });
    }

    const menyentuhKunci = data.correctAnswer !== undefined || data.options !== undefined;
    if (menyentuhKunci) {
      const opsiBerikut = data.options ?? existing.options;
      const kunciBerikut = data.correctAnswer !== undefined ? data.correctAnswer : existing.correctAnswer;
      const kunci = guardChoiceKey(opsiBerikut, kunciBerikut);
      if (!kunci.ok) {
        return NextResponse.json({ error: kunci.error }, { status: kunci.status });
      }
      data.correctAnswer = kunci.canonical;
      if (data.options) data.options = opsiBerikut.map((option) => option.trim());
    }

    const soal = await db.soal.update({ where: { id }, data });
    return NextResponse.json({ soal });
  } catch (error) {
    console.error("PUT /api/guru/soal error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const dbUser = await getUser();
    if (!dbUser || !isTeacherOrStudent(dbUser)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

    const existing = await db.soal.findUnique({ where: { id } });
    if (!existing || existing.uploaderId !== dbUser.id) {
      return NextResponse.json({ error: "Not found or not owner" }, { status: 404 });
    }

    await db.soal.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/guru/soal error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
