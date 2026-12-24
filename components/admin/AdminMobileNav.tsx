"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu as MenuIcon, X, LogOut } from "lucide-react";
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
      <div className="bc-mobile-nav fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-100 dark:border-slate-800 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] safe-area-bottom">
        <nav aria-label="Akses cepat admin" className="grid grid-cols-5">
          {ADMIN_QUICK_TABS.map(tab => {
            const tabActive = active?.domainId === tab.domainId;
            return (
              <Link key={tab.href} href={tab.href} aria-current={tabActive ? "location" : undefined}
                className={"flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 py-2 px-0.5 text-[10px] font-medium transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-500 " +
                  (tabActive ? "text-violet-600 dark:text-violet-400" : "text-slate-500 dark:text-slate-400")}>
                <tab.icon className="w-5 h-5" aria-hidden="true" />{tab.label}
              </Link>
            );
          })}
          <button ref={trigger} type="button" aria-expanded={drawer} aria-haspopup="dialog" aria-controls="admin-menu-drawer"
            onClick={openDrawer}
            className={"flex min-h-12 flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:ring-2 focus-visible:ring-violet-500 " +
              (active?.domainId === "operasional" || active?.domainId === "tata-kelola" ? "text-violet-600 dark:text-violet-400" : "text-slate-500 dark:text-slate-400")}>
            <MenuIcon className="w-5 h-5" aria-hidden="true" />Menu
          </button>
        </nav>
      </div>

      <dialog ref={dialog} id="admin-menu-drawer" aria-labelledby="admin-menu-title"
        onClose={() => { setDrawer(false); if (!window.matchMedia("(min-width: 768px)").matches) trigger.current?.focus(); }}
        onClick={event => { if (event.target === event.currentTarget) closeDrawer(); }}
        className="fixed inset-y-0 left-0 right-auto m-0 h-[100dvh] max-h-none w-[85%] max-w-sm p-0 open:flex flex-col text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 shadow-2xl backdrop:bg-black/40">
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
        <AdminNavMenu permissions={permissions} onNavigate={closeDrawer} />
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
