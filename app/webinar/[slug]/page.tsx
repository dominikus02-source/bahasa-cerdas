import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { formatRupiah, getWebinarSpec } from "@/lib/webinar/catalog";
import { formatWib, formatWibClock, resolveWindow } from "@/lib/webinar/window";
import WebinarPage from "@/components/webinar/WebinarPage";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const spec = getWebinarSpec(slug);
  if (!spec) return { title: "Webinar" };
  return {
    title: `${spec.title}`,
    description: `${spec.subtitle} ${formatRupiah(spec.feeAmount)}, termasuk Premium BahasaCerdas 1 bulan.`,
    alternates: { canonical: `https://www.bahasacerdas.com/webinar/${spec.slug}` },
  };
}

export default async function WebinarRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const spec = getWebinarSpec(slug);
  if (!spec) notFound();

  let stored = { registrationOpensAt: spec.registrationOpensAt, registrationClosesAt: spec.registrationClosesAt };
  try {
    const { db } = await import("@/lib/db");
    const row = await db.webinarEvent.findUnique({
      where: { slug },
      select: { registrationOpensAt: true, registrationClosesAt: true },
    });
    if (row) stored = row;
  } catch {
    /* katalog tetap tampil bila basis data belum siap */
  }
  const window = resolveWindow(stored, new Date());
  const user = await getUser().catch(() => null);

  return (
    <WebinarPage
      slug={spec.slug}
      title={spec.title}
      subtitle={spec.subtitle}
      feeLabel={formatRupiah(spec.feeAmount)}
      whenLabel={formatWib(spec.startsAt).replace(/ pukul .*/, "")}
      timeLabel={`${formatWibClock(spec.startsAt)}–${formatWibClock(spec.endsAt)} WIB`}
      opensLabel={formatWib(window.opens)}
      closesLabel={formatWib(window.closes)}
      open={window.state === "OPEN"}
      closed={window.state === "CLOSED"}
      speakers={spec.speakers}
      hostName={spec.host.name}
      hostRole={spec.host.role}
      account={user ? { email: user.email, name: user.fullName } : null}
    />
  );
}
