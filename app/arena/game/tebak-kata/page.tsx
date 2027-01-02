import TebakKataPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function TebakKataPage() {
  await enforceRegularGamePage("tebak-kata")
  return <TebakKataPageView />
}
