import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import BenarSalah from "@/components/game/BenarSalah"

export default async function BenarSalahPage() {
  await enforceRegularGamePage("benar-salah")
  return (
    <div className="game-env game-env-benar fixed inset-0 z-[60]">
      <BenarSalah />
    </div>
  )
}
