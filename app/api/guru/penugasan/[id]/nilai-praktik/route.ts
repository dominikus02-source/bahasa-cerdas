import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";
import { canonicalPraktik, samePraktik, syncPraktikRekap, validCanonicalPraktik } from "@/lib/penilaian/praktik-sync";
import { isTeacherOrStudent } from "@/lib/teacher/students";

// Teacher grades a student's Praktik submission manually, then it enters the rekap.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUser();
    if (!user || !isTeacherOrStudent(user)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const { userId, nilai, catatan, syncOnly } = (await req.json().catch(() => null)) ?? {};
    const repair = syncOnly === true;

    // Numeric strings remain compatible with existing clients, but null,
    // empty strings, booleans and arrays must never become a genuine zero.
    const numericScore = typeof nilai === "number" ? nilai
      : typeof nilai === "string" && /^\d+(\.\d+)?$/.test(nilai.trim()) ? Number(nilai) : NaN;
    if (typeof userId !== "string" || !userId.trim() ||
        (syncOnly !== undefined && typeof syncOnly !== "boolean") ||
        (repair ? nilai !== undefined || catatan !== undefined : !Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100 || (catatan != null && typeof catatan !== "string"))) {
      return NextResponse.json({ error: "Nilai tidak valid." }, { status: 400 });
    }
    const skor = Math.round(numericScore);
    const note = typeof catatan === "string" ? catatan.trim() || null : null;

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

    const previous = await canonicalPraktik(id,userId);
    let canonical = previous;
    if (repair) {
      if (!validCanonicalPraktik(canonical)) {
        return NextResponse.json({ error: "Belum ada nilai praktik tersimpan yang valid. Tinjau nilai sebelum sinkronisasi." }, { status: 409 });
      }
    } else {
      const proposed = { praktikDinilai: true, praktikNilai: skor, praktikCatatan: note };
      if (!samePraktik(previous, proposed)) {
        await db.penugasanSubmission.upsert({
          where: { penugasanId_userId: { penugasanId: id, userId } },
          update: proposed,
          create: { penugasanId: id, userId, status: "IN_PROGRESS", ...proposed },
        });
        // Sequential repeats of the same score+note never regrade or notify.
        try {
          await db.notifikasi.create({ data: {
            userId, title: "Tugas Dinilai",
            body: note ? `"${penugasan.judul}" sudah dinilai: ${skor}. ${note}` : `"${penugasan.judul}" sudah dinilai: ${skor}`,
            type: "INFO", data: { link: `/arena/tugas/${id}/kerjakan`, penugasanId: id },
          }});
        } catch { /* best-effort notification; canonical grade is saved */ }
      }
      canonical = proposed;
    }
    // An error after canonical save must not be reported as a failed save.
    let rekap = await syncPraktikRekap(penugasan,userId,canonical!);
    try {
      const latest = await canonicalPraktik(id,userId);
      if (!samePraktik(canonical,latest)) {
        // The request was saved, but no longer owns the canonical grade. Never
        // tell the client that a different score/note was this request's success.
        return NextResponse.json({
          success:false,status:"superseded",
          error:"Nilai berubah karena penyuntingan lain; tinjau nilai terbaru.",
          data:{userId,nilai:latest?.praktikNilai??null,catatan:latest?.praktikCatatan??null,dinilai:latest?.praktikDinilai??false},
        },{status:409});
      }
      canonical = latest;
    } catch { rekap = "unavailable"; }
    return NextResponse.json({
      success: true,
      status: rekap === "synced" ? "saved_synced" : "saved_sync_pending",
      data: { userId, nilai: canonical?.praktikNilai ?? null, catatan: canonical?.praktikCatatan ?? null, dinilai: canonical?.praktikDinilai ?? false, rekap },
    }, { status: rekap === "synced" ? 200 : 202 });
  } catch (error) {
    console.error("POST nilai-praktik error:", error);
    return NextResponse.json({ error: "Nilai belum berhasil disimpan. Silakan coba lagi." }, { status: 500 });
  }
}
