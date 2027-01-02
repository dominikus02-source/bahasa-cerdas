import type { ArenaJuniorGrade, Role } from "@prisma/client"
import curriculum from "@/data/arena-junior/curriculum-map.json"
import { bacaIsiPelajaran } from "@/lib/arena-junior/soal"
import { mediaLessonReady } from "@/lib/arena-junior/media-store"

type User = { id: string; role: Role; isFounder: boolean }
export type PosisiPelajaran = { id: string; grade: ArenaJuniorGrade; stageOrder: number; unitOrder: number; lessonOrder: number }
export type ReleaseRow = PosisiPelajaran & { sourceKey: string | null; isActive: boolean; content: unknown; questionCount: number }
type GradeBand = "TK" | "Kelas 1" | "Kelas 2" | "Kelas 3" | "Kelas 4" | "Kelas 5" | "Kelas 6"
const gradeFor: Record<GradeBand, ArenaJuniorGrade> = {
  TK: "TK", "Kelas 1": "K1", "Kelas 2": "K2", "Kelas 3": "K3", "Kelas 4": "K4", "Kelas 5": "K5", "Kelas 6": "K6",
}

// 2 Jan author content audit: exact required stimulus positions, not generic
// lessonType (known inconsistent legacy templates). Each contains 5 intended
// media tasks. Reading subtitles explicitly remain reading, not listening.
export const AUDIO_REQUIRED = new Set([
  "stage_02_unit_05_lesson_01","stage_02_unit_05_lesson_02",
  "stage_03_unit_05_lesson_03","stage_03_unit_06_lesson_02",
  "stage_04_unit_04_lesson_03","stage_04_unit_06_lesson_01",
  "stage_05_unit_03_lesson_03","stage_05_unit_04_lesson_02",
  "stage_06_unit_02_lesson_03","stage_06_unit_03_lesson_02","stage_06_unit_04_lesson_01",
  "stage_07_unit_02_lesson_02",
])
export const STORYBOARD_REQUIRED = new Set(["stage_03_unit_05_lesson_02"])

export const plan = curriculum.stages.flatMap(stage => stage.units.flatMap(unit => unit.lessons.map(lesson => ({
  sourceKey: lesson.id, grade: gradeFor[stage.gradeBand as GradeBand], stageOrder: stage.order,
  stageTitle: stage.title, themeColor: stage.themeColor ?? null, icon: stage.icon ?? null,
  unitOrder: unit.order, unitTitle: unit.title, lessonOrder: lesson.order, title: lesson.title,
  subtitle: lesson.subtitle ?? null, estimatedMinutes: lesson.estimatedMinutes,
  xpReward: lesson.xpReward, questionCount: lesson.questionCount, lessonType: lesson.lessonType,
  characterHint: lesson.characterHint,
}))))
export type PlannedLesson = typeof plan[number]
export function positionKey(row: Omit<PosisiPelajaran, "id">) {
  return [row.grade, row.stageOrder, row.unitOrder, row.lessonOrder].join(":")
}
const planByPosition = new Map(plan.map(p => [positionKey(p), p]))
export type AlasanBelumSiap = "belum-diisi" | "nonaktif" | "identitas-belum-cocok" | "konten-tidak-valid" | "media-wajib-belum-ada" | "media-belum-tersedia"
export type Readiness = { ready: true; reason: null } | { ready: false; reason: AlasanBelumSiap }

export function plannedSource(row: Omit<PosisiPelajaran, "id">): PlannedLesson | undefined {
  return planByPosition.get(positionKey(row))
}

/** Same predicate for card, CTA, denominator, preview and submit. No silent
 * release on missing rows, source mismatch, invalid content, or wrong modality. */
export async function kesiapanPelajaran(row: ReleaseRow, user: User): Promise<Readiness> {
  const planned = plannedSource(row)
  if (!planned || row.sourceKey !== planned.sourceKey) return { ready: false, reason: "identitas-belum-cocok" }
  if (!row.isActive) return { ready: false, reason: "nonaktif" }
  if (row.content === null || row.content === undefined) return { ready: false, reason: "belum-diisi" }
  const isi = bacaIsiPelajaran(row.content)
  if (!isi || row.questionCount !== planned.questionCount || isi.soal.length !== planned.questionCount) return { ready: false, reason: "konten-tidak-valid" }
  const required = AUDIO_REQUIRED.has(planned.sourceKey) ? "simak-audio" : STORYBOARD_REQUIRED.has(planned.sourceKey) ? "cerita-gambar" : null
  if (required && !isi.soal.every(s => s.tipe === required)) {
    return { ready: false, reason: "media-wajib-belum-ada" }
  }
  if (!(await mediaLessonReady(isi.soal, user))) return { ready: false, reason: "media-belum-tersedia" }
  return { ready: true, reason: null }
}

export type StatusPelajaran = "siap" | "terkunci-urutan" | "terkunci-rilis" | "belum-tersedia" | "pendamping"
type Progres = { lessonId: string; completed: boolean }
type Node<T extends ReleaseRow> = {
  planned: PlannedLesson; row: T | undefined; ready: boolean; reason: AlasanBelumSiap | null;
  status: StatusPelajaran; released: boolean; completed: boolean
}

/** All planned positions participate: gaps cannot be skipped or masked by
 * historical direct-URL completion. Lower SD remediation is separately open
 * for valid lessons; TK is always guided/non-scored for actual children. */
export async function nilaiRilisJenjang<T extends ReleaseRow>(
  grade: ArenaJuniorGrade, rows: readonly T[], progress: readonly Progres[], user: User, mode: "urutan" | "remediasi" | "pratinjau",
): Promise<Node<T>[]> {
  const byPosition = new Map(rows.map(r => [positionKey(r), r]))
  const byProgress = new Map(progress.map(p => [p.lessonId, p.completed]))
  let previousReleased: boolean = true
  let previousCompleted: boolean = true
  const nodes: Node<T>[] = []
  for (const planned of plan.filter(p => p.grade === grade)) {
    const row = byPosition.get(positionKey(planned))
    const readiness = row ? await kesiapanPelajaran(row, user) : { ready: false, reason: "belum-diisi" } as const
    const guideOnly = grade === "TK" && mode !== "pratinjau"
    const released: boolean = !guideOnly && readiness.ready && (mode !== "urutan" || previousReleased)
    const unlocked: boolean = released && (mode !== "urutan" || previousCompleted)
    const complete: boolean = unlocked && mode !== "pratinjau" && !!row && byProgress.get(row.id) === true
    const status: StatusPelajaran = guideOnly ? "pendamping" : !readiness.ready ? "belum-tersedia" :
      !released ? "terkunci-rilis" : !unlocked ? "terkunci-urutan" : "siap"
    nodes.push({ planned, row, ready: readiness.ready, reason: readiness.reason, status, released, completed: complete })
    if (mode === "urutan") {
      previousReleased = released
      previousCompleted = complete
    }
  }
  return nodes
}
