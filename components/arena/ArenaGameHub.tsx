import type { CSSProperties } from "react";
import Link from "next/link";
import { Flame, Gamepad2, Sparkles } from "lucide-react";
import { ArenaRobloxBanner } from "@/components/arena/ArenaRobloxBanner";
import type { GameDefinition } from "@/lib/arena/game-registry";

type Props = { games: GameDefinition[] };

export default function ArenaGameHub({ games }: Props) {
  return (
    <section aria-labelledby="arena-games-heading">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-bc-eyebrow uppercase text-bc-accent-strong">Main</p>
          <h2 id="arena-games-heading" tabIndex={-1} className="scroll-mt-24 mt-1 text-lg font-black tracking-tight text-bc-text">
            Pilih permainanmu
          </h2>
        </div>
        <Link href="/arena/game" className="hidden text-sm font-bold text-bc-accent-strong hover:underline sm:inline">
          Lihat semua permainan →
        </Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
        <ArenaRobloxBanner />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
          {games.map((game) => {
            const BadgeIcon = game.badge?.type === "hot" ? Flame : Sparkles;
            const badgeTone = game.badge?.type === "hot" ? "bg-bc-danger-soft" : "bg-bc-success-soft";
            return (
              <Link
                key={game.id}
                href={game.href}
                className="arena-game-tile group relative min-h-[138px] overflow-hidden rounded-bc-ctl p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-bc-focus sm:p-5"
                style={{ "--tile-glow": game.accentColor + "12" } as CSSProperties}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ background: `linear-gradient(90deg, ${game.accentColor}, transparent)` }}
                />
                {game.badge && (
                  <span className={`arena-game-badge relative z-10 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-bc-text ${badgeTone}`}>
                    <BadgeIcon size={11} aria-hidden="true" />
                    {game.badge.text}
                  </span>
                )}
                <div
                  className="relative z-10 flex h-12 w-12 items-center justify-center rounded-bc-icon text-bc-on-brand shadow-bc-1 motion-safe:transition-transform motion-safe:group-hover:scale-110 motion-safe:group-focus-visible:scale-110"
                  style={{ background: `linear-gradient(135deg, ${game.accentColor}, ${game.accentColor}dd)` }}
                >
                  <game.icon size={22} aria-hidden="true" />
                </div>
                <p className="mt-3 text-[13px] font-black leading-tight text-bc-text">{game.title}</p>
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold text-bc-text-2">
                  <span>{game.xp}</span><span aria-hidden="true">·</span><span>{game.time}</span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-bc-text-2">{game.description}</p>
              </Link>
            );
          })}
        </div>
      </div>
      <Link href="/arena/game" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-bc-accent-strong hover:underline sm:hidden">
        <Gamepad2 size={16} aria-hidden="true" /> Lihat semua gim
      </Link>
    </section>
  );
}
