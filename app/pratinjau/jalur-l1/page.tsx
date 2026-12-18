import { notFound } from "next/navigation"
import { PraBacaContoh } from "./contoh"

export const dynamic = "force-dynamic"

/** Tangkapan layar Level 1. Hanya bila BC_UI_PREVIEW=1. */
export default function Page() {
  if (process.env.BC_UI_PREVIEW !== "1") notFound()
  return <PraBacaContoh />
}
