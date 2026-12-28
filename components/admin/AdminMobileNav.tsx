"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal as MenuIcon, X, LogOut } from "lucide-react";
import { leaveAccount } from "@/lib/auth/leave-account";
import { AdminNavMenu } from "@/components/admin/AdminNavMenu";
import { AdminBrandIcon } from "@/components/admin/AdminBrandIcon";
import { activeAdminMenu, ADMIN_QUICK_TABS, NO_BOOK_ACCESS, type AdminMenuPermissions } from "@/lib/admin/menu";
import {
  NAV_ICON_CLASS, NAV_ICON_STROKE, NAV_ICON_INACTIVE,
  NAV_LINK_BASE, NAV_LINK_INACTIVE,
} from "@/components/shell/icon-tokens";

export default function AdminMobileNav({ permissions = NO_BOOK_ACCESS }: { permissions?: AdminMenuPermissions }) {
  const pathname = usePathname();
  const active = activeAdminMenu(pathname, permissions);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [drawer, setDrawer] = useState(false);

  function closeDrawer() { dialog.current?.close(); }
  function openDrawer() {
    if (!dialog.current?.open) dialog.current?.showModal();
    setDrawer(Boolean(dialog.current?.open));
  }

  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (media.matches) dialog.current?.close(); };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <>
      <div className="bc-mobile-nav bc-founder-nav fixed bottom-0 inset-x-0 z-40 rounded-t-bc-hero border border-b-0 border-bc-line bg-bc-surface shadow-bc-1 md:hidden safe-area-bottom">
        <nav aria-label="Akses cepat admin" className="mx-auto grid max-w-md grid-cols-5 gap-1 px-2 py-1">
          {ADMIN_QUICK_TABS.map(tab => {
            const tabActive = active?.domainId === tab.domainId;
            return (
              <Link key={tab.href} href={tab.href} aria-current={tabActive ? "location" : undefined}
                className={"bc-founder-tab flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-bc-ctl px-0.5 py-1 text-[10px] font-bold leading-tight focus-visible:ring-2 focus-visible:ring-bc-focus " +
                  (tabActive ? "text-bc-violet" : "text-bc-text-2")}>
                <span aria-hidden="true" className={"grid h-6 w-9 place-items-center rounded-full " + (tabActive ? "bg-bc-violet-soft" : "")}><tab.icon className="h-[18px] w-[18px]" /></span>{tab.label}
              </Link>
            );
          })}
          <button ref={trigger} type="button" aria-expanded={drawer} aria-haspopup="dialog" aria-controls="admin-menu-drawer"
            onClick={openDrawer}
            className={"bc-founder-tab flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-bc-ctl px-0.5 py-1 text-[10px] font-bold leading-tight focus-visible:ring-2 focus-visible:ring-bc-focus " +
              (drawer || active?.domainId === "operasional" || active?.domainId === "tata-kelola" ? "text-bc-violet" : "text-bc-text-2")}>
            <span aria-hidden="true" className={"grid h-6 w-9 place-items-center rounded-full " + (drawer || active?.domainId === "operasional" || active?.domainId === "tata-kelola" ? "bg-bc-violet-soft" : "")}><MenuIcon className="h-5 w-5" /></span>Menu
          </button>
        </nav>
      </div>

      <dialog ref={dialog} id="admin-menu-drawer" aria-labelledby="admin-menu-title"
        onClose={() => { setDrawer(false); if (!window.matchMedia("(min-width: 768px)").matches) trigger.current?.focus(); }}
        onClick={event => { if (event.target === event.currentTarget) closeDrawer(); }}
        onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); closeDrawer(); } }}
        className="bc-founder-drawer fixed inset-x-2 bottom-2 top-auto mx-auto my-0 h-[min(35rem,calc(100dvh_-_1rem))] max-h-none w-[calc(100%_-_1rem)] max-w-sm flex-col overflow-hidden rounded-bc-hero border border-bc-line bg-bc-surface p-0 text-bc-text shadow-bc-3 open:flex">
        <div className="p-3 border-b border-bc-line bg-bc-surface-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <AdminBrandIcon />
            <div className="min-w-0">
              <p id="admin-menu-title" className="font-bold text-bc-text text-sm">Menu Admin</p>
              <p className="text-xs text-bc-text-2">BahasaCerdas</p>
            </div>
          </div>
          <button type="button" autoFocus onClick={closeDrawer} aria-label="Tutup menu"
            className="w-11 h-11 shrink-0 rounded-bc-ctl border border-bc-line bg-bc-surface flex items-center justify-center text-bc-text focus-visible:ring-2 focus-visible:ring-violet-500">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <AdminNavMenu permissions={permissions} onNavigate={closeDrawer} searchable searchOpen={drawer} />
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 safe-area-bottom">
          <button type="button" onClick={() => leaveAccount("/login")}
            className={NAV_LINK_BASE + " " + NAV_LINK_INACTIVE + " min-h-11 w-full"} aria-label="Keluar">
            <LogOut className={NAV_ICON_CLASS + " " + NAV_ICON_INACTIVE} strokeWidth={NAV_ICON_STROKE} aria-hidden="true" />
            <span className="shell-label">Keluar</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
