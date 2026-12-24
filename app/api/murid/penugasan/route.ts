import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUser } from "@/lib/supabase/server"
import { practiceReadback } from "@/lib/penugasan-praktik-state"

export async function GET() {
  try {
  const user = await getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const groupIds = (
    await db.groupMember.findMany({
      where: { userId: user.id },
      select: { groupId: true },
      take: 50,
    })
  ).map(gm => gm.groupId)

  if (groupIds.length === 0) {
    return NextResponse.json({ data: [] })
  }

  const penugasans = await db.penugasan.findMany({
    where: { groupId: { in: groupIds } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      unit: {
        select: {
          id: true,
          title: true,
          levelId: true,
          content: true,
          xpReward: true,
          coinReward: true,
        },
      },
      group: {
        select: { name: true, grade: true },
      },
      submissions: {
        where: { userId: user.id },
        select: { status: true, score: true, completedAt: true, praktikUrl: true, praktikDinilai: true, praktikNilai: true, praktikCatatan: true },
      },
    },
  })

  const data = penugasans.map(p => ({
    id: p.id,
    judul: p.judul,
    jenis: p.jenis,
    deskripsi: p.deskripsi,
    tenggat: p.tenggat,
    createdAt: p.createdAt,
    unitId: p.unit.id,
    unitTitle: p.unit.title,
    xpReward: p.jenis === "PRAKTIK" ? 0 : p.unit.xpReward,
    coinReward: p.jenis === "PRAKTIK" ? 0 : p.unit.coinReward,
    groupName: p.group.name,
    grade: p.group.grade,
    submission: p.submissions[0] ? p.jenis === "PRAKTIK" ? practiceReadback(p.submissions[0]) : {
      status: p.submissions[0].status,
      score: p.submissions[0].score,
      completedAt: p.submissions[0].completedAt,
    } : null,
  }))

  return NextResponse.json({ data })
  } catch (error) {
    console.error("GET /api/murid/penugasan error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
  const user = await getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const { penugasanId, status } = body ?? {}

  if (typeof penugasanId !== "string" || !penugasanId.trim() || typeof status !== "string" || !status.trim()) {
    return NextResponse.json({ error: "penugasanId dan status diperlukan" }, { status: 400 })
  }

  const penugasan = await db.penugasan.findUnique({
    where: { id: penugasanId },
    include: {
      group: { include: { members: { where: { userId: user.id } } } },
      submissions: { where: { userId: user.id }, select: { id: true, status: true, praktikUrl: true, praktikDinilai: true, praktikNilai: true, praktikCatatan: true } },
    },
  })

  if (!penugasan || penugasan.group.members.length === 0) {
    return NextResponse.json({ error: "Penugasan tidak ditemukan" }, { status: 404 })
  }

  if (penugasan.jenis === "PRAKTIK") {
    const existing = penugasan.submissions[0]
    const state = practiceReadback(existing)
    if (status === "COMPLETED") {
      // A direct status PATCH cannot fabricate a practice grade or completion.
      if (state.praktikStatus === "BELUM_KIRIM") {
        return NextResponse.json({ error: "Kirim hasil praktik terlebih dahulu.", code: "PRAKTIK_REQUIRED" }, { status: 409 })
      }
      return NextResponse.json({ data: { id: existing?.id, ...state } })
    }
    if (status !== "IN_PROGRESS" && status !== "STARTED") {
      return NextResponse.json({ error: "Status praktik tidak valid." }, { status: 400 })
    }
    // Starting a task must not regress an already submitted or teacher-graded one.
    if (state.praktikStatus !== "BELUM_KIRIM") {
      return NextResponse.json({ data: { id: existing?.id, ...state } })
    }
  }

  const submission = await db.penugasanSubmission.upsert({
    where: { penugasanId_userId: { penugasanId, userId: user.id } },
    update: {
      status,
      ...(status === "IN_PROGRESS" ? { startedAt: new Date() } : {}),
      ...(status === "COMPLETED" ? { completedAt: new Date() } : {}),
    },
    create: {
      penugasanId,
      userId: user.id,
      status,
      startedAt: status === "IN_PROGRESS" ? new Date() : undefined,
      completedAt: status === "COMPLETED" ? new Date() : undefined,
    },
  })

  return NextResponse.json({ data: penugasan.jenis === "PRAKTIK" ? { ...submission, ...practiceReadback(submission) } : submission })
  } catch (error) {
    console.error("PATCH /api/murid/penugasan error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
