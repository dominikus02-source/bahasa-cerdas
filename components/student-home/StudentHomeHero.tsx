"use client";

import "@/components/shell/dashboard-intro.css";

import { buttonClass } from "@/components/ui/button";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Coins, Flame, Loader2, ShoppingBag, Zap } from "lucide-react";
import { RankChip } from "@/components/gamification/RankChip";
import UserAvatar from "@/components/arena/UserAvatar";
import { VerifiedBadge } from "@/components/arena/UserName";
import { nameColorStyle, getBadgeStyle } from "@/lib/cosmetics";
import { useHomeData } from "./home-data";
import type { MyDayResponse } from "./home-data";

/**
 * HERO PRIBADI (PERSONAL LEARNING HOME) — pengganti header profil lama.
 *
 * Satu hero card yang menggabungkan:
 *   identitas murid (avatar, nama, sekolah, greeting) +
 *   konteks belajar (headline state-driven) +
 *   aksi utama (Mulai Tes / Lanjutkan Belajar / Lanjutkan) +
 *   statistik ringkas (streak · koin · XP)
 *
 * Artwork: ilustrasi yang sama dengan halaman utama.
 * Identity TIDAK pernah dibakar ke PNG — tetap HTML/React dinamis per murid.
 *
 * STATE CTA (dari My Day server, sama dengan ContinueLearningCard):
 *   DIAGNOSTIC (belum selesai)          → "Mulai Tes"        → mulai sesi Tes Awal
 *   DIAGNOSTIC BASELINE_IN_PROGRESS     → "Lanjutkan Tes"    → lanjut sesi
 *   DIAGNOSTIC comingSoon                → "Mulai Belajar"    → Jalur Cerdas
 *   ADAPTIVE (diagnostic selesai)       → "Lanjutkan Belajar"→ mulai latihan personal
 *   GENERAL_LEARNING / fallback         → "Lanjutkan"        → Jalur Cerdas
 */

const HERO_ART = "/brand/dunia-aksi/hero-tarikan-kata-480.webp";

interface HeroActionLink {
  kind: "link";
  href: string;
}
interface HeroActionStart {
  kind: "start-diagnostic" | "start-adaptive";
}
type HeroAction = HeroActionLink | HeroActionStart;

interface HeroContent {
  eyebrow: string;
  headline: string;
  supporting: string;
  ctaLabel: string;
  action: HeroAction;
}

function resolveHeroContent(myDay: MyDayResponse | null): HeroContent {
  // FALLBACK / STATE C — tidak ada data personal → ajakan umum yang jujur.
  if (!myDay) {
    return {
      eyebrow: "PERJALANAN BELAJARMU",
      headline: "Siap belajar hari ini?",
      supporting: "Mulai dengan tes singkat untuk mengenali kemampuanmu.",
      ctaLabel: "Mulai Tes Awal",
      action: { kind: "link", href: "/murid/tes-awal" },
    };
  }

  const isDiagnostic = myDay.mode === "PREVIEW" && myDay.actionType === "DIAGNOSTIC";
  const isAdaptive = myDay.mode === "PREVIEW" && myDay.actionType === "ADAPTIVE_PRACTICE";
  const state = myDay.assessmentState;

  // STATE A — Tes Awal belum dimulai (atau soal AI belum siap produksi).
  if (isDiagnostic) {
    if (myDay.comingSoon) {
      return {
        eyebrow: "TES AWAL",
        headline: "Kenali kemampuanmu.",
        supporting: "Tes awal masih disiapkan. Sambil menunggu, mulai belajar di Jalur Cerdas.",
        ctaLabel: "Mulai Belajar",
        action: { kind: "link", href: "/arena/jalur-cerdas" },
      };
    }
    if (state === "BASELINE_IN_PROGRESS") {
      return {
        eyebrow: "TES AWAL",
        headline: "Lanjutkan tes awalmu.",
        supporting: myDay.reasonText,
        ctaLabel: "Lanjutkan Tes",
        action: { kind: "start-diagnostic" },
      };
    }
    if (state === "BASELINE_COMPLETE_LOW") {
      return {
        eyebrow: "AKSI HARI INI",
        headline: "Siap lanjut belajar?",
        supporting: "Pilih satu unit di Jalur Cerdas untuk melanjutkan latihan.",
        ctaLabel: "Lanjutkan Belajar",
        action: { kind: "link", href: "/arena/jalur-cerdas" },
      };
    }
    return {
      eyebrow: "TES AWAL",
      headline: "Kenali kemampuanmu.",
      supporting: "Mulai dengan tes singkat. Hasilnya membantu kami memilih latihan untukmu. Kamu juga bisa langsung membuka Jalur Cerdas di bawah.",
      ctaLabel: "Mulai Tes",
      action: { kind: "start-diagnostic" },
    };
  }

  // STATE B — Diagnostic selesai → latihan personal (atau lanjut di Jalur Cerdas).
  if (isAdaptive) {
    if (myDay.comingSoon) {
      return {
        eyebrow: "AKSI HARI INI",
        headline: "Siap lanjut belajar?",
        supporting: myDay.reasonText,
        ctaLabel: "Lanjutkan Belajar",
        action: { kind: "link", href: "/arena/jalur-cerdas" },
      };
    }
    return {
      eyebrow: "AKSI HARI INI",
      headline: "Siap lanjut belajar?",
      supporting: myDay.personalization?.explanation || "Kerjakan latihan berikutnya sesuai hasil belajarmu.",
      ctaLabel: "Lanjutkan Belajar",
      action: { kind: "start-adaptive" },
    };
  }

  // STATE C — GENERAL_LEARNING / fallback.
  return {
    eyebrow: "PERJALANAN BELAJARMU",
    headline: "Pilih materi berikutnya.",
    supporting: "Pilih unit yang ingin kamu pelajari di Jalur Cerdas.",
    ctaLabel: "Lanjutkan",
    action: { kind: "link", href: "/arena/jalur-cerdas" },
  };
}

