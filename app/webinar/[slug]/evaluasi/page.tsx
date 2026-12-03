import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getWebinarSpec } from "@/lib/webinar/catalog";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import EvaluasiForm from "@/components/webinar/EvaluasiForm";

export const metadata: Metadata = { title: "Evaluasi webinar", robots: { index: false, follow: false } };

export default async function EvaluasiPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const spec = getWebinarSpec(slug);
  if (!spec) notFound();

  return (
    <div className="dark min-h-dvh bg-bc-bg text-bc-text">
      <main id="main-content" className="mx-auto w-full max-w-lg space-y-4 px-4 py-8">
        <Link href={`/webinar/${slug}`} className="text-bc-small text-bc-accent-strong">Kembali</Link>
        <h1 className="text-bc-h1">Evaluasi</h1>
        <p className="text-bc-body text-bc-text-2">Isi setelah hadir. Kode kehadiran membuka e-sertifikat 2 JP.</p>
        <Card variant="surface" pad>
          <EvaluasiForm slug={slug} />
        </Card>
        <Link className={buttonClass({ variant: "secondary", block: true })} href={`/webinar/${slug}/konfirmasi`}>Lihat konfirmasi</Link>
      </main>
    </div>
  );
}
