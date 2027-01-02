import Link from "next/link";
import { Gamepad2, ArrowRight } from "lucide-react";
import { previewAllowed } from "@/lib/nalar/preview-gate.mjs";

export function NalarFounderCard({ user }: { user: { id: string; isFounder: boolean } | null }) {
  if (!previewAllowed(user)) return null;
  return (
    <Link href="/nalar" prefetch={false} className="group mb-4 flex min-h-20 items-center gap-3 rounded-2xl border border-bc-line bg-bc-surface p-4 text-bc-text transition hover:border-bc-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bc-surface-2 text-bc-accent-strong"><Gamepad2 size={24} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-wide text-bc-accent-strong">Pratinjau founder</span>
        <span className="block text-lg font-extrabold">NALAR</span>
        <span className="block text-sm text-bc-text-2">40 tingkat petualangan bahasa · uji coba internal</span>
      </span>
      <ArrowRight className="shrink-0 text-bc-accent-strong" size={20} aria-hidden="true" />
    </Link>
  );
}
