import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

import KuisTempurHub from "@/components/game/KuisTempurHub"

export default async function KuisTempurPage() {
  await enforceRegularGamePage("kuis-tempur")
  return <KuisTempurHub />
}
