import { NextRequest, NextResponse } from "next/server";
import { sessionAuthId } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { isTeacherOrStudent } from "@/lib/teacher/students";
import { after } from "next/server";
import { kirimKeBanyakUser } from "@/lib/push";
import { getUser } from "@/lib/supabase/server";
import { kodeTugasBuku } from "@/lib/buku/tugas-kelas";
import { nomorKelas } from "@/lib/kelas/nomor";
import { withQuizTransaction } from "@/lib/quiz/assignment-policy";
import { parseDeadlineInstant, deadlineWibLabel } from "@/lib/quiz/deadline";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authId = await sessionAuthId();
    if (!authId) return NextResponse.json({ error: "Masuk sebagai guru untuk mengirim." }, { status: 401 });

    const dbUser = await db.user.findUnique({ where: { supabaseId: authId } });
    if (!dbUser || !isTeacherOrStudent(dbUser)) return NextResponse.json({ error: "Hanya guru yang bisa mengirim." }, { status: 403 });

    const quiz = await db.quiz.findUnique({ where: { id } });
    if (!quiz || quiz.creatorId !== dbUser.id) {
      return NextResponse.json({ error: "Kuis tidak ditemukan." }, { status: 404 });
    }

    const body = await req.json();
    const { groupIds, dueDate, notes, bookCode } = body;
    const linked = bookCode !== undefined && bookCode !== null && bookCode !== "";
    const entry = linked ? kodeTugasBuku(bookCode) : null;
    if (linked && !entry) return NextResponse.json({ error: "Pilih kode latihan buku yang sah." }, { status: 400 });
    if (entry) {
      const actor = await getUser();
      if (!actor || actor.id !== dbUser.id || !isTeacherOrStudent(actor)) {
        return NextResponse.json({ error: "Sesi guru tidak sah." }, { status: 403 });
      }
      if (quiz.status !== "PUBLISHED" || nomorKelas(quiz.kelas) !== entry.kelas) {
        return NextResponse.json({ error: "Terbitkan kuis dengan tingkat yang sama seperti buku terlebih dahulu." }, { status: 409 });
      }
    }

    if (!Array.isArray(groupIds) || !groupIds.length || groupIds.length > 50 || groupIds.some(g => typeof g !== "string")) {
      return NextResponse.json({ error: "Pilih minimal satu kelas." }, { status: 400 });
    }

    const groups = await db.group.findMany({
      where: { id: { in: groupIds }, teacherId: dbUser.id, isActive: true },
    });

    if (groups.length !== new Set(groupIds).size) {
      return NextResponse.json({ error: "Kelas tidak ditemukan." }, { status: 404 });
    }

    if (entry && groups.some(g => nomorKelas(g.grade) !== entry.kelas)) {
      return NextResponse.json({ error: "Semua kelas yang dipilih harus sesuai tingkat buku." }, { status: 400 });
    }
    const noDeadline = dueDate === undefined || dueDate === null || dueDate === "";
    const deadline = noDeadline ? null : parseDeadlineInstant(dueDate);
    if (!noDeadline && !deadline) {
      return NextResponse.json({ error: "Tenggat tidak sah atau zona waktu belum ditentukan. Muat ulang halaman dan pilih tenggat kembali." }, { status: 400 });
    }
    if (entry && deadline && deadline.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Tenggat tugas buku harus di masa mendatang." }, { status: 400 });
    }
    // QR mapping is all-or-nothing. No legacy or existing submission is
    // relabelled with a new code; the teacher creates a new assignment instead.
    let createdGroupIds = new Set<string>();
    const assignments = entry ? await withQuizTransaction(async tx => {
      createdGroupIds = new Set<string>();
      const current = await tx.quiz.findFirst({
        where: { id, creatorId: dbUser.id, status: "PUBLISHED" },
        select: { kelas: true, questions: { select: { sourceType: true, sourceId: true } } },
      });
      const owned = await tx.group.findMany({
        where: { id: { in: groupIds }, teacherId: dbUser.id, isActive: true },
        select: { id: true, grade: true },
      });
      if (!current || !current.questions.length || nomorKelas(current.kelas) !== entry.kelas ||
          current.questions.some(q => q.sourceType === "CUSTOM" && kodeTugasBuku(q.sourceId) && q.sourceId !== entry.kode) ||
          owned.length !== new Set(groupIds).size || owned.some(g => nomorKelas(g.grade) !== entry.kelas)) return null;
      const existing = await tx.quizAssignment.findMany({
        where: { quizId: id, groupId: { in: groupIds } },
        select: { id: true, groupId: true, bookCode: true },
      });
      // Repeat the same mapping is safe, but never attach/change an existing assignment implicitly.
      if (existing.some(a => a.bookCode !== entry.kode)) return null;
      const rows = [];
      for (const group of owned) {
        const prev = existing.find(a => a.groupId === group.id);
        if (prev) {
          const row = await tx.quizAssignment.findUniqueOrThrow({
            where: { id: prev.id }, include: { group: { select: { id: true, name: true, accessCode: true } } },
          });
          rows.push(row);
        } else {
          createdGroupIds.add(group.id);
          rows.push(await tx.quizAssignment.create({
            data: { quizId: id, groupId: group.id, bookCode: entry.kode, dueDate: deadline, notes: notes || null, isPublished: true },
            include: { group: { select: { id: true, name: true, accessCode: true } } },
          }));
        }
      }
      return rows;
    }) : await Promise.all(
      groups.map(async (group) => {
        const existing = await db.quizAssignment.findUnique({
          where: { quizId_groupId: { quizId: id, groupId: group.id } },
        });

        if (existing) {
          return db.quizAssignment.update({
            where: { quizId_groupId: { quizId: id, groupId: group.id } },
            data: {
              dueDate: deadline,
              notes: notes || null,
              isPublished: true,
            },
            include: { group: { select: { id: true, name: true, accessCode: true } } },
          });
        }

        return db.quizAssignment.create({
          data: {
            quizId: id,
            groupId: group.id,
            dueDate: deadline,
            notes: notes || null,
            isPublished: true,
          },
          include: { group: { select: { id: true, name: true, accessCode: true } } },
        });
      })
    );

    if (!assignments) return NextResponse.json({ error: "Kuis/kelas berubah atau tugas sudah memiliki hubungan buku lain. Buat penugasan baru." }, { status: 409 });

    // Replayed QR requests are read-only (including notifications).
    const notifiedGroups = entry ? groups.filter(g => createdGroupIds.has(g.id)) : groups;
    if (!notifiedGroups.length) return NextResponse.json({ assignments, success: true, groupCount: groups.length, replayed: true });
    // Notifikasi khusus guru
    const groupNames = notifiedGroups.map((g) => g.name).join(", ");
    try {
      await db.notifikasi.create({
        data: {
          userId: dbUser.id,
          title: "✅ Latihan Terkirim",
          body: `"${quiz.title}" berhasil dikirim ke ${notifiedGroups.length} kelas (${groupNames})`,
          type: "LATIHAN_KIRIM",
          data: { quizId: id, link: "/guru/bank-soal" },
        },
      });
    } catch (notifErr) {
      console.error("Gagal buat notifikasi:", notifErr);
    }

    // STEP 6.1 — notifikasi in-app untuk MURID (deep-link ke Tugasku).
    try {
      const memberRows = await db.groupMember.findMany({
        where: { groupId: { in: notifiedGroups.map((g) => g.id) } },
        select: { userId: true },
      });
      const muridIds = [...new Set(memberRows.map((r) => r.userId))].filter((uid) => uid !== dbUser.id);
      if (muridIds.length > 0) {
        await db.notifikasi.createMany({
          data: muridIds.map((userId) => ({
            userId,
            title: "Latihan Baru",
            body: `Dari ${dbUser.fullName}: "${quiz.title}"`,
            type: "INFO",
            data: { link: "/murid/tugasku", quizId: id },
          })),
        });
      }
    } catch {
      // best-effort
    }

    // Notifikasi push ke murid di kelas yang ditugaskan. Ini pemicu yang paling
    // berdampak: "tugas baru dari gurumu" jauh lebih berguna daripada ajakan
    // belajar generik, dan tidak menjadi kebisingan karena hanya muncul saat guru
    // benar-benar mengirim sesuatu.
    //
    // Dibungkus try/catch dan tidak di-await hasilnya sebagai syarat sukses:
    // pengiriman notifikasi tidak boleh menggagalkan penugasan yang sudah
    // tersimpan di database.
    after(async () => {
      try {
        const anggota = await db.groupMember.findMany({
          where: { groupId: { in: notifiedGroups.map((g) => g.id) } },
          select: { userId: true },
        });
        const muridIds = [...new Set(anggota.map((a) => a.userId))].filter((uid) => uid !== dbUser.id);
        if (muridIds.length === 0) return;

        await kirimKeBanyakUser(muridIds, {
          title: "Tugas baru",
          body: deadline
            ? `"${quiz.title}" — kerjakan sebelum ${deadlineWibLabel(deadline)}`
            : `"${quiz.title}" sudah bisa dikerjakan`,
          url: "/arena/tugas",
          // Satu tag per kuis: guru yang menugaskan ulang ke kelas lain menimpa
          // notifikasi lama alih-alih menumpuk beberapa untuk kuis yang sama.
          tag: `tugas-${id}`,
        });
      } catch (pushErr) {
        console.error("Gagal kirim push tugas:", pushErr);
      }
    });

    return NextResponse.json({ assignments, success: true, groupCount: groups.length });
  } catch (error) {
    console.error("POST /api/guru/quiz/[id]/assign error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
