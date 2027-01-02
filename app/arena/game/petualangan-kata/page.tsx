import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import ZelbyDash from "@/components/game/ZelbyDash"

export default async function PetualanganKataPage() {
  await enforceRegularGamePage("petualangan-kata")
  return (
    <div className="game-env game-env-zelby fixed inset-0 z-[60]">
      <ZelbyDash />
    </div>
  )
}
