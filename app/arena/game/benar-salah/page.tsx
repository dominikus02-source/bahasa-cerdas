import BenarSalahPageView from "./GameClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function BenarSalahPage() {
  await enforceRegularGamePage("benar-salah")
  return <BenarSalahPageView />
}
