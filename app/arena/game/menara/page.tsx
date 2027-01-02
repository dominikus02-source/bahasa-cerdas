import MenaraCerdasPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function MenaraCerdasPage() {
  await enforceRegularGamePage("menara")
  return <MenaraCerdasPageView />
}
