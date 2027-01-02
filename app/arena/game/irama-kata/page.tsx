import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import IramaKata from "@/components/game/IramaKata"

export default async function IramaKataPage() {
  await enforceRegularGamePage("irama-kata")
  return (
    <div className="game-env game-env-irama fixed inset-0 z-[60]">
      <IramaKata />
    </div>
  )
}
