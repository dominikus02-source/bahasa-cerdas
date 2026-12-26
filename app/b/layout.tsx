import Image from "next/image";
import Link from "next/link";
import { BookOpen, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND_ICON, BRAND_ICON_DARK } from "@/lib/brand";
import "./buku.css";

export const metadata: Metadata = {
  title: "Buku Interaktif",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="bc-book">
      <div className="bb-frame">
        <header className="bb-topbar">
          <Link href="/" className="bb-brand" aria-label="BahasaCerdas">
            <Image src={BRAND_ICON_DARK} alt="" width={36} height={36} className="block dark:hidden" />
            <Image src={BRAND_ICON} alt="" width={36} height={36} className="hidden dark:block" />
            <span className="bb-brand-word">Bahasa<span>Cerdas</span></span>
          </Link>
          <Link href="/b" prefetch={false} className="bb-nav-link">
            <BookOpen size={16} aria-hidden="true" /> Buku Interaktif
          </Link>
        </header>
        <main id="main-content">{children}</main>
        <footer className="bb-footer">
          <span>PT Bahasa Cerdas Indonesia</span>
          <span className="bb-footer-note"><ShieldCheck size={15} aria-hidden="true"/> Pendamping belajar SD–SMA</span>
        </footer>
      </div>
    </div>
  );
}
