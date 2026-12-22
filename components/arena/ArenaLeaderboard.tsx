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
  return (
    <section aria-labelledby="arena-leaderboard-heading" className="rounded-2xl border border-bc-line bg-bc-surface p-4 text-bc-text sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="arena-leaderboard-heading" className="flex items-center gap-2 text-lg font-bold">
          <Trophy size={20} className="text-bc-warning" aria-hidden /> Papan juara
        </h2>
        <div role="group" aria-label="Periode peringkat" className="flex flex-wrap gap-1">
          {periods.map(item => (
            <Button key={item.key} type="button" size="sm" variant={period === item.key ? "accent" : "quiet"}
              aria-pressed={period === item.key} onClick={() => {
                if (period !== item.key) { setLoading(true); setPeriod(item.key); }
              }}>{item.label}</Button>
          ))}
        </div>
      </div>
      {period === "WEEKLY" && <>
        <Button type="button" size="sm" variant="quiet" onClick={() => setShowWeeklyRule(open => !open)}
          aria-expanded={showWeeklyRule} aria-controls="weekly-xp-rule">
          <Info size={14} aria-hidden /> Dimulai setiap Senin
        </Button>
        <p id="weekly-xp-rule" hidden={!showWeeklyRule} className="my-2 text-sm text-bc-text-2">
          XP mingguan dihitung ulang setiap Senin. XP total, tingkat, dan pangkatmu tetap tersimpan.
        </p>
      </>}
      {loading ? (
        <div role="status" className="flex min-h-44 items-center justify-center gap-2">
          <Loader2 className="motion-safe:animate-spin" aria-hidden /> Memuat peringkat…
        </div>
      ) : failed ? (
        <div className="py-6 text-center">
          <p role="alert" className="mb-3 text-sm">Papan juara belum bisa dimuat.</p>
          <Button type="button" variant="secondary" onClick={() => setRetry(n => n + 1)}>Coba lagi</Button>
        </div>
      ) : entries.length === 0 ? (
        <p className="py-8 text-center text-sm text-bc-text-2">Papan ini belum memiliki skor.</p>
      ) : <>
        <div className="mt-5 grid grid-cols-3 items-end gap-2">
          {orderedPodium.map(entry => (
            <div key={entry.userId} className="flex min-w-0 flex-col items-center gap-1 text-center">
              {entry.rank === 1 && <Crown className="text-bc-warning" size={22} aria-hidden />}
              <UserAvatar name={entry.name} avatar={entry.avatar} size={entry.rank === 1 ? 48 : 38} />
              <p className="w-full text-xs font-bold [overflow-wrap:anywhere]">{entry.name}</p>
              <p className="text-xs text-bc-text-2 [overflow-wrap:anywhere]">{entry.score.toLocaleString("id-ID")} XP</p>
              <div className={`flex w-full items-center justify-center rounded-t-xl font-bold ${entry.rank === 1
                ? "h-16 bg-bc-aud-grad text-bc-on-aud" : entry.rank === 2 ? "h-12 bg-bc-surface-2" : "h-9 bg-bc-surface-2"}`}>
                #{entry.rank}
              </div>
            </div>
          ))}
        </div>
        <ul className="divide-y divide-bc-line border-t border-bc-line">
          {entries.filter(entry => entry.rank > 3).map(entry => (
            <li key={entry.userId} className="flex items-center gap-2 py-3 text-sm">
              <span className="w-7 text-bc-text-2">#{entry.rank}</span>
              <UserAvatar name={entry.name} avatar={entry.avatar} size={28} />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.name}</span>
              <span className="text-xs font-bold">{entry.score.toLocaleString("id-ID")} XP</span>
            </li>
          ))}
        </ul>
        {myPosition && <p className="rounded-xl bg-bc-surface-2 p-3 text-sm font-semibold">
          Peringkatmu #{myPosition.rank} · {myPosition.score.toLocaleString("id-ID")} XP
        </p>}
      </>}
      <Link href="/arena/player/leaderboard" className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-bc-accent-strong hover:underline">
        Buka papan juara lengkap <ChevronRight size={15} aria-hidden />
      </Link>
    </section>
  );
}
