import Link from "next/link"
import { Gamepad2, ArrowRight } from "lucide-react"
import { teacherAllowed } from "@/lib/nalar/preview-gate.mjs"

export function NalarTeacherCard({ user }: { user: { id: string; role: string; isFounder: boolean } | null }) {
  if (!teacherAllowed(user)) return null
  return (
    <Link href="/nalar/guru" prefetch={false} className="group mb-4 flex min-h-20 items-center gap-3 rounded-2xl border border-bc-line bg-bc-surface p-4 text-bc-text transition hover:border-bc-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bc-surface-2 text-bc-accent-strong"><Gamepad2 size={24} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-wide text-bc-accent-strong">Gim literasi · akses awal</span>
        <span className="block text-lg font-extrabold">NALAR</span>
        <span className="block text-sm text-bc-text-2">90 tingkat latihan dan 10 kegiatan PAUD bersama pendamping</span>
      </span>
      <ArrowRight className="shrink-0 text-bc-accent-strong" size={20} aria-hidden="true" />
    </Link>
  )
}