export function StudentHomeHero() {
  const router = useRouter();
  const { profile: data, me, summary, summaryFailed, profileFailed, myDay, myDayLoading, refresh } = useHomeData();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  if (profileFailed) {
    return (
      <div className="px-1 py-5 text-center">
        <p className="text-sm text-[var(--px-text-dim)]">Gagal memuat profilmu.</p>
        <button
          type="button"
          onClick={refresh}
          className="mt-2 text-xs font-bold text-[var(--px-gold)] hover:underline"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="px-4 py-4 md:px-6 md:py-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="px-skeleton rounded-full" style={{ width: 56, height: 56 }} />
          <div className="flex-1 space-y-2.5">
            <div className="px-skeleton rounded-lg" style={{ width: "45%", height: 18 }} />
            <div className="px-skeleton rounded-lg" style={{ width: "35%", height: 12 }} />
            <div className="px-skeleton rounded-lg" style={{ width: "55%", height: 10 }} />
          </div>
        </div>
        <div className="px-skeleton rounded-lg" style={{ width: "100%", height: 12 }} />
        <div className="px-skeleton rounded-lg" style={{ width: "45%", height: 36 }} />
      </div>
    );
  }

  const profile = data.profile;

  const name = me?.displayName || me?.fullName || "Murid";
  const sub = me?.school || me?.city || "BahasaCerdas";
  const badge = getBadgeStyle(me?.equippedBadge);

  const hero = resolveHeroContent(myDayLoading ? null : myDay);
  const actionLoading = myDayLoading;
  const ctaBusy = starting;

  async function startDiagnosticSession() {
    setStarting(true);
    setStartError(null);
    try {
      router.push("/murid/tes-awal");
    } catch {
      setStartError("Tes awal belum bisa dimulai. Coba lagi sebentar.");
    } finally {
      setStarting(false);
    }
  }

  async function startAdaptiveSession() {
    setStarting(true);
    setStartError(null);
    try {
      const response = await fetch("/api/player/adaptive-practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
      });
      const res = await response.json();
      if (!response.ok || !res.sessionId) {
        throw new Error(res.error || "Latihan belum tersedia");
      }
      router.push(`/arena/adaptive-practice/${res.sessionId}`);
    } catch {
      setStartError("Latihan belum bisa dimulai. Coba lagi sebentar.");
    } finally {
      setStarting(false);
    }
  }

  const ctaBtnClass = buttonClass({ variant: "primary", size: "lg", className: "bc-home-main-action px-6 disabled:cursor-wait" });

  return (
    <section
      aria-label="Beranda pribadi — sapaan dan aksi belajarmu"
      className="bc-home-intro bc-home-student relative overflow-hidden rounded-bc-hero border border-bc-line bg-bc-surface"
    >
      <div aria-hidden="true" className="bc-home-art absolute top-4 bottom-28 right-5 hidden w-[35%] lg:block">
        <Image src={HERO_ART} alt="" fill priority sizes="(min-width: 1024px) 32vw, 1px" className="object-contain" />
      </div>
      <div className="relative flex min-w-0 flex-col gap-4 p-5 sm:p-6 lg:pr-[calc(35%+2rem)] xl:pl-8">
        {/* Identity — bagian dari hero, bukan blok terpisah */}
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="relative shrink-0">
            <UserAvatar
              size={52}
              avatar={profile.avatar || me?.avatar || undefined}
              frame={me?.equippedFrame}
              initials={name.charAt(0).toUpperCase()}
              className="ring-2 ring-bc-surface shadow-md"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p
                className="text-base leading-snug sm:text-xl font-bold tracking-tight text-bc-text [overflow-wrap:anywhere]"
                style={nameColorStyle(me?.equippedNameColor, false)}
              >
                {name}
              </p>
              <VerifiedBadge isFounder={me?.isFounder} isPremium={me?.isPremium} badgeKind={me?.badgeKind} size={20} />
              {badge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-bc-on-brand text-[11px] font-bold bg-bc-murid shadow-sm">
                  <badge.Icon size={12} />
                  {badge.label}
                </span>
              )}
              <RankChip rank={profile.rank as never} size={18} showTitle={false} compact />
            </div>
            <p className="text-xs text-bc-text-2 break-words mt-0.5">{sub}</p>
          </div>
          <Link href="/murid/profile" className="bc-home-profile" aria-label="Lihat profil lengkap">
            Profil <ArrowRight className="hidden sm:block" aria-hidden size={16} />
          </Link>
        </div>

        {/* Learning context + primary CTA */}
        <div className="max-w-[560px]">
          {actionLoading ? (
            <div className="space-y-3">
              <div className="px-skeleton rounded-lg" style={{ width: 90, height: 12 }} />
              <div className="px-skeleton rounded-lg" style={{ width: "70%", height: 28 }} />
              <div className="px-skeleton rounded-lg" style={{ width: "85%", height: 12 }} />
              <div className="px-skeleton rounded-full" style={{ width: 150, height: 40 }} />
            </div>
          ) : (
            <>
              <p className="mb-2 text-sm font-semibold text-[var(--bc-aksi-accent)]">
                {hero.eyebrow.charAt(0) + hero.eyebrow.slice(1).toLowerCase()}
              </p>
              <Image src="/brand/dunia-aksi/jalur-cerdas.webp" alt="" width={72} height={72}
                className="bc-home-art float-right ml-2 hidden min-[460px]:block lg:hidden" />
              <h1 className="text-[26px] sm:text-3xl md:text-[32px] leading-tight font-semibold tracking-tight text-bc-text">
                {hero.headline}
              </h1>
              <p className="mt-2 text-sm text-bc-text-2 leading-relaxed max-w-md">
                {hero.supporting}
              </p>

              <div className="clear-both mt-4 flex items-center gap-3 flex-wrap">
                {hero.action.kind === "link" ? (
                  <Link href={hero.action.href} className={ctaBtnClass} aria-label={hero.ctaLabel}>
                    {hero.ctaLabel}
                    <ArrowRight size={16} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={hero.action.kind === "start-diagnostic" ? startDiagnosticSession : startAdaptiveSession}
                    disabled={ctaBusy}
                    className={ctaBtnClass}
                    aria-label={hero.ctaLabel}
                  >
                    {ctaBusy ? <Loader2 size={16} className="animate-spin" /> : null}
                    {ctaBusy ? "Menyiapkan..." : hero.ctaLabel}
                    {!ctaBusy && <ArrowRight size={16} />}
                  </button>
                )}
                <Link href="/arena/tugas" className={buttonClass({ variant: "secondary", className: "bc-home-alt-action" })}>
                  {!summaryFailed && summary && summary.totalTugas > 0 ? `Lihat tugas (${summary.totalTugas})` : "Lihat tugas"}
                </Link>
              </div>
              {startError && <p className="mt-3 text-xs font-semibold text-bc-danger">{startError}</p>}

            </>
          )}
        </div>

      </div>
      <div className="bc-home-stats">
        <span>
          <Flame aria-hidden size={17} />
          <strong>{profile.streak} hari</strong>
          <span>Beruntun</span>
        </span>
        <Link href="/murid/toko-koin">
          <Coins aria-hidden size={17} />
          <strong>{profile.coin.toLocaleString("id-ID")} koin</strong>
          <span>Toko koin <ShoppingBag aria-hidden size={12} /></span>
        </Link>
        <span>
          <Zap aria-hidden size={17} />
          <strong>{profile.weeklyXp.toLocaleString("id-ID")} XP</strong>
          <span>Minggu ini</span>
        </span>
      </div>
    </section>
  );
}
