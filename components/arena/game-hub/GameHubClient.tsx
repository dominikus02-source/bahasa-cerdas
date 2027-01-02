"use client";

import { isAudienceCatalogItem, isAudienceGameLink } from "@/lib/arena/regular-catalog-filter";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  ChevronRight, Gamepad2, Medal, Play, Sparkles, Target, Trophy, Zap, Clock, Users,
} from "lucide-react";
import {
  GAME_REGISTRY, GAME_CATEGORIES, featuredGame,
  arenaGame, matchesGame, type ArenaMode, type GameCategory,
} from "@/lib/arena/game-registry";
import UserAvatar from "@/components/arena/UserAvatar";
import { RankChip } from "@/components/gamification/RankChip";
import BannerSlideshow, { type BannerSlide } from "@/components/public/BannerSlideshow";
import GameCard, { type GameView } from "@/components/arena/game-hub/GameCard";
import { trackProductEvent } from "@/lib/analytics/product-track";
import { isUmumGameId } from "@/lib/auth/roles";
import { ROBLOX_COMMUNITY_URL } from "@/lib/arena/roblox-community";

/**
 * Game Hub Arena 2.0 — game launcher BahasaCerdas.
 * Prioritas: DISCOVER → PILIH → MAIN. Tanpa leaderboard/statistik/riwayat
 * di halaman ini — semuanya tetap ada di route masing-masing.
 *
 * Light/dark memakai Tailwind `dark:` variant (theme global .dark dari
 * next-themes) — tidak ada warna hardcode yang merusak salah satu mode.
 */

export interface GameHubUser {
  id: string;
  fullName: string;
  nickname: string | null;
  avatar: string | null;
  xp: number;
}

export interface GameHubClientProps {
  user: GameHubUser;
  level: number;
  rank: string;
  multiplayerEnabled: boolean;
  /**
   * Mode UMUM (pengguna umum): katalog dibatasi ke gim solo di allowlist
   * (lib/auth/roles.ts → UMUM_GAME_IDS) dan tautan ke halaman khusus murid
   * (Profil pemain, Leaderboard, Badge, Misi, promo Kuis Tempur) disembunyikan.
   * Default false — tampilan Murid/Guru tidak berubah.
   */
  umumMode?: boolean;
  allowedGameIds?: readonly string[];
}

export type { GameView };

function loadRecent(key: string): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(data)) return [...new Set(data.filter((item): item is string => typeof item === "string"))].slice(0, 3);
  } catch { /* Penyimpanan dibatasi oleh peramban. */ }
  return [];
}

