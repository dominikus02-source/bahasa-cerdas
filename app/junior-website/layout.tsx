import "@fontsource-variable/nunito";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { juniorHost, juniorDomainEnabled } from "@/lib/arena-junior/domain";

export const metadata = {
  title: "Junior dari BahasaCerdas",
  description: "Ruang bermain dan belajar bahasa Indonesia untuk PAUD hingga SD, sesuai jenjang dan bersama pendamping.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function JuniorWebsiteLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  if (!juniorHost(h.get("host")) || !juniorDomainEnabled()) notFound();
  return children;
}
