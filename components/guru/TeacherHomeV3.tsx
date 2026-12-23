"use client";

import "@/components/shell/dashboard-intro.css";

import { buttonClass } from "@/components/ui/button";
import JumpaLaunchBanner from "@/components/jumpa/JumpaLaunchBanner";
import JumpaBerandaCard from "@/components/jumpa/JumpaBerandaCard";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { GimIcon } from "@/components/shared/FeatureIcons";
import { HomeShortcuts } from "@/components/shell/HomeShortcuts";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Lightbulb,
  Quote,
  Trophy,
} from "lucide-react";
import { GuruBerkarya } from "@/components/guru/GuruBerkarya";
import { GuruAkuSastrawanCard } from "@/components/guru/GuruAkuSastrawanCard";
import GuruBadgeGrid from "@/components/guru/GuruBadgeGrid";
import BannerProgramGuruCerdas from "@/components/public/BannerProgramGuruCerdas";
import { MISI_GURU } from "@/lib/guru/misi-guru";
import type { MisiGuruStatus } from "@/lib/guru/misi-guru-status";
import { getDailyTeacherTip, getWeeklyTeacherQuote } from "@/lib/guru/home-content";

/**
 * Foto beranda guru — dipulihkan atas keputusan founder (2026-10-26) setelah
 * #171 meratakan beranda menjadi kartu polos. Host images.unsplash.com sudah
 * diizinkan di next.config.ts (remotePatterns) & CSP img-src (middleware.ts).
 */
const PHOTO = {
  hero: "https://images.unsplash.com/photo-1654356709115-3f68998bead4?auto=format&fit=crop&w=1800&q=82",
  classroom: "https://images.unsplash.com/photo-1778489769184-45868633c527?auto=format&fit=crop&w=1600&q=82",
} as const;

interface CompetitionData {
  myRank: number | null;
  myXp: number;
  participants: number;
}

/** Kartu dasar beranda guru — warna sepenuhnya dari token (terang & gelap). */
const CARD = "rounded-bc-card border border-bc-border bg-bc-surface shadow-bc-1";

function TeacherHero({
  greeting,
  fullName,
  classLinks,
}: {
  classLinks?: React.ReactNode;
  greeting: string;
  fullName: string;
}) {
  return (
    <section className="bc-home-intro bc-home-teacher grid min-w-0 items-center gap-4 rounded-bc-hero border border-bc-line bg-bc-surface p-5 sm:grid-cols-[minmax(0,1fr)_30%] sm:p-7">
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-[var(--bc-aksi-accent)]">Ruang kerja guru</p>
          <Image src="/brand/dunia-aksi/kelasku.webp" alt="" width={64} height={64} className="bc-home-art shrink-0 sm:hidden" />
        </div>
        <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-bc-text [overflow-wrap:anywhere] lg:text-4xl">
          {greeting}{fullName ? <>, <span className="text-[var(--bc-aksi-accent)]">{fullName}</span></> : null}
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-bc-text-2 sm:text-base">
          Periksa tugas murid atau siapkan soal untuk kelas berikutnya.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/guru/kelasku" className={buttonClass({ variant: "primary", className: "bc-home-main-action" })}>
            Buka kelas <ArrowRight aria-hidden size={16} />
          </Link>
          <Link href="/guru/bank-soal" className={buttonClass({ variant: "secondary", className: "bc-home-alt-action" })}>
            Bank soal
          </Link>
        </div>
      </div>
      <Image src="/brand/dunia-aksi/kelasku.webp" alt="" width={220} height={220} priority
        className="bc-home-art hidden h-auto w-full max-w-[220px] justify-self-center object-contain sm:block" />
      {classLinks}
    </section>
  );
}

