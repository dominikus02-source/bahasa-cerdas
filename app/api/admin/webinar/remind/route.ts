import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAdmin } from "@/lib/admin/guard";
import { getWebinarSpec, WEBINAR_SLUG } from "@/lib/webinar/catalog";
import { resendConfirmations, sendWebinarReminders } from "@/lib/webinar/notify";

async function adminPOST(req: Request) {
  const body = await req.json().catch(() => null);
  const kind = body && typeof body === "object" && body.kind === "confirmation" ? "confirmation" : "reminder";
  const slug = body && typeof body === "object" && typeof body.slug === "string" ? body.slug : WEBINAR_SLUG;
  const spec = getWebinarSpec(slug);
  if (!spec) return NextResponse.json({ error: "Webinar tidak ditemukan." }, { status: 404 });
  if (spec.cancelled) return NextResponse.json({ error: "Webinar dibatalkan; pengiriman pengingat dan konfirmasi dinonaktifkan." }, { status: 409 });
  const event = await db.webinarEvent.findUnique({ where: { slug } });
  if (!event) return NextResponse.json({ error: "Acara belum ada." }, { status: 404 });
  if (kind === "reminder" && !event.eventLink) {
    return NextResponse.json({ error: "Isi tautan ruang dulu." }, { status: 400 });
  }
  const result = kind === "reminder" ? await sendWebinarReminders(event.id) : await resendConfirmations(event.id);
  return NextResponse.json({ ok: true, kind, ...result });
}

export const POST = withAdmin(adminPOST, { route: "/api/admin/webinar/remind", method: "POST" });
