"use client";

import { useEffect } from "react";
import "@/app/arena/player-theme.css";
import { HomeDataProvider } from "@/components/student-home/home-data";
import { ClassAgenda } from "@/components/student-home/ClassAgenda";
import { HomeShortcuts } from "@/components/shell/HomeShortcuts";
import { StudentHomeHero } from "@/components/student-home/StudentHomeHero";
import { MentorHomeCard } from "@/components/student-home/MentorHomeCard";
import { DailyMissionCard } from "@/components/student-home/DailyMissionCard";
import { DailyActionCard } from "@/components/student-home/DailyActionCard";
import { JalurCerdasHomeCard } from "@/components/student-home/JalurCerdasHomeCard";
import { AIBCHomeCard } from "@/components/student-home/AIBCHomeCard";
import { RuangBelajarSection } from "@/components/student-home/RuangBelajarSection";
import { SimulasiUjianSection } from "@/components/student-home/SimulasiUjianSection";
import { RecentWorksSection } from "@/components/student-home/RecentWorksSection";
import { AkuSastrawanHomeCard } from "@/components/student-home/AkuSastrawanHomeCard";
import { StudentDailyInspiration } from "@/components/student-home/StudentDailyInspiration";
import JumpaLaunchBanner from "@/components/jumpa/JumpaLaunchBanner";
import JumpaBerandaCard from "@/components/jumpa/JumpaBerandaCard";

// Beranda ringkas: hero (satu aksi utama) → pintasan → belajar hari ini → teman belajar
// (NARA + Mentor) → kelas dan tugas → ujian → inspirasi → karya.
export default function HomeFeedPage() {
  useEffect(() => {
    const detak = () => {
      // Tab di latar belakang tidak sedang "aktif" — tidak perlu dilaporkan.
      if (document.visibilityState !== "visible") return;
      fetch("/api/user/heartbeat", { method: "POST" }).catch(() => {});
    };
    // Dulu tiap 60 detik. Penanda "sedang online" tidak butuh setepat itu,
    // sementara tiap panggilan memvalidasi sesi ke server Auth Supabase —
    // dengan ~200 murid, itu 12.000 panggilan auth per jam hanya untuk ini.
    const hb = setInterval(detak, 300000);
    const hbTimeout = setTimeout(detak, 5000);
    return () => {
      clearInterval(hb);
      clearTimeout(hbTimeout);
    };
  }, []);

  return (
    <div className="px-theme-app min-h-screen relative overflow-hidden">
      <main className="mx-auto max-w-[1180px] px-4 sm:px-6 py-5 sm:py-7 space-y-4 sm:space-y-6">
        <HomeDataProvider>
          <HomeContent />
        </HomeDataProvider>
      </main>
    </div>
  );
}

function HomeContent() {
  return (
    <>
      {/* JUMPA: "Gabung JUMPA" di paling atas saat kelas berlangsung; kartu tetap + banner di bawah hero. Tersembunyi bila flag mati. */}
      <JumpaBerandaCard role="MURID" show="live" />
      <StudentHomeHero />
      <ClassAgenda />
      <HomeShortcuts audience="murid" />
      <JumpaBerandaCard role="MURID" show="idle" />

      {/* Belajar hari ini: jalur utama + tantangan di kiri, misi harian di kanan. */}
      <section aria-label="Belajar hari ini" className="grid grid-cols-1 gap-5 xl:grid-cols-2 xl:items-stretch">
        <div className="flex min-w-0 flex-col gap-5">
          <JalurCerdasHomeCard />
          <DailyActionCard />
        </div>
        <div className="min-w-0">
          <DailyMissionCard />
        </div>
      </section>

      {/* Teman belajar: NARA dan Mentor berdampingan, CTA sekunder. */}
      <section aria-label="Teman belajar" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AIBCHomeCard />
        <MentorHomeCard />
      </section>

      {/* Promo peluncuran JUMPA dipindah ke bawah tugas inti: satu sorotan utama (hero) di layar pertama. */}
      <JumpaLaunchBanner />

      <AkuSastrawanHomeCard />
      <RuangBelajarSection />
      <SimulasiUjianSection />
      <StudentDailyInspiration />
      <RecentWorksSection />
    </>
  );
}
