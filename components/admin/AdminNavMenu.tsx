"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { adminMenu, activeAdminMenu, NO_BOOK_ACCESS } from "@/lib/admin/menu";
import type { AdminMenuPermissions } from "@/lib/admin/menu";
import {
  NAV_ICON_CLASS, NAV_ICON_STROKE, NAV_ICON_ACTIVE, NAV_ICON_INACTIVE,
  NAV_LINK_BASE, NAV_LINK_ACTIVE, NAV_LINK_INACTIVE,
} from "@/components/shell/icon-tokens";

/** One navigation renderer for both shells. Only the current domain opens by default. */
export function AdminNavMenu({ permissions = NO_BOOK_ACCESS, onNavigate }: {
  permissions?: AdminMenuPermissions;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = activeAdminMenu(pathname, permissions);
  const activeDomain = active?.domainId ?? "ringkasan";
  const [expanded, setExpanded] = useState<string | null>(activeDomain);
  const prefix = useId();
  useEffect(() => { setExpanded(activeDomain); }, [pathname, activeDomain]);

  return (
    <nav aria-label="Menu admin" className="flex-1 overflow-y-auto py-3 px-2 min-h-0">
      {adminMenu(permissions).map(domain => {
        const isOpen = expanded === domain.id;
        const isActive = active?.domainId === domain.id;
        const sectionId = prefix + "-" + domain.id;
        return (
          <div key={domain.id} className="mb-1">
            <button type="button" aria-label={domain.label} title={domain.label} aria-expanded={isOpen} aria-controls={sectionId}
              onClick={() => setExpanded(previous => previous === domain.id ? null : domain.id)}
              className={NAV_LINK_BASE + " min-h-11 w-full focus-visible:ring-2 focus-visible:ring-violet-500 " + (isActive ? "text-violet-700 dark:text-violet-300" : NAV_LINK_INACTIVE)}>
              <domain.icon className={NAV_ICON_CLASS + " " + (isActive ? NAV_ICON_ACTIVE : NAV_ICON_INACTIVE)} strokeWidth={NAV_ICON_STROKE} aria-hidden="true" />
              <span className="shell-label flex-1 text-left whitespace-normal leading-snug">{domain.label}</span>
              <ChevronDown aria-hidden="true" className={"w-4 h-4 shrink-0 transition-transform motion-reduce:transition-none " + (isOpen ? "" : "-rotate-90")} />
            </button>
            <div id={sectionId} hidden={!isOpen} className="ml-3 pl-3 border-l border-slate-100 dark:border-slate-800">
              {domain.items.map(item => {
                const itemActive = active?.href === item.href;
                return (
                  <Link key={item.href} href={item.href} onClick={onNavigate}
                    aria-label={item.label} title={item.label} aria-current={itemActive ? "page" : undefined}
                    className={NAV_LINK_BASE + " min-h-11 text-[13px] focus-visible:ring-2 focus-visible:ring-violet-500 " + (itemActive ? NAV_LINK_ACTIVE : NAV_LINK_INACTIVE)}>
                    <item.icon className={"w-4 h-4 shrink-0 " + (itemActive ? NAV_ICON_ACTIVE : NAV_ICON_INACTIVE)} strokeWidth={NAV_ICON_STROKE} aria-hidden="true" />
                    <span className="shell-label whitespace-normal leading-snug">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
