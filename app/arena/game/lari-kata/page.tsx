import ArenaLariKataPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function ArenaLariKataPage() {
  await enforceRegularGamePage("lari-kata")
  return <ArenaLariKataPageView />
}
