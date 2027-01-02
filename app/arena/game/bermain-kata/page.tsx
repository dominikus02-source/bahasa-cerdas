import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import BermainKataGame from "@/components/game/BermainKataGame"

export default async function BermainKataPage() {
  await enforceRegularGamePage("bermain-kata")
  return (
    <div className="game-env game-env-bermain-kata game-fullscreen min-h-screen">
      <BermainKataGame />
    </div>
  )
}
