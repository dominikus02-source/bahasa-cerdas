import { getUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Script from "next/script";

export const dynamic = "force-dynamic";

const KUNCI = new Set(["kode", "jenis", "mode", "posisi"]);

export default async function HalamanSaji({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getUser();
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const [kunci, nilai] of Object.entries(sp)) {
    if (KUNCI.has(kunci) && typeof nilai === "string") q.set(kunci, nilai);
  }
  const next = `/rekan/saji${q.toString() ? `?${q}` : ""}`;
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return (
    <main id="main-content" className="rk">
      {/* eslint-disable-next-line @next/next/no-css-tags -- berkas yang sama dipakai pratinjau lokal */}
      <link rel="stylesheet" href="/rekan/portal.css" />
      <div id="rekan" data-awal="saji" />
      <Script src="/rekan/portal.js" strategy="afterInteractive" />
    </main>
  );
}
