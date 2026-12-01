import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { getWebinarSpec } from "@/lib/webinar/catalog";
import { loadWebinarStatus, safeOrderId } from "@/lib/webinar/status";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Konfirmasi webinar", robots: { index: false, follow: false } };

const LABEL: Record<string, string> = {
  PAID: "Pembayaran diterima.",
  PENDING_PAYMENT: "Pembayaran belum selesai.",
  REFUNDED: "Dana dikembalikan.",
  EXPIRED: "Pembayaran kedaluwarsa.",
  CANCELLED: "Pembayaran dibatalkan.",
};

export default async function KonfirmasiPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ order_id?: string }>;
}) {
  const { slug } = await params;
  const spec = getWebinarSpec(slug);
  if (!spec) notFound();
  const { order_id } = await searchParams;
  const orderId = safeOrderId(order_id);
  const user = await getUser().catch(() => null);
  const view = orderId ? await loadWebinarStatus(slug, orderId, user?.id ?? null).catch(() => null) : null;
  const paid = view?.status === "PAID";

  return (
    <div className="dark min-h-dvh bg-bc-bg text-bc-text">
      <main id="main-content" className="mx-auto w-full max-w-lg space-y-4 px-4 py-8">
        <p className="text-bc-eyebrow text-bc-accent-strong">BahasaCerdas</p>
        <h1 className="text-bc-h1">{spec.title}</h1>
        {!view ? (
          <Alert tone="warning" title="Pesanan tidak ditemukan.">Periksa tautan pembayaran, lalu coba lagi.</Alert>
        ) : (
          <Card variant="surface" pad className="space-y-3">
            <Alert tone={paid ? "success" : "info"} title={LABEL[view.status] || "Status diperbarui."} />
            <p className="text-bc-body text-bc-text-2">{view.whenLabel}. Daring.</p>
            {paid ? <p className="text-bc-body">Premium 1 bulan aktif di akun email pendaftaran.</p> : null}
            <p className="text-bc-body break-words">
              {view.eventLink ? <>Tautan ruang: <a className="text-bc-accent-strong underline" href={view.eventLink}>{view.eventLink}</a></> : "Tautan ruang dikirim H-1."}
            </p>
            {view.certificateNumber ? <p className="text-bc-small">Nomor sertifikat: {view.certificateNumber}</p> : null}
            <p className="text-bc-small text-bc-text-3">Nomor pesanan {view.orderId}</p>
          </Card>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link className={buttonClass({ variant: "secondary", block: true })} href={`/webinar/${slug}`}>Kembali ke pendaftaran</Link>
          <Link className={buttonClass({ variant: "primary", block: true })} href={`/webinar/${slug}/evaluasi`}>Isi evaluasi</Link>
        </div>
      </main>
    </div>
  );
}
