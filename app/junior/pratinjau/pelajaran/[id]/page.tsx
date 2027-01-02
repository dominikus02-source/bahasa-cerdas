import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { playgroundArtReady } from "@/lib/arena-junior/playground-art"
import { getUser } from "@/lib/supabase/server"
import { juniorPilotAllowed, pilotHref } from "@/lib/arena-junior/pilot"
import { kesiapanPelajaran } from "@/lib/arena-junior/release"
import { acakOpsi, bacaIsiPelajaran, benihPercobaan, sanitasiSoal } from "@/lib/arena-junior/soal"
import { Pemutar } from "../../../pelajaran/[id]/pemutar"

export default async function JuniorPilotLessonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!juniorPilotAllowed(user) || !user) notFound()
  const { id } = await params
  const lesson = await db.arenaJuniorLesson.findUnique({ where: { id }, select: { id: true, title: true, grade: true, sourceKey: true, stageOrder: true, unitOrder: true, lessonOrder: true, questionCount: true, content: true, isActive: true, characterHint: true, updatedAt: true } })
  const isi = lesson?.isActive ? bacaIsiPelajaran(lesson.content) : null
  if (!lesson || !isi || !(await kesiapanPelajaran(lesson, user)).ready) notFound()
  const percobaan = 1
  const character = await playgroundArtReady(user) ? "/api/arena-junior/pratinjau/art/cerdas" : null
  return <Pemutar key={lesson.id} previewCharacterSrc={character} pelajaranId={lesson.id} judul={lesson.title} karakter={lesson.characterHint} percobaan={percobaan}
    soal={sanitasiSoal(acakOpsi(isi.soal, benihPercobaan(user.id, lesson.id, percobaan)))}
    previewMode guidedMode={lesson.grade === "TK"} revision={lesson.updatedAt.toISOString()} backHref={pilotHref(lesson.grade)} submitEndpoint={`/api/arena-junior/pratinjau/pelajaran/${encodeURIComponent(lesson.id)}/submit`} />
}
