import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";
import { readPraktikRows, statusPraktikRekap } from "@/lib/penilaian/praktik-sync";
import { practiceReadback } from "@/lib/penugasan-praktik-state";
import { isTeacherOrStudent } from "@/lib/teacher/students";

// One assignment + every enrolled student's submission (for the teacher's review).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user || !isTeacherOrStudent(user)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    const penugasan = await db.penugasan.findUnique({
      where: { id },
      include: {
        unit: { select: { title: true } },
        group: {
          select: {
            name: true,
            teacherId: true,
            members: {
              select: { user: { select: { id: true, fullName: true, avatar: true } } },
            },
          },
        },
        submissions: true,
      },
    });

    if (!penugasan) return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    if (penugasan.group.teacherId !== user.id && user.role !== "ADMIN" && !user.isFounder) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const tenggat = penugasan.tenggat;

    const subByUser = new Map(penugasan.submissions.map((s) => [s.userId, s]));
    const rekapRows = await readPraktikRows(id, penugasan.group.members.filter(m=>subByUser.get(m.user.id)?.praktikDinilai).map(m=>m.user.id));
    const murid = penugasan.group.members.map((m) => {
      const s = subByUser.get(m.user.id);
      const practice = penugasan.jenis === "PRAKTIK" ? practiceReadback(s) : null;
      // Teacher offline grades are valid without claiming a pupil uploaded a file.
      const hasSubmitted = practice ? practiceReadback({...s,praktikDinilai:false}).praktikStatus === "MENUNGGU_NILAI" : Boolean(s?.praktikUrl);
      const submittedAt = practice && !hasSubmitted ? null : s?.submittedAt ?? null;
      const isLate = tenggat && submittedAt ? submittedAt > tenggat : false;

      return {
        userId: m.user.id,
        fullName: m.user.fullName,
        avatar: m.user.avatar,
        status: practice ? practice.status : s?.status ?? "ASSIGNED",
        score: practice ? practice.score : s?.score ?? null,
        ...(practice ? {praktikStatus:practice.praktikStatus} : {}),
        praktikUrl: practice && !hasSubmitted ? null : s?.praktikUrl ?? null,
        praktikFileName: s?.praktikFileName ?? null,
        praktikFileType: s?.praktikFileType ?? null,
        praktikFileSize: s?.praktikFileSize ?? null,
        praktikNilai: practice ? practice.score : s?.praktikNilai ?? null,
        praktikCatatan: practice && practice.praktikStatus!=="DINILAI" ? null : s?.praktikCatatan ?? null,
        praktikDinilai: practice ? practice.praktikStatus==="DINILAI" : s?.praktikDinilai ?? false,
        praktikRekap: practice && practice.praktikStatus!=="DINILAI" ? null : statusPraktikRekap(rekapRows,penugasan,m.user.id,s),
        submittedAt: submittedAt?.toISOString() ?? null,
        isLate: hasSubmitted && isLate,
      };
    });

    return NextResponse.json({
      data: {
        id: penugasan.id,
        judul: penugasan.judul,
        jenis: penugasan.jenis,
        unitTitle: penugasan.unit.title,
        groupName: penugasan.group.name,
        groupId: penugasan.groupId,
        tenggat: penugasan.tenggat?.toISOString() ?? null,
        murid,
      },
    });
  } catch (error) {
    console.error("GET /api/guru/penugasan/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Hapus tugas materi/latihan/kuis/praktik yang sudah dikirim ke kelas.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user || !isTeacherOrStudent(user)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    const penugasan = await db.penugasan.findUnique({
      where: { id },
      select: { id: true, group: { select: { teacherId: true } } },
    });
    if (!penugasan) return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    if (penugasan.group.teacherId !== user.id && user.role !== "ADMIN" && !user.isFounder) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await db.penugasan.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/guru/penugasan/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
