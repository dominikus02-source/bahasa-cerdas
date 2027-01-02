import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import TebakKataGame from "@/components/game/TebakKata"

export default async function TebakKataPage() {
  await enforceRegularGamePage("tebak-kata")
  return (
    <div className="game-env game-env-tebak game-fullscreen min-h-screen bg-[#F2F2F7]">
      <TebakKataGame />
    </div>
  )
}
