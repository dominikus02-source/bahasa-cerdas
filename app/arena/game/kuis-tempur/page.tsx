import KuisTempurPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function KuisTempurPage() {
  await enforceRegularGamePage("kuis-tempur")
  return <KuisTempurPageView />
}
