import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";
import { upsertNilaiOtomatis } from "@/lib/penilaian/upsert-nilai";
import { isTeacherOrStudent } from "@/lib/teacher/students";

// Teacher grades a student's Praktik submission manually, then it enters the rekap.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user || !isTeacherOrStudent(user)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const { userId, nilai, catatan } = (await req.json().catch(() => null)) ?? {};

    // Numeric strings remain compatible with existing clients, but null,
    // empty strings, booleans and arrays must never become a genuine zero.
    const numericScore = typeof nilai === "number" ? nilai
      : typeof nilai === "string" && /^\d+(\.\d+)?$/.test(nilai.trim()) ? Number(nilai) : NaN;
    if (typeof userId !== "string" || !userId.trim() ||
        !Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
      return NextResponse.json({ error: "Nilai tidak valid." }, { status: 400 });
    }
    const skor = Math.round(numericScore);

    const penugasan = await db.penugasan.findUnique({
      where: { id },
      include: { group: { select: { teacherId: true } } },
    });
    if (!penugasan) return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    if (penugasan.group.teacherId !== user.id && user.role !== "ADMIN" && !user.isFounder) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // A teacher may grade only current members of the assignment's class.
    const membership = await db.groupMember.findFirst({
      where: { groupId: penugasan.groupId, userId },
      select: { id: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Murid tidak ditemukan di kelas ini." }, { status: 404 });
    }

    await db.penugasanSubmission.upsert({
      where: { penugasanId_userId: { penugasanId: id, userId } },
      update: { praktikNilai: skor, praktikCatatan: catatan || null, praktikDinilai: true },
      create: { penugasanId: id, userId, status: "IN_PROGRESS", praktikNilai: skor, praktikCatatan: catatan || null, praktikDinilai: true },
    });

    // STEP 6.2 — beri tahu murid tugasnya sudah dinilai (deep-link ke tugas).
    try {
      await db.notifikasi.create({
        data: {
          userId,
          title: "Tugas Dinilai",
          body: catatan
            ? `"${penugasan.judul}" sudah dinilai: ${skor}. ${catatan}`
            : `"${penugasan.judul}" sudah dinilai: ${skor}`,
          type: "INFO",
          data: { link: `/arena/tugas/${id}/kerjakan`, penugasanId: id },
        },
      });
    } catch {
      // best-effort — grading tetap tersimpan
    }

    // Push the praktik grade into the rekap (kategori "Praktik").
    try {
      await upsertNilaiOtomatis({
        userId,
        groupId: penugasan.groupId,
        kategoriNama: "Praktik",
        skor,
        sumberType: "PENUGASAN",
        sumberId: `${penugasan.id}:praktik`,
        keterangan: `Praktik — ${penugasan.judul}`,
      });
    } catch (e) {
      console.error("nilai-praktik rekap error:", e);
    }

    return NextResponse.json({ success: true, data: { userId, nilai: skor } });
  } catch (error) {
    console.error("POST nilai-praktik error:", error);
    return NextResponse.json({ error: "Nilai belum berhasil disimpan. Silakan coba lagi." }, { status: 500 });
  }
}
