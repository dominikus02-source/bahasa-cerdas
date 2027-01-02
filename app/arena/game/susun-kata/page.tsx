import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import SusunKataGame from "@/components/game/SusunKata"

export default async function SusunKataPage() {
  await enforceRegularGamePage("susun-kata")
  return (
    <div className="game-env game-env-susun game-fullscreen min-h-screen bg-[#F2F2F7]">
      <SusunKataGame />
    </div>
  )
}
