"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { LogOut, ChevronRight, Bell, BellRing, X } from "lucide-react";
import { AdminNavMenu } from "@/components/admin/AdminNavMenu";
import { AdminBrandIcon } from "@/components/admin/AdminBrandIcon";
import { NO_BOOK_ACCESS, type AdminMenuPermissions } from "@/lib/admin/menu";
import { leaveAccount } from "@/lib/auth/leave-account";
import { ACTION_ICON_CLASS } from "@/components/shell/icon-tokens";

interface Props {
  user: { fullName: string; avatar?: string | null; id?: string };
  permissions?: AdminMenuPermissions;
}

export function AdminSidebar({ user, permissions = NO_BOOK_ACCESS }: Props) {
  const [notifs, setNotifs] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);

  const fetchNotifs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications?unread=true");
      const data = await res.json();
      setNotifs(data.notifications || []);
      setUnread(data.unreadCount || 0);
    } catch {}
  }, []);

  // 3 min poll, pauses when tab hidden.
  useEffect(() => {
    fetchNotifs();
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchNotifs();
    }, 180000);
    return () => clearInterval(t);
  }, [fetchNotifs]);

  const markRead = async (id: string) => {
    await fetch("/api/admin/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    fetchNotifs();
  };

  const handleLogout = async () => {
    await leaveAccount("/login");
  };

  return (
    <div className="bc-founder-sidebar flex min-h-0 flex-1 flex-col bg-bc-surface">
      {/* ── Brand ── */}
      <div className="px-3 py-4 border-b border-bc-line bg-bc-surface">
        <Link href="/admin/executive" className="flex items-center gap-2.5 min-w-0 focus-visible:ring-2 focus-visible:ring-violet-500 rounded-bc-sm">
          <AdminBrandIcon />
          <div className="min-w-0">
            <p className="shell-label font-bold text-bc-text text-sm truncate">Panel Admin</p>
            <p className="shell-label text-[11px] font-medium text-bc-text-2">BahasaCerdas · Founder</p>
          </div>
        </Link>
      </div>

      {/* ── User + Notifications ── */}
      <div className="shell-user px-4 py-3 border-b border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-bc-violet-soft ring-1 ring-bc-line flex items-center justify-center text-bc-violet font-bold text-sm shrink-0">
              {user.fullName.slice(0, 2).toUpperCase()}
            </div>
            <p className="shell-label text-sm font-semibold text-slate-900 truncate dark:text-slate-100">{user.fullName}</p>
          </div>
          <div className="relative">
            <button onClick={() => setShowNotifs(!showNotifs)} className="relative p-2 rounded-lg hover:bg-slate-200 transition-colors dark:hover:bg-slate-700" aria-label={unread > 0 ? `Notifikasi (${unread} belum dibaca)` : "Notifikasi"}>
              {unread > 0 ? <BellRing className={`${ACTION_ICON_CLASS} text-amber-500 dark:text-amber-400`} /> : <Bell className={`${ACTION_ICON_CLASS} text-slate-400`} />}
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </button>

            {showNotifs && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowNotifs(false)} />
                <div className="absolute left-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-slate-200 shadow-xl z-50 max-h-96 overflow-y-auto dark:bg-slate-900 dark:border-slate-700">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Notifikasi</span>
                    {unread > 0 && (
                      <button onClick={() => markRead("all")} className="text-[10px] text-violet-600 dark:text-violet-400 hover:text-violet-800 font-medium">
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  {notifs.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs">Tidak ada notifikasi</div>
                  ) : (
                    notifs.map((n) => (
                      <div key={n.id} className="px-4 py-3 hover:bg-slate-50 border-b border-slate-50 last:border-0 dark:hover:bg-slate-800/60 dark:border-slate-800/60">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{n.body}</p>
                            <p className="text-[9px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                          </div>
                          {!n.isRead && (
                            <button onClick={() => markRead(n.id)} className="shrink-0 p-1 rounded hover:bg-slate-200">
                              <X size={10} className="text-slate-400" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <AdminNavMenu permissions={permissions} />

      {/* ── Footer ── */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800">
        <Link href="/" className="shell-link flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors mb-1 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60">
          <ChevronRight className={`${ACTION_ICON_CLASS} shrink-0`} /> <span className="shell-label">Ke Website</span>
        </Link>
        <button onClick={handleLogout} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-500/10">
          <LogOut className={`${ACTION_ICON_CLASS} shrink-0`} /> <span className="shell-label">Keluar</span>
        </button>
      </div>
    </div>
  );
}
