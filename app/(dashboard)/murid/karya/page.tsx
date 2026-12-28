import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { PenLine } from "lucide-react";
import KaryaFeed from "@/components/student-karya/KaryaFeed";
import KaryaSayaCard from "@/components/student-karya/KaryaSayaCard";
import FeaturedWorks from "@/components/student-karya/FeaturedWorks";

/**
 * Karya — route KANONIK produk Karya di Student Shell (murid).
 * KARYA 3.0 "PANGGUNG KARYA": hero showcase → Karya Saya → Karya Unggulan →
 * feed stage (grid 3/2/1, filter + search + tantangan mingguan + AI BC).
 * Feed tetap implementasi TUNGGAL KaryaFeed (dipakai juga mirror /arena/feed
 * untuk APK + preview guru — variant compact). Hanya presentation; tidak ada
 * perubahan API/DB/logika. Gate auth/onboarding ditangani layout (murid).
 */
export default function MuridKaryaPage() {
  return (
    <div className="arena-page">
      <section className="mb-6 flex flex-wrap items-center justify-between gap-4 text-bc-text">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Panggung Karya</h1>
          <p className="mt-1 text-sm text-bc-text-2">Tulis ceritamu, baca karya teman sekelas, dan tinggalkan tanggapan yang membangun.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/murid/karya/tulis" className={buttonClass({ variant: "murid" })}>
            <PenLine aria-hidden size={16} /> Buat Karya
          </Link>
          <a href="#karya-saya" className={buttonClass({ variant: "secondary" })}>Karya Saya</a>
        </div>
      </section>

      {/* KARYA SAYA — ringkasan karya milik user */}
      <KaryaSayaCard />

      {/* KARYA UNGGULAN — curated by engagement */}
      <FeaturedWorks />

      {/* FEED PANGGUNG — Jelajahi Karya */}
      <div className="mt-6">
        <KaryaFeed variant="stage" />
      </div>
    </div>
  );
}