function DailyMissionCard({ status, failed }: { status: MisiGuruStatus | null; failed: boolean }) {
  const focus = useMemo(() => {
    if (!status) return [];
    const belum = MISI_GURU.filter(
      (config) => !status.misi.find((item) => item.id === config.id)?.selesai,
    );
    const selesai = MISI_GURU.filter(
      (config) => status.misi.find((item) => item.id === config.id)?.selesai,
    );
    return [...belum, ...selesai].slice(0, 3);
  }, [status]);

  return (
    <section className={`${CARD} p-4 sm:p-5`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-bc-icon bg-bc-aud-soft text-bc-aud">
            <Award className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-bold text-bc-text">Misi minggu ini</h2>
            <p className="mt-0.5 text-xs text-bc-text-2">Yang belum selesai tampil lebih dulu.</p>
          </div>
        </div>
        {status ? (
          <span className="shrink-0 rounded-full bg-bc-aud-soft px-2.5 py-1 text-[11px] font-bold text-bc-aud">
            {status.totalSelesai}/{status.totalMisi}
          </span>
        ) : null}
      </div>

      {status && status.totalMisi > 0 && (
        <progress className="bc-home-progress" aria-label="Misi minggu ini yang selesai"
          value={status.totalSelesai} max={status.totalMisi} />
      )}
      {failed ? (
        <p role="status" className="text-sm text-bc-text-2">Misi belum bisa dimuat. Buka daftar misi untuk mencobanya lagi.</p>
      ) : !status ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-bc-tile bg-bc-surface-2" />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {focus.map((config) => {
            const state = status.misi.find((item) => item.id === config.id);
            const done = state?.selesai ?? false;
            return (
              <Link
                key={config.id}
                href={config.href}
                className="group flex min-h-14 items-center gap-3 rounded-bc-tile border border-bc-border bg-bc-surface-2 px-3 py-2.5 transition-colors hover:border-bc-aud/40"
              >
                {done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-bc-aud" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-bc-text-3" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block [overflow-wrap:anywhere] text-sm font-semibold text-bc-text">{config.label}<span className="sr-only">{done ? ", selesai" : ", belum selesai"}</span></span>
                  <span className="block text-[11px] text-bc-text-2">+{config.xp} XP</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-bc-text-3 transition-transform group-hover:translate-x-0.5 group-hover:text-bc-aud" />
              </Link>
            );
          })}
        </div>
      )}

      <Link
        href="/guru/game/achievement"
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-bc-aud hover:underline"
      >
        Lihat semua misi <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

