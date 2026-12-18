import {
  soalDenganKunci,
  unitPraBaca,
  type SoalPraBaca,
} from "@/lib/jalur-cerdas/prabaca-konten"

export interface KontenJalur {
  questions: { id: string; jawaban: string | number; tipe?: string }[]
  lesson?: unknown
  [kunci: string]: unknown
}

/** Level 1 selalu memakai isi pra-baca dari kode, bukan JSON lama di database. */
export function terapkanPraBaca(
  level: number | null | undefined,
  judul: string | null | undefined,
  mentah: string | null | undefined,
): KontenJalur {
  let dasar: KontenJalur = { questions: [] }
  if (mentah) {
    try {
      const parsed = JSON.parse(mentah) as KontenJalur
      if (parsed && typeof parsed === "object") dasar = parsed
    } catch {
      dasar = { questions: [] }
    }
  }
  if (level !== 1 || !judul) return dasar
  const unit = unitPraBaca(judul)
  if (!unit) return dasar
  const questions = soalDenganKunci(unit.soal) as SoalPraBaca[]
  return {
    ...dasar,
    questions,
    lesson: {
      title: unit.judul,
      levelBand: "pra-baca",
      summary: unit.ringkas,
      explanation: unit.ringkas,
      examples: [],
      tips: [],
      beforePracticePrompt: unit.ringkas,
    },
  }
}
