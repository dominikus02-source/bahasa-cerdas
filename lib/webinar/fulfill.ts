import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { clampPremiumDays, extendPremiumUntil, premiumGrantForRole } from "@/lib/webinar/premium";

type Tx = Prisma.TransactionClient;

/**
 * Dipanggil di dalam transaksi klaim SUCCESS webhook.
 * Idempoten di tingkat pendaftaran: status yang sudah PAID tidak diubah ulang.
 */
export async function applyWebinarSettlement(
  tx: Tx,
  transaksi: { id: string; userId: string; metadata: Prisma.JsonValue | null }
): Promise<{ planId: string; aiCreditsMonthly: number; isMurid: boolean; webinar: true }> {
  const meta = (transaksi.metadata && typeof transaksi.metadata === "object" && !Array.isArray(transaksi.metadata)
    ? transaksi.metadata
    : {}) as Record<string, unknown>;
  const days = clampPremiumDays(meta.premiumDays, 30);
  const user = await tx.user.findUnique({
    where: { id: transaksi.userId },
    select: { premiumUntil: true, role: true },
  });
  const now = new Date();
  const premiumUntil = extendPremiumUntil(user?.premiumUntil ?? null, now, days);
  const grant = premiumGrantForRole(user?.role);

  await tx.user.update({
    where: { id: transaksi.userId },
    data: { isPremium: true, premiumPlan: "PRO", premiumUntil },
  });

  const updated = await tx.webinarRegistration.updateMany({
    where: { transaksiId: transaksi.id, status: { not: "PAID" } },
    data: { status: "PAID", paidAt: now, premiumUntilGranted: premiumUntil },
  });
  if (updated.count === 0) {
    console.error("[webinar] lunas tanpa baris pendaftaran", { transaksiId: transaksi.id });
  }

  await tx.notifikasi.create({
    data: {
      userId: transaksi.userId,
      title: "Webinar terdaftar",
      body: "Pembayaran webinar diterima. Premium 1 bulan aktif. Tautan ruang dikirim H-1.",
      type: "PREMIUM",
    },
  });

  return { ...grant, webinar: true };
}

/** Dana dikembalikan: pendaftaran jadi REFUNDED. Premium tidak dicabut otomatis
 *  karena masa bisa sudah ditumpuk dengan paket lain. */
export async function syncWebinarRefund(transaksiId: string): Promise<void> {
  await db.webinarRegistration.updateMany({
    where: { transaksiId, status: "PAID" },
    data: { status: "REFUNDED" },
  });
}
