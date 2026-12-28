"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { adminMenu, activeAdminMenu, NO_BOOK_ACCESS } from "@/lib/admin/menu";
import type { AdminMenuPermissions } from "@/lib/admin/menu";
import { FINANCE_TABS } from "@/lib/finance/nav";
import {
  NAV_ICON_CLASS, NAV_ICON_STROKE, NAV_ICON_ACTIVE, NAV_ICON_INACTIVE,
  NAV_LINK_BASE, NAV_LINK_ACTIVE, NAV_LINK_INACTIVE,
} from "@/components/shell/icon-tokens";

/** One navigation renderer for both shells. Only the current domain opens by default. */
export function AdminNavMenu({ permissions = NO_BOOK_ACCESS, onNavigate, searchable = false, searchOpen = true }: {
  permissions?: AdminMenuPermissions;
  onNavigate?: () => void;
  searchable?: boolean;
  searchOpen?: boolean;
}) {
  const pathname = usePathname();
  const active = activeAdminMenu(pathname, permissions);
  const activeDomain = active?.domainId ?? "ringkasan";
  const [expanded, setExpanded] = useState<string | null>(activeDomain);
  const prefix = useId();
  const [query, setQuery] = useState("");
  const menuScroll = useRef<HTMLDivElement>(null);
  useEffect(() => { setExpanded(activeDomain); setQuery(""); }, [pathname, activeDomain]);
  useEffect(() => { if (!searchOpen) setQuery(""); }, [searchOpen]);
  const domains = adminMenu(permissions);
  const needle = searchable ? query.trim().toLocaleLowerCase("id-ID") : "";
  useEffect(() => { if (searchable && menuScroll.current) menuScroll.current.scrollTop = 0; }, [needle, searchable]);
  const matches = needle ? domains.flatMap(domain => domain.items.flatMap(item =>
    [item, ...(item.href === "/admin/keuangan"
      ? FINANCE_TABS.filter(tab => tab.href !== item.href).map(tab => ({ label: tab.label, href: tab.href, icon: item.icon }))
      : [])].filter(target =>
      target.label.toLocaleLowerCase("id-ID").includes(needle) || domain.label.toLocaleLowerCase("id-ID").includes(needle)),
  )) : [];
  const searchActive = matches.find(item => item.href === pathname.replace(/\/$/, ""))?.href ?? active?.href;

  return (
    <nav aria-label="Menu admin" className={searchable ? "flex min-h-0 flex-1 flex-col px-2 py-3" : "flex-1 overflow-y-auto py-3 px-2 min-h-0"}>
      {searchable && (
        <label className="mx-1 mb-2 flex min-h-11 shrink-0 items-center gap-2 rounded-bc-ctl border border-bc-line bg-bc-surface-2 px-3 text-bc-text-2 focus-within:ring-2 focus-within:ring-bc-focus">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="sr-only">Cari menu admin</span>
          <input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)}
            placeholder="Cari menu" className="min-h-11 w-full min-w-0 bg-transparent text-sm text-bc-text focus:outline-none" />
        </label>
      )}
      <div ref={menuScroll} data-admin-menu-scroll className={searchable ? "min-h-0 flex-1 overflow-y-auto px-1" : undefined}>
      {needle ? (
        <div>
          <p role="status" className="px-3 py-1 text-xs text-bc-text-2">{matches.length ? matches.length + " menu ditemukan" : "Tidak ada menu yang cocok"}</p>
          {matches.map(item => {
            const itemActive = searchActive === item.href;
            return <Link key={item.href} href={item.href} onClick={() => { setQuery(""); onNavigate?.(); }}
              aria-current={itemActive ? "page" : undefined}
              className={NAV_LINK_BASE + " min-h-11 text-[13px] focus-visible:ring-2 focus-visible:ring-bc-focus " + (itemActive ? NAV_LINK_ACTIVE : NAV_LINK_INACTIVE)}>
              <item.icon className={"w-4 h-4 shrink-0 " + (itemActive ? NAV_ICON_ACTIVE : NAV_ICON_INACTIVE)} strokeWidth={NAV_ICON_STROKE} aria-hidden="true" />
              <span className="shell-label whitespace-normal leading-snug">{item.label}</span>
            </Link>;
          })}
        </div>
      ) : domains.map(domain => {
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
      </div>
    </nav>
  );
}
