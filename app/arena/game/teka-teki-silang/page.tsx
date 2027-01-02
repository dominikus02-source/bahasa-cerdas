import TekaTekiSilangPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function TekaTekiSilangPage() {
  await enforceRegularGamePage("teka-teki-silang")
  return <TekaTekiSilangPageView />
}
