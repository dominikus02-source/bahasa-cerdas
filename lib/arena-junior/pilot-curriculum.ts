import { db } from "@/lib/db"
import { AUDIO_REQUIRED, STORYBOARD_REQUIRED, nilaiRilisJenjang, type ReleaseRow } from "@/lib/arena-junior/release"
import type { Role } from "@prisma/client"
import type { PilotGrade } from "@/lib/arena-junior/pilot"

type User = { id: string; role: Role; isFounder: boolean }
type Row = ReleaseRow & { stageTitle: string; unitTitle: string; title: string; estimatedMinutes: number }

/** Exact same planned positions and readiness as student route and submit.
 * Preview only: no sequence lock, no progress lookup, no answer keys in DTO. */
export async function mapPilotCurriculum(grade: PilotGrade, rows: Row[], user: User) {
  const nodes = await nilaiRilisJenjang(grade, rows, [], user, "pratinjau")
  const units = [...new Set(nodes.map(n => n.planned.unitOrder))].map(order => {
    const selected = nodes.filter(n => n.planned.unitOrder === order)
    return { order, title: selected[0].planned.unitTitle, lessons: selected.map(({ planned, row, ready, reason, status }) => ({
      id: row?.id ?? "rencana:" + planned.sourceKey,
      title: ready && row ? row.title : planned.title,
      minutes: row?.estimatedMinutes ?? planned.estimatedMinutes,
      ready: status === "siap" && ready && Boolean(row),
      reason,
      stimulus: AUDIO_REQUIRED.has(planned.sourceKey) ? "audio" as const : STORYBOARD_REQUIRED.has(planned.sourceKey) ? "gambar" as const : "visual-teks" as const,
    })) }
  })
  return { source: rows.length ? "database" as const : "plan" as const, title: nodes[0]?.planned.stageTitle ?? "Jalur bahasa", units }
}

export async function readPilotCurriculum(grade: PilotGrade, user: User) {
  // Read only. Content/keys and raw media references never leave this projection.
  const rows = await db.arenaJuniorLesson.findMany({
    where: { grade }, orderBy: [{ unitOrder: "asc" }, { lessonOrder: "asc" }],
    select: { id: true, grade: true, sourceKey: true, stageOrder: true, stageTitle: true, unitOrder: true, unitTitle: true, lessonOrder: true, title: true, estimatedMinutes: true, content: true, isActive: true, questionCount: true },
  })
  return mapPilotCurriculum(grade, rows, user)
}
