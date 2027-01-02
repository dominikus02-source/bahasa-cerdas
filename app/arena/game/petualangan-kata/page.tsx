import PetualanganKataPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function PetualanganKataPage() {
  await enforceRegularGamePage("petualangan-kata")
  return <PetualanganKataPageView />
}
