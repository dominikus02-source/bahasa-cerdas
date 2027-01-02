import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./android-app.css";
import { Providers } from "./providers";
import { juniorHost, JUNIOR_ORIGIN } from "@/lib/arena-junior/domain";
import { ToastProvider } from "@/components/ui/toast";
import { publicPeopleLd } from "@/lib/json-ld";
import { COMPANY } from "@/lib/company";

const SITE_URL = "https://www.bahasacerdas.com";
const SITE_NAME = "BahasaCerdas";
const DEFAULT_DESC = "Ekosistem belajar Bahasa Indonesia untuk masyarakat umum, murid, dan guru. Belajar, berlatih, bermain, dan berkarya dalam satu platform.";
const OG_TITLE = `${SITE_NAME} — Ekosistem Belajar Bahasa Indonesia`;
const OG_DESC = "Belajar, berlatih, bermain, dan berkarya dalam Bahasa Indonesia, untuk masyarakat umum, murid, dan guru. Mulai gratis.";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2563eb" }, // warna-izin: meta theme-color tidak mendukung var(); = --clr-info terang
    { media: "(prefers-color-scheme: dark)", color: "#0f1117" }, // warna-izin: meta theme-color tidak mendukung var(); = --clr-bg gelap
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const mainMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — Ekosistem Belajar Bahasa Indonesia`,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESC,
  keywords: [
    "Bahasa Indonesia", "guru Bahasa Indonesia", "Rencana Pembelajaran", "bank soal",
    "AI pendidikan", "UKBI", "TKA", "kurikulum nasional", "edukasi",
    "MGMP Bahasa Indonesia", "kuis interaktif", "pembelajaran bahasa",
  ],
  authors: [{ name: "BahasaCerdas Team" }],
  creator: "BahasaCerdas",
  publisher: "BahasaCerdas",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: SITE_NAME,
    title: OG_TITLE,
    description: OG_DESC,
    countryName: "Indonesia",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "BahasaCerdas — Platform Edukasi Bahasa Indonesia" }],
  },
  twitter: {
    card: "summary_large_image",
    title: OG_TITLE,
    description: OG_DESC,
    images: ["/opengraph-image"],
    site: "@bahasacerdas",
    creator: "@bahasacerdas",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-video-preview": -1, "max-image-preview": "large", "max-snippet": -1 },
  },
  icons: {
    icon: [{ url: "/brand/bc2026-favicon-64.png", sizes: "any" }, { url: "/icon-512.png", type: "image/png", sizes: "512x512" }, { url: "/icon-192.png", type: "image/png", sizes: "192x192" }],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  manifest: "/manifest.json",
};

export async function generateMetadata(): Promise<Metadata> {
  if (juniorHost((await headers()).get("host"))) return {
    metadataBase: new URL(JUNIOR_ORIGIN),
    title: { default: "Junior dari BahasaCerdas", template: "%s | Junior" },
    description: "Ruang belajar bahasa Indonesia untuk anak PAUD hingga SD.",
    icons: { icon: [{ url: "/brand/bc2026-favicon-64.png", sizes: "any" }] },
    manifest: null,
    openGraph: { title: "Junior dari BahasaCerdas", siteName: "Junior dari BahasaCerdas", locale: "id_ID", type: "website", images: [] },
    robots: { index:false, follow:false },
  };
  return mainMetadata;
}

const jsonLdOrganization = {
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  "@id": `${SITE_URL}/#organization`,
  name: COMPANY.legalName,
  legalName: COMPANY.legalName,
  alternateName: COMPANY.brandName,
  url: SITE_URL,
  description: "Platform edukasi Bahasa Indonesia lengkap dengan AI generator Rencana Pembelajaran, bank soal HOTS, kuis multiplayer, toko karya, dan komunitas MGMP.",
  logo: `${SITE_URL}/brand/bc2026-icon.png`,
  foundingDate: "2026-11-05",
  identifier: COMPANY.nib,
  address: {
    "@type": "PostalAddress",
    streetAddress: COMPANY.streetAddress,
    addressLocality: "Jakarta Selatan",
    addressRegion: "DKI Jakarta",
    postalCode: "12950",
    addressCountry: "ID",
  },
  brand: { "@type": "Brand", name: "BahasaCerdas" },
  member: publicPeopleLd(),
  areaServed: { "@type": "Country", name: "ID" },
  knowsLanguage: "id",
  email: COMPANY.email,
  sameAs: [COMPANY.social.instagram, COMPANY.social.youtube],
  offers: {
    "@type": "Offer",
    category: "Education",
    availability: "https://schema.org/OnlineOnly",
  },
};

const jsonLdWebsite = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: SITE_URL,
  description: "Platform edukasi Bahasa Indonesia: AI generator Rencana Pembelajaran, bank soal HOTS, kuis multiplayer, toko karya, dan komunitas MGMP.",
  inLanguage: "id-ID",
};

const ANDROID_APP_BOOT =
  "(function(){try{if('BahasaCerdasMobile' in window){var h=document.documentElement;h.classList.add('bc-android-app');h.setAttribute('data-bc-native-styles','1');}}catch(e){}})();";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // CSP nonce (set by middleware) so our inline JSON-LD passes the strict policy.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const isJunior = juniorHost(requestHeaders.get("host"));
  if (isJunior) return <html lang="id"><body className="font-sans"><a href="#main-content" className="skip-link">Langsung ke konten utama</a><ToastProvider>{children}</ToastProvider></body></html>;
  // Defensif: placeholder lokal (mis. `[SENSITIVE]`) tidak boleh sampai ke
  // `new URL()` — cukup lewati dns-prefetch/preconnect saja.
  let supabaseHost: string | null = null;
  try {
    supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
      : null;
  } catch {
    supabaseHost = null;
  }
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        {/* Boot aplikasi Android: tandai <html> sebelum render bila jembatan
            native ada, agar gaya aplikasi berasal dari source (android-app.css)
            dan aplikasi melewati injeksi CSS/DOM lama. Tanpa data pengguna. */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: ANDROID_APP_BOOT }}
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="BahasaCerdas" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="dns-prefetch" href="https://www.gravatar.com" />
        {supabaseHost && <link rel="dns-prefetch" href={`https://${supabaseHost}`} />}
        <link rel="preconnect" href="https://www.gravatar.com" />
        {supabaseHost && <link rel="preconnect" href={`https://${supabaseHost}`} />}
        <script
          nonce={nonce}
          suppressHydrationWarning
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdOrganization) }}
        />
        <script
          nonce={nonce}
          suppressHydrationWarning
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdWebsite) }}
        />
      </head>
      <body className="font-sans">
        {/* Skip to content link — WCAG 2.4.1 Bypass Blocks */}
        <a href="#main-content" className="skip-link">
          Langsung ke konten utama
        </a>
        <Providers nonce={nonce}>{children}</Providers>
      </body>
    </html>
  );
}
