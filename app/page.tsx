import type { Metadata } from "next";
import PageNavbar from "@/components/public/PageNavbar";
import PageFooter from "@/components/public/PageFooter";
import AuthenticatedLandingRedirect from "@/components/auth/AuthenticatedLandingRedirect";
import JsonLd from "@/components/aeo/JsonLd";
import {
  BukuDanSekolah, DuniaAksiEcosystemSection, DuniaAksiHeroSection,
  DuniaAksiPilihPeranmuSection, KenaliBahasaCerdas, PilihanUntukmu,
} from "@/components/landing/DuniaAksiHome";
import { getActiveAnnouncements } from "@/data/landing-announcements";
import { LANDING_FAQS } from "@/lib/landing-faqs";
import { getLandingHomeContent } from "@/lib/landing-home";
import { faqPageLd } from "@/lib/json-ld";
import s from "@/components/landing/dunia-aksi-home.module.css";

export const revalidate = 300;

const title = "BahasaCerdas — Ekosistem Pembelajaran Bahasa Indonesia";
const description = "Buku, latihan, gim, dan ruang berkarya dalam Bahasa Indonesia untuk masyarakat umum, murid, dan guru. Coba latihan tanpa akun.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "https://www.bahasacerdas.com/" },
  openGraph: {
    title, description, url: "https://www.bahasacerdas.com/", type: "website",
    locale: "id_ID", siteName: "BahasaCerdas",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "BahasaCerdas" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const homeFaqs = LANDING_FAQS.map((item, index) => index === 2
  ? { ...item, a: "Ya, kamu bisa mulai gratis. Coba latihan tanpa akun, atau daftar untuk membuka fitur sesuai peran. Lihat halaman Harga untuk pilihan paket berbayar." }
  : item);

export default async function HomePage() {
  const data = await getLandingHomeContent();
  const news = getActiveAnnouncements()[0] ?? null;

  return (
    <>
      <AuthenticatedLandingRedirect />
      <JsonLd data={faqPageLd(homeFaqs)} />
      <nav aria-label="Lompat ke konten" className="sr-only focus-within:not-sr-only">
        <a href="#main-content" className="skip-link">Langsung ke konten utama</a>
      </nav>
      <PageNavbar landing className={s.navigation} />
      <main id="main-content" className={s.home} tabIndex={-1}>
        <DuniaAksiHeroSection />
        <DuniaAksiPilihPeranmuSection />
        <DuniaAksiEcosystemSection />
        <BukuDanSekolah />
        <PilihanUntukmu data={data} />
        <KenaliBahasaCerdas data={data} faqs={homeFaqs} news={news} />
      </main>
      <div className={s.footer}>
        <PageFooter compact />
      </div>
    </>
  );
}
