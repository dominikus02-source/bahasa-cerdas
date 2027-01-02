import TantangClient from "./TantangClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function GamePage() {
  await enforceRegularGamePage("tantang")
  return <TantangClient />
}
