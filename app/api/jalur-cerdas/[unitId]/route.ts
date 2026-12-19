import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUser } from "@/lib/supabase/server"
import { idPrasyaratUnit } from "@/lib/jalur-cerdas/kunci-unit"
import { judulTampilanL1, soalUntukKlien, unitPraBaca } from "@/lib/jalur-cerdas/prabaca-konten"
import { terapkanPraBaca } from "@/lib/jalur-cerdas/prabaca-terapkan"

export async function GET(req: Request, { params }: { params: Promise<{ unitId: string }> }) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { unitId } = await params

  const unit = await db.learningUnit.findUnique({
    where: { id: unitId },
    include: { level: true },
  })

  if (!unit) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if (unit.level.type !== "JALUR") return NextResponse.json({ error: "Not found" }, { status: 404 })

  // Unlock is enforced server-side. The UI may hide locked units, but the API
  // must not allow a client to jump directly to arbitrary Jalur Cerdas content.
  const prerequisiteUnitId = await idPrasyaratUnit({
    levelId: unit.levelId,
    order: unit.order,
    level: { level: unit.level.level },
  })

  if (prerequisiteUnitId) {
    const prerequisite = await db.userUnitProgress.findUnique({
      where: { userId_unitId: { userId: user.id, unitId: prerequisiteUnitId } },
      select: { completed: true },
    })
    if (!prerequisite?.completed) {
      return NextResponse.json({ error: "Unit belum terbuka", code: "UNIT_LOCKED" }, { status: 403 })
    }
  }

  const konten = terapkanPraBaca(unit.level.level, unit.title, unit.content)

  let progress = null
  try {
    progress = await db.userUnitProgress.findUnique({
      where: { userId_unitId: { userId: user.id, unitId } },
      select: { completed: true, score: true, xpEarned: true },
    })
  } catch {}

  let sanitizedQuestions: any[] = []
  const paketL1 = unit.level.level === 1 ? unitPraBaca(unit.title) : null
  if (paketL1) {
    // Jalur yang sama dengan tampilan: gambar dan audio ikut, kunci tidak.
    sanitizedQuestions = soalUntukKlien(paketL1.soal)
  } else if (konten?.questions && Array.isArray(konten.questions)) {
    sanitizedQuestions = konten.questions.map((q: any) => {
      const { jawaban, ...rest } = q
      return rest
    })
  }

  const lesson = konten?.lesson || null

  return NextResponse.json({
    unit: {
      id: unit.id,
      title: judulTampilanL1(unit.title) ?? unit.title,
      subtitle: unit.subtitle,
      description: unit.description,
      emoji: unit.emoji,
      xpReward: unit.xpReward,
      coinReward: unit.coinReward,
      level: unit.level ? { id: unit.level.id, title: unit.level.title, level: unit.level.level } : null,
    },
    lesson,
    questions: sanitizedQuestions,
    progress,
  })
}
