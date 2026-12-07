import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Buku Interaktif SD",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <section className="min-h-dvh bg-bc-bg px-3 py-4 sm:py-8 text-bc-text sm:px-6">
      <div className="mx-auto max-w-xl space-y-4 sm:space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="font-semibold">BahasaCerdas</Link>
          <span className="inline-flex items-center gap-2 text-sm text-bc-text-2">
            <BookOpen size={16} aria-hidden="true" /> Buku Interaktif SD
          </span>
        </header>
        <Card as="article" variant="surface" accent className="space-y-4">{children}</Card>
        <footer className="text-sm text-bc-text-2">Bahasa Cerdas Indonesia</footer>
      </div>
    </section>
  );
}
