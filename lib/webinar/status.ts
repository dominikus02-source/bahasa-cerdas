import { db } from "@/lib/db";
import { reconcileMidtransOrder } from "@/lib/payments/midtrans-reconcile";
import { getWebinarSpec } from "@/lib/webinar/catalog";
import { formatWib } from "@/lib/webinar/window";

const ORDER_RE = /^[A-Za-z0-9._~-]{4,64}$/;

export function safeOrderId(raw: string | null | undefined): string | null {
  if (!raw || !ORDER_RE.test(raw)) return null;
  return raw;
}

export interface WebinarStatusView {
  orderId: string;
  status: string;
  title: string;
  whenLabel: string;
  owner: boolean;
  eventLink: string | null;
  premiumUntil: string | null;
  certificateNumber: string | null;
}

export async function loadWebinarStatus(slug: string, orderId: string, viewerId: string | null): Promise<WebinarStatusView | null> {
  const spec = getWebinarSpec(slug);
  if (!spec) return null;
  let reg = await db.webinarRegistration.findFirst({
    where: { orderId, event: { slug } },
    include: { event: true, user: { select: { id: true, premiumUntil: true } } },
  });
  if (!reg) return null;

  if (reg.status === "PENDING_PAYMENT") {
    await reconcileMidtransOrder(orderId, { allowAnyOwner: true }).catch((err) => {
      console.error("[webinar] rekonsiliasi gagal", { orderId, message: err instanceof Error ? err.message : "unknown" });
    });
    reg = (await db.webinarRegistration.findFirst({
      where: { orderId, event: { slug } },
      include: { event: true, user: { select: { id: true, premiumUntil: true } } },
    })) ?? reg;
  }

  const owner = Boolean(viewerId && viewerId === reg.userId);
  const paid = reg.status === "PAID";
  return {
    orderId,
    status: reg.status,
    title: spec.title,
    whenLabel: formatWib(spec.startsAt),
    owner,
    eventLink: owner && paid ? reg.event.eventLink : null,
    premiumUntil: owner && reg.user.premiumUntil ? reg.user.premiumUntil.toISOString() : null,
    certificateNumber: owner ? reg.certificateNumber : null,
  };
}