export default function GameHubClient({ user, level, rank, multiplayerEnabled, umumMode = false, allowedGameIds }: GameHubClientProps) {
  const [category, setCategory] = useState<"Semua" | GameCategory>("Semua");
  const [mode, setMode] = useState<ArenaMode>("Semua");
  const [query, setQuery] = useState("");
  const [heroArtBroken, setHeroArtBroken] = useState(false);
  const recentKey = "arena-gamehub-recent:" + user.id;
  const [history, setHistory] = useState<{key: string; ids: string[]}>({key: "", ids: []});

  useEffect(() => {
    setHistory({ key: recentKey, ids: loadRecent(recentKey) });
  }, [recentKey]);

  const recordPlay = useCallback((id: string) => {
    const ids = [id, ...loadRecent(recentKey).filter(x => x !== id)].slice(0, 3);
    try { localStorage.setItem(recentKey, JSON.stringify(ids)); } catch { /* Tetap bisa bermain. */ }
    setHistory({ key: recentKey, ids });
    // P2.8 — funnel launch Pendekar Suryakerta (hanya RPG; perilaku lain utuh).
    if (id === "rpg") trackProductEvent("rpg_launch_clicked", { game: "rpg" });
  }, [recentKey]);

  // Terapkan status offline: gim multiplayer tanpa mode solo → "Segera Hadir"
  // dan ditenggelamkan di bawah (urutan stabil dipertahankan).
  // Gim yang belum terbit tidak muncul di pencarian, sorotan, atau riwayat —
  // satu titik filter untuk semua discovery hub.
  const games = useMemo(() => GAME_REGISTRY
    .filter(g => !g.unpublished && (!umumMode || isUmumGameId(g.id)) && isAudienceCatalogItem(g.id, allowedGameIds))
    .map(g => arenaGame(g, multiplayerEnabled))
    .sort((a, b) => Number(a.status === "SOON") - Number(b.status === "SOON")),
    [multiplayerEnabled, umumMode, allowedGameIds]);
  const filtered = games.filter(game => matchesGame(game, mode, category, query));
  const live = games.filter(g => g.status === "LIVE");
  const recentGames = (history.key === recentKey ? history.ids : [])
    .flatMap(id => live.filter(g => g.id === id));
  const hero = live.find(g => g.id === "misi-kata") ?? live.find(g => g.id === featuredGame().id) ?? live[0];
  const searching = Boolean(query.trim()) || category !== "Semua" || mode !== "Semua";

  return (
    <div className="relative z-10 pb-10">
      {/* ── HEADER ── */}
      <header className="relative flex items-center gap-3 justify-between pt-2 pb-4">
        <div>
          <h1 className="font-game-display text-[30px] font-extrabold leading-none text-slate-900 dark:text-white">
            Arena
          </h1>
          <p className="text-[13px] font-medium text-slate-500 dark:text-bc-text-2 mt-1">
            {umumMode ? "Pilih permainan untuk berlatih." : "Mau main sendiri atau bersama?"}
          </p>
        </div>
        <MaybeLink
          href={umumMode ? null : "/arena/player"}
          className="group flex items-center gap-2.5 rounded-full border border-slate-200 dark:border-[rgba(124,58,237,0.25)] bg-white/70 dark:bg-[#16122A]/70 backdrop-blur px-3 py-1.5 shadow-sm transition-all hover:shadow-md active:scale-95"
          aria-label="Buka profil pemain"
        >
          <div className="hidden sm:flex sm:flex-col items-end leading-none gap-0.5">
            <span className="flex items-center gap-1 text-xs font-extrabold text-slate-800 dark:text-[#F1F0FF]">
              <Zap size={11} className="text-bc-warning" />
              LV {level} · {user.xp.toLocaleString("id-ID")} XP
            </span>
            <RankChip rank={rank} size={13} showTitle={false} compact className="text-[11px]" />
          </div>
          <UserAvatar name={user.fullName} avatar={user.avatar} size={38} />
        </MaybeLink>
      </header>

      {/* ── HERO — GAME UNGGULAN ── */}
      {hero && <section
        className="relative overflow-hidden rounded-[28px] border border-bc-line text-bc-on-brand shadow-xl"
        style={{ background: "var(--bc-grad-murid)" }}
      >
        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-4 p-4 sm:p-6 items-center">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-amber-950 shadow-sm">
              <Sparkles size={11} /> Pilihan Arena
            </span>
            <h2 className="mt-2 font-game-display text-2xl sm:text-4xl font-extrabold leading-tight">
              {hero.title}
            </h2>
            <p className="mt-2 text-sm text-bc-on-brand max-w-sm leading-relaxed">{hero.description}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                <Clock size={11} /> {hero.time}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                <Users size={11} /> {hero.players}
              </span>
            </div>
            <Link
              href={hero.href}
              onClick={() => recordPlay(hero.id)}
              className="ui-btn ui-btn--secondary mt-3"
            >
              <Play size={16} fill="currentColor" /> MAIN SEKARANG
            </Link>
          </div>
          <div className={hero.id === "misi-kata" && !heroArtBroken ? "relative order-first md:order-last" : "relative hidden md:block min-h-[160px]"}>
            {!heroArtBroken && hero.artwork ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={hero.artwork}
                alt={`${hero.title} — banner gim`}
                className="w-full h-full max-h-[150px] sm:max-h-[260px] object-cover rounded-[20px] border border-white/20 shadow-2xl transition-transform duration-300 group-hover:scale-[1.02]"
                onError={() => setHeroArtBroken(true)}
              />
            ) : (
              <div className="flex items-center justify-center h-full min-h-[160px] rounded-[20px] border border-white/20 bg-white/10 backdrop-blur">
                <div className={`w-24 h-24 rounded-3xl bg-gradient-to-br ${hero.gradient} flex items-center justify-center shadow-2xl`}>
                  <hero.icon size={44} className="text-white" />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>}

      {recentGames.length > 0 && (
        <nav aria-label="Terakhir dibuka" className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-semibold text-bc-text-2">Terakhir dibuka</span>
          {recentGames.map(g => (
            <Link key={g.id} href={g.href} onClick={() => recordPlay(g.id)}
              className="ui-btn ui-btn--secondary ui-btn--sm">
              <g.icon size={15} aria-hidden />{g.title}
            </Link>
          ))}
        </nav>
      )}

      <section className="mt-6" aria-label="Pilih permainan">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-bc-text">Pilih permainan</h2>
          <span role="status" className="text-sm text-bc-text-2">
            {filtered.filter(g => g.status === "LIVE").length} gim siap main
          </span>
        </div>
        <div className="mb-3 grid min-w-0 gap-2 sm:grid-cols-[1fr_auto]">
          <input type="search" value={query} onChange={e => setQuery(e.target.value)}
            aria-label="Cari gim" placeholder="Cari gim, misalnya Tebak Kata"
            className="min-h-11 w-full min-w-0 rounded-xl border border-bc-line-strong bg-bc-surface px-3 text-base text-bc-text focus-visible:ring-2 focus-visible:ring-bc-focus" />
          <select aria-label="Kategori gim" value={category}
            onChange={e => setCategory(e.target.value as GameCategory | "Semua")}
            className="min-h-11 rounded-xl border border-bc-line-strong bg-bc-surface px-3 text-base text-bc-text focus-visible:ring-2 focus-visible:ring-bc-focus">
            <option value="Semua">Semua kategori</option>
            {GAME_CATEGORIES.filter(c => games.some(g => g.categories.includes(c))).map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Cara bermain">
          {!umumMode && (["Semua", "Sendiri", "Bersama"] as const).map(value => (
            <Button key={value} type="button" size="sm" variant={mode === value ? "accent" : "secondary"}
              aria-pressed={mode === value} onClick={() => setMode(value)}>{value}</Button>
          ))}
          {searching && <Button type="button" size="sm" variant="quiet" onClick={() => {
            setMode("Semua"); setQuery(""); setCategory("Semua");
          }}>Atur ulang</Button>}
        </div>
        {!filtered.length && <p className="py-6 text-sm text-bc-text-2">Gim tidak ditemukan. Coba kata lain atau atur ulang pilihanmu.</p>}
        {/* Game grid — semua gim memakai satu komponen GameCard (artwork-based) */}
        <div className="grid grid-cols-1 min-[350px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((g, i) => (
            <GameCard
              key={g.id}
              game={g}
              index={i}
              onPlay={recordPlay}
            />
          ))}
        </div>
      </section>

      {!umumMode && (<>
      {/* ── PROMO — banner peringkat dan karusel gim ── */}
      <section className="mt-7" aria-label="Promo rank dan gim">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* RANK BC — apa yang harus dicapai murid (naikkan peringkatmu → Profil) */}
          <Link
            href="/arena/player"
            aria-label="Profil pemain — naikkan peringkatmu!"
            className="group relative block overflow-hidden rounded-[20px] shadow-md shadow-red-500/15 transition-all hover:shadow-lg active:scale-[0.98]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/banners/rank-bc-banner.webp"
              alt="Rank BC — naikkan peringkatmu!"
              className="block w-full h-auto transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </Link>
          <BannerSlideshow
            slides={([
              {
                src: "/images/bermain-kata/bermain-kata.webp",
                alt: "Bermain Kata bersama Zelby",
                href: "/arena/game/bermain-kata",
                fallbackTitle: "Bermain Kata",
                fallbackDesc: "Susun kata, cari pasangan, dan pahami makna bersama Zelby.",
                ctaLabel: "Mainkan Bermain Kata",
              },
              {
                src: "/Rank%20BC/banner%20arena%20gim.png",
                alt: "Kuis Tempur",
                href: "/arena/game/kuis-tempur",
                fallbackTitle: "Kuis Tempur",
                fallbackDesc: "Jawab benar untuk menyerang. Bisa dimainkan sendiri melawan bot.",
                ctaLabel: "Mainkan Kuis Tempur",
              },
              {
                src: "/images/arena/bahasacerdas-roblox.webp",
                alt: "BahasaCerdas di Roblox",
                href: ROBLOX_COMMUNITY_URL,
                fallbackTitle: "Komunitas Roblox",
                fallbackDesc: "Temukan gim BahasaCerdas dan kabar terbaru di Roblox.",
                ctaLabel: "Buka Komunitas Roblox",
                external: true,
              },
            ] satisfies BannerSlide[]).filter(slide => isAudienceGameLink(slide.href, allowedGameIds))}
          />
        </div>
      </section>

      {/* ── QUICK ACCESS ── */}
      <section className="mt-7" aria-label="Navigasi cepat">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Papan juara", desc: "Lihat peringkat", href: "/arena/player/leaderboard", icon: Trophy, color: "text-bc-warning bg-bc-surface-2" },
            { label: "Profil", desc: "XP & peringkatmu", href: "/arena/player", icon: Gamepad2, color: "text-violet-600 bg-violet-50 dark:bg-violet-500/10 dark:text-violet-300" },
            { label: "Badge", desc: "Koleksi pencapaianmu", href: "/arena/player/badges", icon: Medal, color: "text-sky-600 bg-sky-50 dark:bg-sky-500/10 dark:text-sky-300" },
            { label: "Misi", desc: "Tantangan harian", href: "/arena/misi", icon: Target, color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300" },
          ].map((q) => (
            <Link
              key={q.label}
              href={q.href}
              className="group flex items-center gap-3 rounded-[20px] border border-slate-200 dark:border-[rgba(124,58,237,0.2)] bg-white dark:bg-[#16122A] p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${q.color}`}>
                <q.icon size={18} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">{q.label}</span>
                <span className="block text-[11px] text-slate-500 dark:text-bc-text-2">{q.desc}</span>
              </span>
              <ChevronRight size={15} className="ml-auto shrink-0 text-slate-300 dark:text-[#56547a] transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>
      </>)}
    </div>
  );
}

/** Link bila ada href; selain itu wadah statis (mode UMUM tanpa profil pemain). */
function MaybeLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string | null;
  className?: string;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  if (href) {
    return (
      <Link href={href} className={className} {...rest}>
        {children}
      </Link>
    );
  }
  return <div className={className}>{children}</div>;
}
