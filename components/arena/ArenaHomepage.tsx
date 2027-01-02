import { isAudienceCatalogItem } from "@/lib/arena/regular-catalog-filter";
import type { PlayerRank } from "@prisma/client";
import Link from "next/link";
import { ArrowRight, Blocks, Coins, ExternalLink, Gamepad2, User } from "lucide-react";
import { MULTIPLAYER_ENABLED } from "@/lib/features";
import { GAME_REGISTRY, featuredGame, arenaGame } from "@/lib/arena/game-registry";
import { levelFromXp } from "@/lib/gamification/levels";
import { rankFromLevel } from "@/lib/gamification/ranks";
import { ROBLOX_COMMUNITY_URL } from "@/lib/arena/roblox-community";
import ArenaPlayerHero from "@/components/arena/ArenaPlayerHero";
import ArenaGameHub from "@/components/arena/ArenaGameHub";
import ArenaLeaderboard from "@/components/arena/ArenaLeaderboard";
import ArenaRankProgress from "@/components/arena/ArenaRankProgress";
import ArenaDailyTargets from "@/components/arena/ArenaDailyTargets";
import ArenaComingSoon from "@/components/arena/ArenaComingSoon";

const arenaShortcuts = [
  {
    href: "/main-bersama/join",
    title: "Main Bersama",
    description: "Masukkan PIN dari guru atau teman untuk bermain bersama.",
    action: "Gabung permainan",
    icon: Gamepad2,
    color: "from-violet-600 to-fuchsia-700 text-white border-violet-400/40 shadow-violet-500/20 focus-visible:ring-violet-500",
    iconColor: "bg-white/20 text-white",
    actionColor: "bg-white/15 text-white",
  },
  {
    href: ROBLOX_COMMUNITY_URL,
    title: "Komunitas Roblox",
    description: "Temukan gim BahasaCerdas dan kabar terbaru di Roblox.",
    action: "Buka komunitas",
    icon: Blocks,
    color: "bg-bc-brand text-bc-on-brand border-bc-line shadow-bc-depth focus-visible:ring-bc-focus",
    iconColor: "bg-bc-surface-2 text-bc-text",
    actionColor: "bg-bc-surface-2 text-bc-text",
    external: true,
  },
  {
    href: "/arena/toko-koin",
    title: "Toko Koin",
    description: "Tukar koinmu dengan item favorit.",
    action: "Jelajahi toko",
    icon: Coins,
    color: "from-amber-300 to-orange-400 text-amber-950 border-amber-200/60 dark:border-amber-200/60 shadow-amber-500/20 focus-visible:ring-amber-500",
    iconColor: "bg-white/40 text-amber-950",
    actionColor: "bg-white/30 text-amber-950",
  },
  {
    href: "/arena/player",
    title: "Profil",
    description: "Lihat pencapaian, level, dan peringkatmu.",
    action: "Lihat profil",
    icon: User,
    color: "from-sky-600 to-indigo-700 text-white border-sky-400/40 shadow-sky-500/20 focus-visible:ring-sky-500",
    iconColor: "bg-white/20 text-white",
    actionColor: "bg-white/15 text-white",
  },
];

type Quest = {
  id: string;
  questType: string;
  target: number;
  progress: number;
  completed: boolean;
  rewardCoins: number;
};

export interface ArenaHomepageProps {
  fullName: string;
  badgeKind?: import("@/lib/account/identity").IdentityBadge | null;
  nickname: string | null;
  avatar: string | null;
  xp: number;
  streak: number;
  coins: number;
  equippedFrame: string | null;
  equippedNameColor: string | null;
  quests: Quest[];
  allowedGameIds?: readonly string[];
}

/**
 * Player HQ — server component that composes real data into
 * play → compete → progress → discover experience.
 *
 * Game registry filtering is done at module scope (static data).
 * Level/rank are pure computations from XP. No client state needed.
 */
export default function ArenaHomepage(props: ArenaHomepageProps) {
  const level = levelFromXp(props.xp);
  const rank = rankFromLevel(level) as PlayerRank;
  const featured = featuredGame();
  const catalog = GAME_REGISTRY.filter(game => !game.unpublished && isAudienceCatalogItem(game.id, props.allowedGameIds))
    .map(game => arenaGame(game, MULTIPLAYER_ENABLED));
  const available = catalog.filter(game => game.status === "LIVE");
  const spotlight = available.find(game => game.id === featured.id) ?? available[0];
  const liveGames = spotlight
    ? [spotlight, ...available.filter(game => game !== spotlight)].slice(0, 6)
    : [];
  const comingSoonGames = catalog.filter(game => game.status === "SOON");

  return (
    <div className="arena-page arena-hq mx-auto w-full max-w-[1280px] space-y-10 px-4 py-5 md:px-6 md:py-7">
      <ArenaPlayerHero
        {...props}
        level={level}
        rank={rank}
        gameHref={spotlight?.href ?? "/arena/game"}
        gameName={spotlight?.title ?? "Pilih gim"}
      />
      <nav aria-label="Pintasan Arena" className="flex flex-wrap gap-2">
        <a href="#arena-games-heading" className="ui-btn ui-btn--secondary min-h-11">Pilih gim</a>
        <a href="#arena-rankings" className="ui-btn ui-btn--secondary min-h-11">Papan juara</a>
        <Link href="/arena/misi" className="ui-btn ui-btn--secondary min-h-11">Misi hari ini</Link>
      </nav>
      <section aria-label="Akses Arena" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {arenaShortcuts.map(({ href, title, description, action, icon: Icon, color, iconColor, actionColor, external }) => {
          const ShortcutLink = external ? "a" : Link;
          const ActionIcon = external ? ExternalLink : ArrowRight;
          return (
            <ShortcutLink
              key={href}
              href={href}
              target={external ? "_blank" : undefined}
              rel={external ? "noopener noreferrer" : undefined}
              className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 motion-safe:transition-[transform,box-shadow] motion-safe:hover:-translate-y-1 motion-safe:active:scale-[0.98] ${external ? "" : "bg-gradient-to-br"} ${color}`}
            >
              <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
              <span className="relative flex items-center gap-4 sm:flex-col sm:items-start sm:gap-3">
                <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-1 ring-white/20 ${iconColor}`}>
                  <Icon size={28} strokeWidth={2.25} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xl font-black tracking-tight">{title}</span>
                  <span className="mt-1 block text-sm font-medium leading-relaxed">{description}</span>
                </span>
              </span>
              <span className={`relative mt-3 flex min-h-11 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-extrabold ${actionColor}`}>
                {action}
                {external && <span className="sr-only"> (terbuka di tab baru)</span>}
                <ActionIcon size={18} aria-hidden="true" className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
              </span>
            </ShortcutLink>
          );
        })}
      </section>
      <ArenaGameHub games={liveGames} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.75fr)]">
        <div id="arena-rankings" tabIndex={-1} className="min-w-0 scroll-mt-24"><ArenaLeaderboard /></div>
        <div className="space-y-5">
          <ArenaRankProgress level={level} rank={rank} />
          <ArenaDailyTargets quests={props.quests} streak={props.streak} />
        </div>
      </div>
      {comingSoonGames.length > 0 && <ArenaComingSoon games={comingSoonGames} />}
    </div>
  );
}
