import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Toko Karya",
  description: "RPP, modul, soal, dan media ajar digital dari guru Bahasa Indonesia.",
  openGraph: {
    title: "Toko Karya | BahasaCerdas",
    description: "Jelajahi RPP, modul, soal, dan media ajar dari guru Bahasa Indonesia.",
  },
};

export default function MarketplaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
