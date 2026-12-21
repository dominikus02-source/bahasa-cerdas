"use client";

import { Gem } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function MobilePremiumLink() {
  const path = usePathname();
  const active = path === "/murid/premium" || path?.startsWith("/murid/premium/");
  return (
    <Link href="/murid/premium" aria-label="Premium" title="Premium"
      aria-current={active ? "page" : undefined}
      className="grid size-[44px] shrink-0 place-items-center rounded-bc-sm text-bc-violet hover:bg-bc-surface-2 aria-[current=page]:bg-bc-violet-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-bc-focus md:hidden">
      <Gem size={20} aria-hidden />
    </Link>
  );
}
