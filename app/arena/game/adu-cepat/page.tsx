import AduCepatClient from "./AduCepatClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function GamePage() {
  await enforceRegularGamePage("adu-cepat")
  return <AduCepatClient />
}