function MainBersamaAnnouncement() {
  return (
    <section className="overflow-hidden rounded-bc-card border border-bc-border bg-bc-surface shadow-bc-1">
      <div className="border-b border-bc-border px-5 py-3.5">
        <p className="text-sm font-bold text-bc-text">Pengumuman Terbaru</p>
      </div>
      <div className="bc-media bc-media--flush min-h-[240px] sm:min-h-[260px]">
        <Image
          src={PHOTO.classroom}
          alt="Suasana kelas dengan pembelajaran digital"
          fill
          sizes="(max-width: 1280px) 100vw, 760px"
          className="object-cover object-center"
        />
        <div className="bc-media-scrim bc-media-scrim--side" />
        <div className="relative z-10 flex min-h-[240px] max-w-[560px] flex-col justify-center p-5 sm:min-h-[260px] sm:p-7">
          <span className="bc-media-chip mb-3 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-[.12em]">
            <GimIcon size={24} /> KUIS KELAS
          </span>
          <h2 className="bc-media-ink text-2xl font-extrabold sm:text-3xl">Main Bersama</h2>
          <p className="bc-media-ink-2 mt-2 max-w-[470px] text-sm leading-relaxed">
            Pilih kuis, bagikan PIN, lalu mainkan bersama murid di kelas.
          </p>
          <Link
            href="/guru/game/main-bersama"
            className="bc-media-cta mt-5 inline-flex min-h-11 w-fit items-center gap-2 rounded-bc-ctl px-4 py-2.5 text-sm font-bold shadow-bc-2"
          >
            Jelajahi Main Bersama <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Ringkasan peringkat mingguan; papan lengkap ada di /guru/game/leaderboard. */
function CompetitionCard() {
  const [data, setData] = useState<CompetitionData | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/guru/leaderboard?period=WEEKLY", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        setData({
          myRank: typeof payload?.myRank === "number" ? payload.myRank : null,
          myXp: typeof payload?.myXp === "number" ? payload.myXp : 0,
          participants: typeof payload?.participants === "number" ? payload.participants : 0,
        });
      })
      .catch(() => {
        if (active) setData({ myRank: null, myXp: 0, participants: 0 });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className={`${CARD} p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-bc-icon bg-bc-aud-soft text-bc-aud">
            <Trophy className="h-5 w-5" />
          </span>
          <h2 className="font-bold text-bc-text">Kompetisi Guru</h2>
        </div>
        <span className="shrink-0 rounded-full bg-bc-surface-2 px-2.5 py-1 text-[10px] font-bold text-bc-text-2">
          MINGGU INI
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3 rounded-bc-tile bg-bc-surface-2 p-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.12em] text-bc-text-3">Peringkat Anda</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight text-bc-text">
            {data?.myRank ? `#${data.myRank}` : "—"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-bc-aud">{data ? data.myXp.toLocaleString("id-ID") : "—"} XP</p>
          <p className="text-[11px] text-bc-text-3">
            {data?.participants ? `${data.participants} guru` : "Peringkat mingguan"}
          </p>
        </div>
      </div>
      <Link
        href="/guru/game/leaderboard"
        className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-bc-aud hover:underline"
      >
        Lihat Papan Peringkat <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

/** Quote mingguan di atas foto hero (dipulihkan; tampil sm+ seperti sebelum #171). */
function QuoteCard() {
  const quote = getWeeklyTeacherQuote();
  return (
    <section className="bc-media min-h-[220px] rounded-bc-card p-5 shadow-bc-1">
      <Image
        src={PHOTO.hero}
        alt=""
        fill
        sizes="(max-width: 1280px) 100vw, 420px"
        className="object-cover"
        style={{ objectPosition: "center 42%" }}
      />
      <div className="bc-media-scrim bc-media-scrim--quote" />
      <div className="relative z-10">
        <div className="flex items-center gap-2">
          <Quote className="bc-media-ink-2 h-5 w-5" />
          <h2 className="bc-media-ink text-sm font-bold">Kutipan minggu ini</h2>
        </div>
        <blockquote className="bc-media-ink mt-5 text-base font-semibold leading-relaxed">
          “{quote.text}”
        </blockquote>
        <p className="bc-media-ink-2 mt-4 text-xs font-medium">— {quote.source}</p>
      </div>
    </section>
  );
}

function TipCard() {
  const tip = getDailyTeacherTip();
  return (
    <section className={`${CARD} p-4 sm:p-5`}>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-bc-icon bg-bc-aud-soft text-bc-aud">
          <Lightbulb className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-bold text-bc-text">Tips Mengajar</h2>
          <p className="text-[10px] font-semibold uppercase tracking-[.1em] text-bc-text-3">Hari ini</p>
        </div>
      </div>
      <h3 className="mt-4 text-sm font-bold text-bc-text">{tip.title}</h3>
      <p className="mt-1.5 text-xs leading-relaxed text-bc-text-2">{tip.body}</p>
    </section>
  );
}

export default function TeacherHomeV3({
  greeting,
  fullName,
  misiStatus,
  userKey = null,
  classLinks,
  missionFailed = false,
}: {
  classLinks?: React.ReactNode;
  missionFailed?: boolean;
  greeting: string;
  fullName: string;
  misiStatus: MisiGuruStatus | null;
  /** Kunci per pengguna untuk mengingat banner JUMPA yang ditutup. */
  userKey?: string | null;
}) {
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5 sm:space-y-6">
      <JumpaBerandaCard role="GURU" show="live" />
      <div className="bc-home-workspace">
        <TeacherHero greeting={greeting} fullName={fullName} classLinks={classLinks} />
        <HomeShortcuts audience="guru" />
        <DailyMissionCard status={misiStatus} failed={missionFailed} />
      </div>
      <JumpaBerandaCard role="GURU" show="idle" />

      {/* Promo peluncuran JUMPA (bisa ditutup) di bawah aksi cepat: satu sorotan utama (hero) di layar pertama. */}
      <JumpaLaunchBanner userKey={userKey} />

      <GuruAkuSastrawanCard />

      <BannerProgramGuruCerdas />

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.52fr)_minmax(310px,.58fr)]">
        <MainBersamaAnnouncement />
        <CompetitionCard />
      </div>

      <GuruBerkarya misiStatus={misiStatus} compact />

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.6fr)]">
        <GuruBadgeGrid compact />
        <div className="space-y-4 sm:space-y-5">
          <div className="hidden sm:block">
            <QuoteCard />
          </div>
          <TipCard />
        </div>
      </div>
    </div>
  );
}
