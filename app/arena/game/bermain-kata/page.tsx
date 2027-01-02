import BermainKataPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function BermainKataPage() {
  await enforceRegularGamePage("bermain-kata")
  return <BermainKataPageView />
}
