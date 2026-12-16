import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { getUser } from "@/lib/supabase/server";
import { rateLimitRoute } from "@/lib/rate-limit";
import { getWebinarSpec } from "@/lib/webinar/catalog";
import { loadLiveEvent } from "@/lib/webinar/event-store";
import { parseRegistration } from "@/lib/webinar/validate";
import { linkWebinarAccount } from "@/lib/webinar/account";
import { allowLocal } from "@/lib/webinar/local-limit";
import { isFull, PENDING_HOLD_MS, seatsTaken } from "@/lib/webinar/capacity";
import { formatWib } from "@/lib/webinar/window";
import { newWebinarOrderId } from "@/lib/webinar/order";
import { createMidtransSnapTransaction, getMidtransPublicOrigin, mapMidtransError, MidtransError } from "@/lib/payments/midtrans-server";

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status });
}

function loginUrl(slug: string) {
  return `/login?next=${encodeURIComponent(`/webinar/${slug}`)}`;
}

function confirmPath(slug: string, orderId: string) {
  return `/webinar/${slug}/konfirmasi?order_id=${encodeURIComponent(orderId)}`;
}

export async function registerForWebinar(req: Request, slug: string): Promise<NextResponse> {
  const spec = getWebinarSpec(slug);
  if (!spec) return json(404, { error: "Webinar tidak ditemukan." });
  if (spec.cancelled) return json(410, { error: "Webinar dibatalkan. Pendaftaran dan pembayaran baru ditutup." });

  const ipLimit = await rateLimitRoute(req, { maxRequests: 8, windowSeconds: 600, identifier: "webinar-daftar" });
  if (ipLimit) return ipLimit;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Data tidak valid." });
  }

  const parsed = parseRegistration(body);
  if (!parsed.ok) return json(400, { error: parsed.error });

  const mailKey = createHash("sha256").update(parsed.data.email).digest("hex").slice(0, 16);
  const mailLimit = await rateLimitRoute(req, {
    maxRequests: 5,
    windowSeconds: 3600,
    identifier: "webinar-daftar-email",
    subject: `mail|${mailKey}`,
  });
  if (mailLimit) return mailLimit;
  if (!allowLocal(`webinar:${mailKey}`, 5, 60 * 60 * 1000)) {
    return json(429, { error: "Terlalu banyak permintaan. Silakan coba lagi nanti." });
  }

  let live;
  try {
    live = await loadLiveEvent(spec);
  } catch (err) {
    console.error("[webinar] acara belum siap", { message: err instanceof Error ? err.message : "unknown" });
    return json(503, { error: "Pendaftaran belum siap. Coba lagi nanti." });
  }

  if (live.state === "BEFORE_OPEN") {
    return json(403, { error: `Pendaftaran dibuka ${formatWib(live.opens)}.` });
  }
  if (live.state === "CLOSED") {
    return json(403, { error: `Pendaftaran ditutup ${formatWib(live.closes)}.` });
  }

  const session = await getUser().catch(() => null);
  const linked = await linkWebinarAccount({
    email: parsed.data.email,
    fullName: parsed.data.namaLengkap,
    password: parsed.data.password,
    session: session ? { id: session.id, email: session.email } : null,
  });
  if (!linked.ok) {
    const status = linked.code === "UNAVAILABLE" ? 503 : linked.code === "LOGIN_REQUIRED" || linked.code === "ACCOUNT_REQUIRED" ? 409 : 400;
    return json(status, {
      error: linked.message,
      code: linked.code,
      ...(linked.code === "LOGIN_REQUIRED" ? { loginUrl: loginUrl(slug) } : {}),
    });
  }

  const holdSince = new Date(Date.now() - PENDING_HOLD_MS);
  try {
    const existing = await db.webinarRegistration.findUnique({
      where: { eventId_userId: { eventId: live.id, userId: linked.userId } },
    });

    if (existing?.status === "PAID") {
      return json(200, { ok: true, alreadyPaid: true, orderId: existing.orderId, next: confirmPath(slug, existing.orderId) });
    }
    if (existing?.status === "REFUNDED") {
      return json(409, { error: "Pendaftaran ini sudah dikembalikan dananya. Hubungi dukungan BahasaCerdas." });
    }
    if (existing?.status === "PENDING_PAYMENT" && existing.snapToken && existing.snapRedirectUrl) {
      return json(200, {
        ok: true,
        reused: true,
        orderId: existing.orderId,
        token: existing.snapToken,
        redirectUrl: existing.snapRedirectUrl,
      });
    }

    const paid = await db.webinarRegistration.count({ where: { eventId: live.id, status: "PAID" } });
    const recentPending = await db.webinarRegistration.count({
      where: { eventId: live.id, status: "PENDING_PAYMENT", updatedAt: { gt: holdSince } },
    });
    const taken = seatsTaken(paid, recentPending, existing?.status === "PENDING_PAYMENT");
    if (isFull(live.capacity, taken)) {
      return json(409, { error: "Kuota peserta sudah penuh." });
    }

    const orderId = existing?.status === "PENDING_PAYMENT" ? existing.orderId : newWebinarOrderId();
    const profile = {
      namaLengkap: parsed.data.namaLengkap,
      email: parsed.data.email,
      whatsapp: parsed.data.whatsapp,
      peran: parsed.data.peran,
      jenjang: parsed.data.jenjang,
      instansi: parsed.data.instansi,
      kabupatenKota: parsed.data.kabupatenKota,
      provinsi: parsed.data.provinsi,
      consentAt: new Date(),
    };

    if (!existing) {
      const emailTaken = await db.webinarRegistration.findUnique({
        where: { eventId_email: { eventId: live.id, email: parsed.data.email } },
        select: { id: true },
      });
      if (emailTaken) return json(409, { error: "Email ini sudah dipakai untuk webinar ini. Masuk dengan akun tersebut." });

      await db.$transaction(async (tx) => {
        const trx = await tx.transaksi.create({
          data: {
            userId: linked.userId,
            type: "WEBINAR",
            amount: spec.feeAmount,
            status: "PENDING",
            orderId,
            reference: spec.slug,
            metadata: { kind: "WEBINAR", slug: spec.slug, premiumDays: spec.premiumDays },
          },
        });
        await tx.webinarRegistration.create({
          data: { ...profile, eventId: live.id, userId: linked.userId, orderId, transaksiId: trx.id, status: "PENDING_PAYMENT" },
        });
      });
    } else if (existing.status === "PENDING_PAYMENT") {
      await db.webinarRegistration.update({ where: { id: existing.id }, data: profile });
    } else {
      const trx = await db.transaksi.create({
        data: {
          userId: linked.userId,
          type: "WEBINAR",
          amount: spec.feeAmount,
          status: "PENDING",
          orderId,
          reference: spec.slug,
          metadata: { kind: "WEBINAR", slug: spec.slug, premiumDays: spec.premiumDays },
        },
      });
      await db.webinarRegistration.update({
        where: { id: existing.id },
        data: { ...profile, status: "PENDING_PAYMENT", orderId, transaksiId: trx.id, snapToken: null, snapRedirectUrl: null, paidAt: null },
      });
    }

    const finishUrl = `${getMidtransPublicOrigin()}/webinar/${spec.slug}/konfirmasi`;
    const snap = await createMidtransSnapTransaction({
      orderId,
      amount: spec.feeAmount,
      fullName: parsed.data.namaLengkap,
      email: parsed.data.email,
      phone: parsed.data.whatsapp,
      finishUrl,
      items: [{ id: spec.slug, name: `Webinar ${spec.title}`.slice(0, 50), price: spec.feeAmount, quantity: 1, category: "webinar" }],
    });

    await db.webinarRegistration.updateMany({
      where: { orderId },
      data: { snapToken: snap.token, snapRedirectUrl: snap.redirectUrl },
    });

    return json(200, { ok: true, orderId, token: snap.token, redirectUrl: snap.redirectUrl });
  } catch (err) {
    if (err instanceof MidtransError) {
      const mapped = mapMidtransError(err);
      console.error("[webinar] snap gagal", { code: mapped.error });
      return json(mapped.httpStatus, { error: mapped.message, code: mapped.error });
    }
    const code = (err as { code?: string })?.code;
    if (code === "P2002") {
      return json(409, { error: "Email ini sudah dipakai untuk webinar ini. Masuk dengan akun tersebut." });
    }
    console.error("[webinar] daftar gagal", { message: err instanceof Error ? err.message : "unknown" });
    return json(500, { error: "Pendaftaran belum berhasil. Coba lagi." });
  }
}
