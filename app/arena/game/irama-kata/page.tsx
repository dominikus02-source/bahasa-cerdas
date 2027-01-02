import IramaKataPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function IramaKataPage() {
  await enforceRegularGamePage("irama-kata")
  return <IramaKataPageView />
}
