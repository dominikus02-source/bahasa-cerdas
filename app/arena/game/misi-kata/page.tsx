import MisiKataClient from "./MisiKataClient"
import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"

export default async function GamePage() {
  await enforceRegularGamePage("misi-kata")
  return <MisiKataClient />
}
