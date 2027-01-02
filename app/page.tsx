import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { juniorHost, juniorDomainEnabled, JUNIOR_ORIGIN } from "@/lib/arena-junior/domain";
import JuniorLanding from "./junior-website/page";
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

const mainMetadata: Metadata = {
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

export async function generateMetadata(): Promise<Metadata> {
  if (juniorHost((await headers()).get("host"))) {
    return {
      title: { absolute: "Junior dari BahasaCerdas" },
      description: "Ruang belajar bahasa Indonesia bagi anak PAUD sampai SD, sesuai jenjang.",
      alternates: { canonical: JUNIOR_ORIGIN },
      openGraph: { title: "Junior dari BahasaCerdas", description: "Ruang belajar PAUD–SD.", url: JUNIOR_ORIGIN, siteName: "Junior dari BahasaCerdas", locale: "id_ID", type: "website", images: [] },
      twitter: { card: "summary", title: "Junior dari BahasaCerdas", images: [] },
      robots: { index:false, follow:false },
    };
  }
  return mainMetadata;
}

const homeFaqs = LANDING_FAQS.map((item, index) => index === 2
  ? { ...item, a: "Ya, kamu bisa mulai gratis. Coba latihan tanpa akun, atau daftar untuk membuka fitur sesuai peran. Lihat halaman Harga untuk pilihan paket berbayar." }
  : item);

export default async function HomePage() {
  if (juniorHost((await headers()).get("host"))) {
    if (!juniorDomainEnabled()) notFound();
    return <JuniorLanding />;
  }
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
