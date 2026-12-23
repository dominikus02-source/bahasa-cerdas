import { db } from "@/lib/db"
import { getUser } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, CheckCircle2, Lock, Zap, Trophy, BookOpen, ArrowRight, Sparkles, Coins, ListChecks } from "lucide-react"
import { Card } from "@/components/ui/card"
import { buttonClass } from "@/components/ui/button"
import { UnitIcon } from "@/components/arena/UnitIcon"
import { idPrasyaratUnit, unitTerbuka } from "@/lib/jalur-cerdas/kunci-unit"
import { judulTampilanL1, unitPraBaca } from "@/lib/jalur-cerdas/prabaca-konten"

export default async function UnitDetailPage({ params }: { params: Promise<{ unitId: string }> }) {
  const user = await getUser()
  if (!user) redirect("/arena/login")

  const { unitId } = await params

  const unit = await db.learningUnit.findUnique({
    where: { id: unitId },
    include: { level: true },
  })

  if (!unit?.isActive || unit.level.type !== "JALUR") redirect("/arena/jalur-cerdas")

  let total = 0
  try {
    const parsed = JSON.parse(unit.content || "{}")
    if (Array.isArray(parsed?.questions)) total = parsed.questions.length
  } catch { /* Konten lama bisa kosong. */ }
  const pra = unit.level.level === 1 ? unitPraBaca(unit.title) : null
  const questionCount = pra?.soal.length ?? total

  const [userProgress, prasyaratId] = await Promise.all([
    db.userUnitProgress.findUnique({
      where: { userId_unitId: { userId: user.id, unitId } },
      select: { completed: true, score: true, xpEarned: true, coinEarned: true },
    }),
    idPrasyaratUnit({
      levelId: unit.levelId,
      order: unit.order,
      level: { level: unit.level.level },
    }),
  ])
  const isCompleted = userProgress?.completed ?? false
  const prasyarat = prasyaratId
    ? await db.userUnitProgress.findUnique({
        where: { userId_unitId: { userId: user.id, unitId: prasyaratId } },
        select: { completed: true },
      })
    : null
  const isUnlocked = unitTerbuka(prasyaratId, prasyarat?.completed ?? false)
  const judul = unit.level.level === 1 ? judulTampilanL1(unit.title) ?? unit.title : unit.title

  let nextUnit = null
  if (isCompleted && isUnlocked) {
    nextUnit = await db.learningUnit.findFirst({
      where: {
        levelId: unit.levelId,
        order: { gt: unit.order },
        isActive: true,
      },
      orderBy: { order: "asc" },
      select: { id: true },
    })
    if (!nextUnit) {
      const currentLevel = unit.level
      if (currentLevel) {
        const nextLevel = await db.learningLevel.findFirst({
          where: { type: "JALUR", level: { gt: currentLevel.level }, units: { some: { isActive: true } } },
          orderBy: { level: "asc" },
          select: { id: true },
        })
        if (nextLevel) {
          nextUnit = await db.learningUnit.findFirst({
            where: { levelId: nextLevel.id, isActive: true },
            orderBy: { order: "asc" },
            select: { id: true },
          })
        }
      }
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-3 pb-24 pt-2 text-bc-text [overflow-wrap:anywhere] sm:px-6">
      <Link href="/arena/jalur-cerdas" className="inline-flex min-h-11 items-center gap-2 text-sm text-bc-text-2">
        <ArrowLeft size={16} aria-hidden /> Jalur Cerdas
      </Link>
      <Card as="section" variant="tint" accent className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-bc-icon bg-bc-aud-grad text-bc-on-brand" aria-hidden>
            <UnitIcon emoji={unit.emoji} className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-sm text-bc-text-2">{unit.level.title}</p>
            <h1 className="text-xl font-bold sm:text-2xl">{judul}</h1>
            {unit.subtitle && <p className="mt-1 text-sm text-bc-text-2">{unit.subtitle}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {questionCount > 0 && <span className="inline-flex items-center gap-2"><ListChecks size={17} aria-hidden />{questionCount} soal</span>}
          {isCompleted ? (
            <span className="inline-flex items-center gap-2 font-semibold"><CheckCircle2 size={17} aria-hidden />Unit selesai</span>
          ) : <span>Nilai minimal 70</span>}
        </div>
        {userProgress && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>{isCompleted ? "Nilai terbaik" : "Nilai terakhir"}</span>
              <span className="tabular-nums">{userProgress.score}/100</span>
            </div>
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-bc-surface-2">
              <div className="h-full rounded-full bg-bc-aud-grad" style={{ width: `${Math.max(0, Math.min(100, userProgress.score))}%` }} />
            </div>
          </div>
        )}
        {isUnlocked ? (
          <div className="grid gap-2">
            {nextUnit && (
              <Link href={`/arena/jalur-cerdas/${nextUnit.id}`} className={buttonClass({ variant: "accent", block: true })}>
                Unit berikutnya <ArrowRight size={18} aria-hidden />
              </Link>
            )}
            <Link href={`/arena/jalur-cerdas/${unitId}/lesson`} className={buttonClass({ variant: nextUnit ? "secondary" : "accent", block: true })}>
              {isCompleted ? <Sparkles size={18} aria-hidden /> : <BookOpen size={18} aria-hidden />}
              {isCompleted ? "Ulangi latihan" : userProgress ? "Coba lagi" : "Mulai latihan"}
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm"><Lock size={17} className="shrink-0" aria-hidden />Selesaikan unit sebelumnya untuk membuka latihan ini.</p>
            <Link href={prasyaratId ? `/arena/jalur-cerdas/${prasyaratId}` : "/arena/jalur-cerdas"} className={buttonClass({ variant: "accent", block: true })}>
              Ke unit sebelumnya <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        )}
      </Card>
      {isUnlocked && (
        <Card as="section" variant="surface" className="space-y-2">
          <h2 className="inline-flex items-center gap-2 font-semibold">
            <Trophy size={18} aria-hidden />{isCompleted ? "Hadiah yang kamu terima" : "Hadiah dasar"}
          </h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1"><Zap size={16} aria-hidden />{userProgress?.completed ? userProgress.xpEarned : unit.xpReward} XP</span>
            <span className="inline-flex items-center gap-1"><Coins size={16} aria-hidden />{userProgress?.completed ? userProgress.coinEarned : unit.coinReward} Koin Cerdas</span>
          </div>
          <p className="text-sm text-bc-text-2">
            {isCompleted
              ? "Kamu bisa memperbaiki nilai terbaik tanpa mendapat hadiah kedua."
              : "Hadiah diberikan sekali saat unit selesai. Jumlahnya bergantung pada nilai, bonus, dan batas XP harian."}
          </p>
        </Card>
      )}
    </main>
  )
}
