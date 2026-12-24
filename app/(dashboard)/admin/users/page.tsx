"use client";

import { useTypedConfirm, adminConfirmHeaders } from "@/components/admin/TypedConfirm";
import { useState, useEffect, useCallback, useRef } from "react";
import { Crown, Search, Users, X, Loader2, ToggleRight } from "lucide-react";
import { UserAnalytics, type UserAnalyticsData } from "./_components/user-analytics";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const { confirm: konfirmasi, dialog: dialogKonfirmasi } = useTypedConfirm();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [acting, setActing] = useState(false);
  const [analytics, setAnalytics] = useState<UserAnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const listGeneration = useRef(0);
  const listReady = useRef(false);
  const actionPending = useRef(false);
  const invalidateList = useCallback(() => {
    ++listGeneration.current;
    listReady.current = false;
    setSelected(new Set());
    setUsers([]);
    setLoading(true);
    setListError(false);
    return listGeneration.current;
  }, []);

  const fetchUsers = useCallback(async () => {
    const generation = invalidateList();
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      params.set("page", String(page));
      params.set("limit", "50");

      const res = await fetch(`/api/admin/users?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error("users_failed");
      const data = await res.json();
      if (generation !== listGeneration.current) return;
      if (!Array.isArray(data.users)) throw new Error("users_invalid");
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      if (page > Math.max(1, data.pages || 1)) {
        setPage(Math.max(1, data.pages || 1));
        return;
      }
      setUsers(data.users);
      listReady.current = true;
    } catch {
      if (generation === listGeneration.current) setListError(true);
    } finally {
      if (generation === listGeneration.current) setLoading(false);
    }
  }, [search, roleFilter, statusFilter, page, invalidateList]);

  const fetchAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const res = await fetch("/api/admin/users/analytics", { cache: "no-store" });
      if (!res.ok) throw new Error("analytics_failed");
      const data = await res.json();
      setAnalytics(data);
    } catch {
      setAnalytics(null);
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
    return () => { ++listGeneration.current; listReady.current = false; };
  }, [fetchUsers]);
  useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

  const handleBulkAction = async (action: string) => {
    if (!listReady.current || actionPending.current) return;
    const ids = users.filter(u => selected.has(u.id)).map(u => u.id);
    if (ids.length === 0) return;
    const generation = listGeneration.current;
    actionPending.current = true;
    try {
      if (!(await konfirmasi({ title: action === "deactivate" ? `Nonaktifkan premium ${ids.length} pengguna?` : `Ubah premium ${ids.length} pengguna?` }))) return;
      // Confirmation is async; never send targets from a replaced page/filter.
      if (!listReady.current || generation !== listGeneration.current) return;
      setActing(true);
      await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...adminConfirmHeaders() },
        body: JSON.stringify({ userIds: ids, action }),
      });
      // Refresh only if this request still owns the current list.
      if (generation === listGeneration.current) await fetchUsers();
      await fetchAnalytics();
    } catch {}
    finally { setActing(false); actionPending.current = false; }
  };

  const toggleSelect = (id: string) => {
    if (!listReady.current || actionPending.current || !users.some(u => u.id === id)) return;
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!listReady.current || actionPending.current) return;
    setSelected(current => users.every(u => current.has(u.id)) ? new Set() : new Set(users.map(u => u.id)));
  };

  const statusBadge = (u: any) => {
    if (u.subscriptionStatus === "FOUNDER") return { label: u.isFounder ? "Founder" : "Admin", color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40" };
    if (u.subscriptionStatus === "ACTIVE") return { label: "Premium aktif", color: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40" };
    if (u.subscriptionStatus === "TRIALING") return { label: "Uji coba", color: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40" };
    return { label: "Free", color: "text-slate-400 bg-slate-50 dark:bg-slate-800/50" };
  };

  const planLabel = (plan: string) => ({
    PRO: "Pro Guru", MURID_PREMIUM: "Premium Murid", UMUM_PREMIUM: "Premium Umum",
    FOUNDER: "Founder / Admin", FREE: "Free",
  } as Record<string, string>)[plan] ?? plan;
  const incompatible = roleFilter === "MURID" && statusFilter === "trial" ||
    roleFilter === "ADMIN" && !!statusFilter && statusFilter !== "founder";

  return (
    <div>
      {dialogKonfirmasi}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Pengguna</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
            {(analytics?.summary.totalUsers ?? total).toLocaleString("id-ID")} total pengguna
            {(search || roleFilter || statusFilter) ? ` · ${total.toLocaleString("id-ID")} hasil filter` : ""}
          </p>
        </div>
      </div>

      <UserAnalytics data={analytics} loading={analyticsLoading} />

      <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-0 w-full flex-1 sm:min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" placeholder="Cari nama atau email..." value={search} onChange={e => { invalidateList(); setSearch(e.target.value); setPage(1); }}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400" />
            </div>

            <select aria-label="Filter peran" value={roleFilter} onChange={e => { invalidateList(); setRoleFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-500/20">
              <option value="">Semua Peran</option>
              <option value="MURID">Murid</option>
              <option value="GURU">Guru</option>
              <option value="UMUM">Umum</option>
              <option value="ADMIN">Admin</option>
            </select>

            <select aria-label="Filter status" value={statusFilter} onChange={e => { invalidateList(); setStatusFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-500/20">
              <option value="">Semua Status</option>
              <option value="free">Free</option>
              <option value="premium">Premium aktif</option>
              <option value="trial">Uji coba</option>
              <option value="founder">Founder / Admin</option>
            </select>

            {selected.size > 0 && (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs text-slate-500 dark:text-slate-400">{selected.size} dipilih</span>
                <button onClick={() => handleBulkAction("togglePremium")} disabled={acting}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-violet-100 disabled:opacity-50 flex items-center gap-1">
                  {acting ? <Loader2 size={12} className="animate-spin" /> : <ToggleRight size={12} />}
                  Toggle Premium
                </button>
                <button onClick={() => handleBulkAction("deactivate")} disabled={acting}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 disabled:opacity-50 flex items-center gap-1">
                  {acting ? <Loader2 size={12} className="animate-spin" /> : <X size={12} />}
                  Nonaktifkan
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-16 text-slate-400">Memuat...</div>
        ) : listError ? (
          <div className="text-center py-16">
            <p className="text-slate-500">Daftar pengguna belum dapat dimuat.</p>
            <button onClick={fetchUsers} className="text-violet-600 text-sm mt-2">Coba lagi</button>
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-16">
            <Users size={48} className="mx-auto text-slate-200 mb-3" />
            <p className="text-slate-500 dark:text-slate-400">{incompatible ? "Status ini tidak berlaku untuk peran yang dipilih." : "Tidak ada pengguna yang sesuai filter."}</p>
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u: any) => {
                const st = statusBadge(u);
                return (
                  <div key={u.id} className={`p-4 ${selected.has(u.id) ? "bg-violet-50 dark:bg-violet-950/40" : ""}`}>
                    <div className="flex items-start gap-3 min-w-0">
                      <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggleSelect(u.id)}
                        className="mt-1 shrink-0 rounded border-slate-300 text-violet-600 dark:text-violet-400 focus:ring-violet-500" />
                      <div className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-slate-300 to-slate-400 flex items-center justify-center text-white text-[10px] font-bold">
                        {(u.fullName || "?").slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 [overflow-wrap:anywhere]">{u.fullName}</p>
                          {u.isFounder && <Crown size={12} className="shrink-0 text-amber-500 dark:text-amber-400" />}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 [overflow-wrap:anywhere]">{u.email}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${u.role === "GURU" ? "bg-emerald-100 text-emerald-700 dark:text-emerald-300" : "bg-violet-100 text-violet-700 dark:text-violet-300"}`}>{u.role}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${st.color}`}>{st.label}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            u.plan === "FOUNDER" ? "bg-amber-100 text-amber-700 dark:text-amber-300"
                            : ["PRO", "MURID_PREMIUM", "UMUM_PREMIUM"].includes(u.plan) ? "bg-yellow-100 text-yellow-700 dark:text-yellow-300"
                            : "bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400"
                          }`}>{planLabel(u.plan)}</span>
                          {u.simLimit > 0 && (
                            <span className={`text-[10px] ${u.simUsage >= u.simLimit ? "text-red-500 dark:text-red-400 font-semibold" : "text-slate-400"}`}>
                              Simulasi {u.simUsage}/{u.simLimit}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">XP {u.xp} · Level {u.level || 0} · {new Date(u.createdAt).toLocaleDateString("id-ID")}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                    <th className="pb-3 pl-4 pt-3 w-10">
                      <input type="checkbox" checked={selected.size === users.length && users.length > 0} onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-violet-600 dark:text-violet-400 focus:ring-violet-500" />
                    </th>
                    <th className="pb-3 pt-3 font-medium">Nama</th>
                    <th className="pb-3 pt-3 font-medium">Email</th>
                    <th className="pb-3 pt-3 font-medium">Role</th>
                    <th className="pb-3 pt-3 font-medium">Status</th>
                    <th className="pb-3 pt-3 font-medium">Plan</th>
                    <th className="pb-3 pt-3 font-medium">XP</th>
                    <th className="pb-3 pt-3 font-medium">Level</th>
                    <th className="pb-3 pt-3 font-medium">Bergabung</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u: any) => {
                    const st = statusBadge(u);
                    return (
                      <tr key={u.id} className={`border-b border-slate-50 hover:bg-slate-50 dark:bg-slate-800/50 transition-colors ${selected.has(u.id) ? "bg-violet-50 dark:bg-violet-950/40/50" : ""}`}>
                        <td className="py-3 pl-4">
                          <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggleSelect(u.id)}
                            className="rounded border-slate-300 text-violet-600 dark:text-violet-400 focus:ring-violet-500" />
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-slate-300 to-slate-400 flex items-center justify-center text-white text-[10px] font-bold">
                              {(u.fullName || "?").slice(0, 2).toUpperCase()}
                            </div>
                            <span className="min-w-0 font-medium text-slate-900 dark:text-slate-100 [overflow-wrap:anywhere]">{u.fullName}</span>
                            {u.isFounder && <Crown size={12} className="text-amber-500 dark:text-amber-400" />}
                          </div>
                        </td>
                        <td className="py-3 text-slate-500 dark:text-slate-400 text-xs">{u.email}</td>
                        <td className="py-3">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${u.role === "GURU" ? "bg-emerald-100 text-emerald-700 dark:text-emerald-300" : "bg-violet-100 text-violet-700 dark:text-violet-300"}`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${st.color}`}>{st.label}</span>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-col gap-0.5">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold w-fit ${
                              u.plan === "FOUNDER" ? "bg-amber-100 text-amber-700 dark:text-amber-300"
                              : ["PRO", "MURID_PREMIUM", "UMUM_PREMIUM"].includes(u.plan) ? "bg-yellow-100 text-yellow-700 dark:text-yellow-300"
                              : "bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400"
                            }`}>
                              {planLabel(u.plan)}
                            </span>
                            {u.simLimit > 0 && (
                              <span className={`text-[10px] ${u.simUsage >= u.simLimit ? "text-red-500 dark:text-red-400 font-semibold" : "text-slate-400"}`}>
                                Simulasi {u.simUsage}/{u.simLimit}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-slate-500 dark:text-slate-400 text-xs">{u.xp}</td>
                        <td className="py-3 text-slate-500 dark:text-slate-400 text-xs">{u.level || 0}</td>
                        <td className="py-3 text-slate-400 text-xs">{new Date(u.createdAt).toLocaleDateString("id-ID")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-400">Halaman {page} dari {pages}</span>
                <div className="flex gap-1">
                  <button onClick={() => { invalidateList(); setPage(p => Math.max(1, p - 1)); }} disabled={page === 1}
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:bg-slate-800/50 disabled:opacity-50">Sebelumnya</button>
                  <button onClick={() => { invalidateList(); setPage(p => Math.min(pages, p + 1)); }} disabled={page === pages}
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:bg-slate-800/50 disabled:opacity-50">Selanjutnya</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
