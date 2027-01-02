import { notFound } from "next/navigation"
import BermainKataGame from "@/components/game/BermainKataGame"
import { playgroundArtReady } from "@/lib/arena-junior/playground-art"
import { getUser } from "@/lib/supabase/server"
import { juniorPilotAllowed, pilotGames, pilotGrade, pilotHref, PILOT_LABELS } from "@/lib/arena-junior/pilot"

export default async function JuniorBermainPage({ searchParams }: { searchParams: Promise<{ jenjang?: string }> }) {
  const user = await getUser()
  if (!juniorPilotAllowed(user)) notFound()
  const grade = pilotGrade((await searchParams).jenjang)
  const level = pilotGames(grade).bermain
  if (!level) notFound()
  const character = await playgroundArtReady(user) ? "/api/arena-junior/pratinjau/art/kata" : null
  return <BermainKataGame key={grade} previewCharacterSrc={character} guestMode backHref={pilotHref(grade)} backLabel="Arena Junior" lockedLevel={level} onlyModes={grade === "K1" ? ["susun", "rumpang"] : undefined} statusLabel={`Pratinjau pendiri · ${PILOT_LABELS[grade]}. Poin hanya berlaku dalam sesi ini; tidak disimpan ke profil maupun nilai kelas. Suara perangkat dinonaktifkan.`} />
}
