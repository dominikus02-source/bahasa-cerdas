import { getUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Script from "next/script";

export const dynamic = "force-dynamic";

export default async function HalamanRekan() {
  const user = await getUser();
  if (!user) redirect("/login?next=/rekan");
  return (
    <main id="main-content" className="rk">
      {/* eslint-disable-next-line @next/next/no-css-tags -- berkas yang sama dipakai pratinjau lokal */}
      <link rel="stylesheet" href="/rekan/portal.css" />
      <div id="rekan" data-awal="rak" />
      <Script src="/rekan/portal.js" strategy="afterInteractive" />
    </main>
  );
}
