import SusunKataPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function SusunKataPage() {
  await enforceRegularGamePage("susun-kata")
  return <SusunKataPageView />
}
