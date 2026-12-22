"use client";

import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Crown, Info, Loader2, Trophy } from "lucide-react";
import UserAvatar from "@/components/arena/UserAvatar";
import type { LeaderboardPeriod } from "@/lib/gamification/leaderboard";
import type { LeaderboardEntryView } from "@/lib/gamification/client-types";

const periods: { key: LeaderboardPeriod; label: string }[] = [{ key: "WEEKLY", label: "Mingguan" }, { key: "SEASON", label: "Musim" }, { key: "ALL_TIME", label: "Semua" }];

export default function ArenaLeaderboard() {
  const [period, setPeriod] = useState<LeaderboardPeriod>("WEEKLY");
  const [entries, setEntries] = useState<LeaderboardEntryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWeeklyRule, setShowWeeklyRule] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let active = true;
    setLoading(true);
    setFailed(false);
    setEntries([]);
    async function load() {
      try {
        const response = await fetch(`/api/player/leaderboard?scope=GLOBAL&period=${period}&limit=10`,
          { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const data: { entries?: LeaderboardEntryView[] } = await response.json();
        if (!Array.isArray(data.entries)) throw new Error();
        if (active) setEntries(data.entries);
      } catch {
        if (active) setFailed(true);
      } finally {
        clearTimeout(timer);
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [period, retry]);
  const podium = entries.filter((entry) => entry.rank <= 3);
  const myPosition = entries.find((entry) => entry.isMe) ?? null;
  const orderedPodium = [2, 1, 3].map((rank) => podium.find((entry) => entry.rank === rank)).filter((entry): entry is LeaderboardEntryView => Boolean(entry));
  return <section aria-labelledby="arena-leaderboard-heading" className="arena-leaderboard-surface overflow-hidden rounded-[30px] p-5 shadow-lg sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Bersaing</p><h2 id="arena-leaderboard-heading" className="mt-1 flex items-center gap-2 text-lg font-black text-slate-950 dark:text-white"><Trophy size={20} className="text-amber-500" /> Papan juara</h2><div className="relative mt-1"><button type="button" onClick={() => setShowWeeklyRule((open) => !open)} aria-expanded={showWeeklyRule} aria-controls="weekly-xp-rule" className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold text-slate-500 transition-colors hover:bg-slate-950/5 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200"><span>Reset setiap Senin</span><Info size={12} /></button>{showWeeklyRule && <div id="weekly-xp-rule" role="status" className="absolute left-0 top-full z-20 mt-2 w-[280px] rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-600 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><p className="font-black text-slate-800 dark:text-white">XP mingguan</p><p className="mt-1">Papan juara dimulai lagi setiap Senin. XP total, Level, dan Pangkatmu tetap tersimpan.</p></div>}</div></div><div className="flex flex-wrap rounded-xl bg-slate-950/5 p-1 dark:bg-white/10">{periods.map((item) => <button key={item.key} type="button" aria-pressed={period === item.key} onClick={() => { if (period !== item.key) { setLoading(true); setPeriod(item.key); } }} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors sm:px-3 ${period === item.key ? "bg-violet-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}>{item.label}</button>)}</div></div>
    {loading ? <div className="flex min-h-[220px] items-center justify-center"><Loader2 className="animate-spin text-violet-500" /></div> : failed ? (
      <div className="py-6 text-center">
        <p role="alert" className="mb-3 text-sm text-bc-text">Papan juara belum bisa dimuat.</p>
        <Button type="button" variant="secondary" onClick={() => setRetry(n => n + 1)}>Coba lagi</Button>
      </div>
    ) : entries.length === 0 ? <div className="flex min-h-[220px] flex-col items-center justify-center text-center"><Trophy size={30} className="text-amber-400" /><p className="mt-3 font-bold text-slate-700 dark:text-slate-200">Papan ini belum memiliki skor.</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Main gim untuk menjadi pemain pertama.</p></div> : <><div className="mt-5 grid grid-cols-3 items-end gap-2 sm:gap-4">{orderedPodium.map((entry) => { const first = entry.rank === 1; return <div key={entry.userId} className="flex flex-col items-center text-center"><div className="relative"><UserAvatar name={entry.name} avatar={entry.avatar} size={first ? 58 : 44} gradient="from-violet-500 to-purple-600" textClassName={first ? "text-lg" : "text-sm"} className={first ? "ring-4 ring-amber-300 shadow-lg" : "ring-2 ring-white dark:ring-slate-800"} />{first && <Crown className="absolute -top-5 left-1/2 -translate-x-1/2 text-amber-500" size={22} fill="currentColor" />}</div><p className="mt-2 w-full truncate text-xs font-black text-slate-800 dark:text-white">{entry.name.split(" ")[0]}</p><p className="mt-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">{entry.score.toLocaleString("id-ID")} XP</p><div className={`mt-2 flex w-full items-center justify-center rounded-t-xl py-2 text-sm font-black ${entry.rank === 1 ? "h-20 bg-amber-400 text-amber-950 shadow-[0_0_20px_rgba(251,191,36,.3)]" : entry.rank === 2 ? "h-12 bg-slate-300 text-slate-700 dark:bg-slate-600 dark:text-white" : "h-8 bg-orange-200 text-orange-800 dark:bg-orange-700 dark:text-orange-100"}`}>#{entry.rank}</div></div>; })}</div><div className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-3 dark:border-white/10">{entries.filter((entry) => entry.rank > 3 && !entry.isMe).slice(0, 4).map((entry) => <div key={entry.userId} className="flex items-center gap-3 rounded-xl px-2 py-2"><span className="w-6 text-center text-xs font-black text-slate-400">#{entry.rank}</span><UserAvatar name={entry.name} avatar={entry.avatar} size={28} gradient="from-slate-400 to-slate-500" textClassName="text-[10px]" /><span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-700 dark:text-slate-200">{entry.name}</span><span className="text-xs font-bold text-slate-500 dark:text-slate-400">{entry.score.toLocaleString("id-ID")}</span></div>)}</div><div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50 p-3 dark:border-violet-400/20 dark:bg-violet-500/10">{myPosition ? <div className="flex items-center gap-3"><span className="text-sm font-black text-violet-700 dark:text-violet-200">#{myPosition.rank}</span><UserAvatar name={myPosition.name} avatar={myPosition.avatar} size={32} gradient="from-violet-500 to-purple-600" textClassName="text-[11px]" /><span className="min-w-0 flex-1 truncate text-sm font-black text-violet-800 dark:text-violet-100">{myPosition.name} <span className="font-bold">(Kamu)</span></span><span className="text-xs font-black text-violet-700 dark:text-violet-200">{myPosition.score.toLocaleString("id-ID")} XP</span></div> : <p className="text-center text-xs font-semibold text-violet-700 dark:text-violet-200">Papan ini menampilkan 10 peringkat teratas.</p>}</div></>}
    <Link href="/arena/player/leaderboard" className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-violet-700 hover:text-violet-900 dark:text-violet-300">Buka papan juara lengkap <ChevronRight size={15} /></Link></section>;
}
