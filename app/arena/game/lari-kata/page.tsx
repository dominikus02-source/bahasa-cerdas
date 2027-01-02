import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import LariKataGame from "@/components/game/LariKata"

export default async function ArenaLariKataPage() {
  await enforceRegularGamePage("lari-kata")
  return (
    <div className="game-env game-env-lari fixed inset-0 z-[60]">
      <LariKataGame />
    </div>
  )
}
