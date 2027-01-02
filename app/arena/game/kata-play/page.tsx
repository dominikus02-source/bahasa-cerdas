import { enforceRegularGamePage } from "@/lib/arena/regular-audience-server"
import { redirect } from "next/navigation"

export default async function LegacyKataPlayPage() {
  await enforceRegularGamePage("kata-play")
  redirect("/arena/game/bermain-kata")
}
