import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { summarizeQuizAttempts } from "@/lib/teacher/gradebook-quiz-scores"
import { getUser } from "@/lib/supabase/server"
import { practiceReadback } from "@/lib/penugasan-praktik-state"
import { isTeacherOrStudent } from "@/lib/teacher/students"

export async function GET(req: Request) {
  try {
  const user = await getUser()
  if (!user || !isTeacherOrStudent(user)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const groupId = searchParams.get("groupId")

  if (!groupId) {
    const groups = await db.group.findMany({
      where: { teacherId: user.id, isActive: true },
      select: { id: true, name: true, grade: true },
      orderBy: { createdAt: "desc" },
    })
    return NextResponse.json({ data: groups })
  }

  // Verify class ownership before reading scores. No global teacher/admin access.
  const group = await db.group.findFirst({
    where: { id: groupId, teacherId: user.id, isActive: true },
    select: { members: { select: { userId: true, user: { select: {
      id: true, fullName: true, avatar: true, xp: true, level: true,
    } } } } },
  })
  if (!group) {
    return NextResponse.json({ error: "Group not found" }, { status: 404 })
  }

  const members = group.members

  // Get categories for this group
  const kategoris = await db.nilaiKategori.findMany({
    where: { groupId },
    orderBy: { createdAt: "asc" },
  })

  // Get all nilai records for these students in this group
  const userIds = members.map(m => m.userId)
  const nilais = await db.nilai.findMany({
    where: {
      groupId,
      userId: { in: userIds },
    },
  })

  // Get penugasans for this group (old style - keep for backward compat)
  const penugasans = await db.penugasan.findMany({
    where: { groupId },
    include: {
      unit: {
        select: { id: true, title: true, grade: true, semester: true, order: true, xpReward: true },
      },
      submissions: true,
    },
    orderBy: { createdAt: "desc" },
  })

  const studentProgress = await db.userUnitProgress.findMany({
    where: {
      userId: { in: userIds },
      unitId: { in: penugasans.map(p => p.unitId) },
    },
  })

  // Compute stats per category
  const kategoriStats = kategoris.map(k => {
    const scores = nilais.filter(n => n.kategoriId === k.id).map(n => n.skor)
    return {
      id: k.id,
      nama: k.nama,
      bobot: k.bobot,
      count: scores.length,
      average: scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      max: scores.length > 0 ? Math.max(...scores) : 0,
      min: scores.length > 0 ? Math.min(...scores) : 0,
    }
  })

  // Bank Soal publishes QuizAssignments, not the legacy Penugasan table.
  // Read existing attempts only; never create/recompute Nilai ledger rows here.
  const quizAssignments = await db.quizAssignment.findMany({
    where: { groupId, isPublished: true },
    orderBy: [{ assignedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      assignedAt: true,
      quiz: { select: { title: true } },
      submissions: {
        where: { userId: { in: userIds }, status: { in: ["IN_PROGRESS", "SUBMITTED", "GRADED"] } },
        select: {
          userId: true, attemptNumber: true, status: true, score: true,
          // Student submit skips blank answers and auto-grades SOAL and keyed custom questions.
          // Only an answered, still-ungraded keyless custom item makes this attempt provisional.
          _count: { select: { answers: { where: {
            manuallyGraded: false,
            isCorrect: null,
            OR: [{ answerIndex: { not: null } }, { NOT: [{ answerText: null }, { answerText: "" }] }],
            quizQuestion: { sourceType: { not: "SOAL" }, OR: [{ customAnswer: null }, { customAnswer: "" }] },
          } } } },
        },
      },
    },
  })

  const data = {
    quizzes: quizAssignments.map(({ id, assignedAt, quiz, submissions }) => ({
      id,
      assignedAt,
      title: quiz.title,
      results: summarizeQuizAttempts(submissions.map(({ _count, ...submission }) => ({
        ...submission,
        hasPendingManualAnswer: _count.answers > 0,
      }))),
    })),
    kategoris: kategoris,
    kategoriStats,
    students: members.map(m => ({
      id: m.user.id,
      fullName: m.user.fullName,
      avatar: m.user.avatar,
      xp: m.user.xp,
      level: m.user.level,
      // Nilai model entries per category
      scores: kategoris.map(k => {
        const entries = nilais.filter(n => n.userId === m.user.id && n.kategoriId === k.id)
        if (entries.length === 0) return null
        const avg = Math.round(entries.reduce((sum, n) => sum + n.skor, 0) / entries.length)
        return {
          skor: avg,
          sumberType: entries[0].sumberType,
          keterangan: entries.map(e => e.keterangan).filter(Boolean).join("; "),
          count: entries.length,
        }
      }),
      overall: (() => {
        const studentNilais = kategoris.map(k => {
          const entries = nilais.filter(n => n.userId === m.user.id && n.kategoriId === k.id)
          if (entries.length === 0) return null
          return Math.round(entries.reduce((sum, n) => sum + n.skor, 0) / entries.length)
        }).filter((s): s is number => s !== null)
        if (studentNilais.length === 0) return null
        return Math.round(studentNilais.reduce((a, b) => a + b, 0) / studentNilais.length)
      })(),
      // Legacy penugasan progress (keep for backward compat)
      progress: penugasans.map(p => {
        const sub = p.submissions.find(s => s.userId === m.user.id)
        if(p.jenis==="PRAKTIK"){
          const practice=practiceReadback(sub)
          return {unitId:p.unit.id,penugasanId:p.id,completed:practice.praktikStatus==="DINILAI",score:practice.score,status:practice.status,praktikStatus:practice.praktikStatus}
        }
        const up = studentProgress.find(sp => sp.userId === m.user.id && sp.unitId === p.unit.id)
        return {
          unitId: p.unit.id,
          penugasanId: p.id,
          completed: up?.completed || false,
          score: up?.completed ? up.score : sub?.score ?? null,
          status: sub?.status || (up?.completed ? "COMPLETED" : "ASSIGNED"),
        }
      }),
    })),
    penugasans: penugasans.map(p => ({
      id: p.id,
      jenis: p.jenis,
      title: p.unit.title,
      grade: p.unit.grade,
      semester: p.unit.semester,
      unitOrder: p.unit.order,
      unitId: p.unit.id,
      xpReward: p.unit.xpReward,
      createdAt: p.createdAt,
    })),
  }

  return NextResponse.json({ data })
  } catch (error) {
    console.error("GET /api/guru/gradebook error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
