import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import MenaraCerdas from "@/components/game/MenaraCerdas"

export default async function MenaraCerdasPage() {
  await enforceRegularGamePage("menara")
  return (
    <div className="game-env game-env-menara fixed inset-0 z-[60]">
      <MenaraCerdas />
    </div>
  )
}
