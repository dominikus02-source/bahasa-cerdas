import type { Metadata } from "next";
import PageNavbar from "@/components/public/PageNavbar";
import PageFooter from "@/components/public/PageFooter";
import PremiumPublik from "@/components/premium/PremiumPublik";
import { AUDIENS, buatPenawaran, JUMPA_RINGKAS, KONTAK_SEKOLAH, type Audiens } from "@/lib/premium/penawaran";
import { isUmumPremiumEnabled } from "@/lib/umum/premium-flag";

// Flag ENABLE_UMUM_PREMIUM dibaca saat permintaan (server), bukan saat build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paket dan Harga — BahasaCerdas",
  description: "Paket Gratis dan Premium BahasaCerdas untuk murid, guru, dan umum. Sekali bayar, tanpa tagihan otomatis.",
  alternates: { canonical: "https://www.bahasacerdas.com/premium" },
  openGraph: {
    title: "Paket dan Harga | BahasaCerdas",
    description: "Pilih paket untuk murid, guru, atau umum. Mulai gratis, sekali bayar saat siap.",
    url: "https://www.bahasacerdas.com/premium",
  },
};

export default async function PremiumPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = typeof sp.untuk === "string" ? sp.untuk : "";
  const awal: Audiens = (AUDIENS as readonly string[]).includes(raw) ? (raw as Audiens) : "murid";
  const tahunanAwal = sp.periode !== "bulanan";
  return (
    <div className="pp-page">
      <PageNavbar />
      <main id="main-content">
        <PremiumPublik
          penawaran={buatPenawaran()}
          awal={awal}
          awalEksplisit={Boolean(raw) && awal === raw}
          tahunanAwal={tahunanAwal}
          umumDibuka={isUmumPremiumEnabled()}
          kontak={KONTAK_SEKOLAH}
          jumpa={JUMPA_RINGKAS}
          bukti={{ pengguna: "3.700+", sekolah: "100+" }}
        />
      </main>
      <PageFooter />
    </div>
  );
}
