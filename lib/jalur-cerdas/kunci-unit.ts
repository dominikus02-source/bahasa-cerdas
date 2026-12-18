import { db } from "@/lib/db"

/**
 * Satu aturan kunci untuk halaman dan API.
 * Unit pertama sebuah level tetap terkunci bila level sebelumnya belum selesai.
 */
export async function idPrasyaratUnit(unit: {
  levelId: string
  order: number
  level: { level: number }
}): Promise<string | null> {
  const [sebelumnya, levelSebelum] = await Promise.all([
    db.learningUnit.findFirst({
      where: { levelId: unit.levelId, order: { lt: unit.order }, isActive: true },
      orderBy: { order: "desc" },
      select: { id: true },
    }),
    db.learningLevel.findFirst({
      where: { type: "JALUR", level: { lt: unit.level.level } },
      orderBy: { level: "desc" },
      select: { id: true },
    }),
  ])

  if (sebelumnya) return sebelumnya.id
  if (!levelSebelum) return null
  const terakhir = await db.learningUnit.findFirst({
    where: { levelId: levelSebelum.id, isActive: true },
    orderBy: { order: "desc" },
    select: { id: true },
  })
  return terakhir?.id ?? null
}

export function unitTerbuka(prasyaratId: string | null, prasyaratSelesai: boolean): boolean {
  if (!prasyaratId) return true
  return prasyaratSelesai
}
