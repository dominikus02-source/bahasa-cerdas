/**
 * Selaraskan JSON Level 1 di database dengan isi pra-baca.
 * Tidak menghapus unit dan tidak mengubah id, jadi UserUnitProgress tetap menempel.
 *
 *   npx tsx scripts/apply-jalur-l1-prabaca.ts
 *   npx tsx scripts/apply-jalur-l1-prabaca.ts --execute
 *
 * Setelah deploy, layar sudah memakai modul kode. Skrip ini hanya menyamakan
 * baris database bila ingin cadangan JSON-nya ikut baru.
 */
import { PrismaClient } from "@prisma/client"
import { UNIT_PRABACA, soalDenganKunci } from "../lib/jalur-cerdas/prabaca-konten"

const EXECUTE = process.argv.includes("--execute")

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE TIDAK TERSEDIA. Lewati. Layar Level 1 tetap memakai modul kode.")
    process.exit(0)
  }
  const db = new PrismaClient()
  const level = await db.learningLevel.findFirst({
    where: { type: "JALUR", level: 1 },
    include: { units: true },
  })
  if (!level) {
    console.log("Level 1 belum ada. Tidak ada yang diubah.")
    await db.$disconnect()
    return
  }
  for (const paket of UNIT_PRABACA) {
    const unit = level.units.find((u) => u.title === paket.judul || paket.judulLama.includes(u.title))
    if (!unit) {
      console.log(`TIDAK KETEMU: ${paket.judul}`)
      continue
    }
    let dasar: Record<string, unknown> = {}
    try {
      dasar = unit.content ? (JSON.parse(unit.content) as Record<string, unknown>) : {}
    } catch {
      dasar = {}
    }
    const content = JSON.stringify({
      ...dasar,
      questions: soalDenganKunci(paket.soal),
      lesson: {
        title: paket.judul,
        levelBand: "pra-baca",
        summary: paket.ringkas,
        explanation: paket.ringkas,
        examples: [],
        tips: [],
        beforePracticePrompt: paket.ringkas,
      },
    })
    console.log(`${EXECUTE ? "UBAH" : "RENCANA"} ${unit.id} "${unit.title}" -> "${paket.judul}" (${paket.soal.length} soal)`)
    if (EXECUTE) {
      await db.learningUnit.update({
        where: { id: unit.id },
        data: { title: paket.judul, description: paket.ringkas, content },
      })
    }
  }
  await db.$disconnect()
  if (!EXECUTE) console.log("Dry-run. Tambahkan --execute untuk menulis.")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
