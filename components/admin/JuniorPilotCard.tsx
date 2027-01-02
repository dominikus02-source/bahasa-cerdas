import Link from "next/link"
import { ArrowRight, Sprout } from "lucide-react"
import { JUNIOR_PREVIEW_PATH, juniorPilotAllowed } from "@/lib/arena-junior/pilot"

export function JuniorPilotCard({ user }: { user: { id: string; isFounder: boolean } | null }) {
  if (!juniorPilotAllowed(user)) return null
  return (
    <Link href={JUNIOR_PREVIEW_PATH} prefetch={false} className="group mb-4 flex min-h-20 items-center gap-3 rounded-2xl border border-bc-line bg-bc-surface p-4 text-bc-text transition hover:border-bc-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bc-surface-2 text-bc-accent-strong"><Sprout size={24} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-wide text-bc-accent-strong">Pratinjau pendiri</span>
        <span className="block text-lg font-extrabold">Arena Junior</span>
        <span className="block text-sm text-bc-text-2">PAUD–SD · jalur belajar &amp; taman bermain · tanpa menyimpan progres</span>
      </span>
      <ArrowRight className="shrink-0 text-bc-accent-strong" size={20} aria-hidden="true" />
    </Link>
  )
}
