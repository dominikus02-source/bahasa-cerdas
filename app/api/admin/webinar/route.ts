import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAdmin } from "@/lib/admin/guard";
import { getWebinarSpec, WEBINAR_SLUG } from "@/lib/webinar/catalog";
import { loadLiveEvent } from "@/lib/webinar/event-store";
import { parseAttendanceCode, parseCapacity, parseEventLink, parseWindowPair } from "@/lib/webinar/settings";
import { formatWib } from "@/lib/webinar/window";

async function adminGET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || WEBINAR_SLUG;
  const spec = getWebinarSpec(slug);
  if (!spec) return NextResponse.json({ error: "Webinar tidak ditemukan." }, { status: 404 });
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 80);
  const status = new URL(req.url).searchParams.get("status") || "";

  const live = await loadLiveEvent(spec);
  const where = {
    eventId: live.id,
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { namaLengkap: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { instansi: { contains: q, mode: "insensitive" as const } },
            { kabupatenKota: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [rows, byStatus, byProvinsi, byJenjang] = await Promise.all([
    db.webinarRegistration.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, namaLengkap: true, email: true, whatsapp: true, peran: true, jenjang: true,
        instansi: true, kabupatenKota: true, provinsi: true, status: true, paidAt: true,
        attendanceStatus: true, evaluationSubmittedAt: true, certificateNumber: true,
        confirmationEmailStatus: true, reminderEmailStatus: true, whatsappStatus: true,
      },
    }),
    db.webinarRegistration.groupBy({ by: ["status"], where: { eventId: live.id }, _count: { _all: true } }),
    db.webinarRegistration.groupBy({ by: ["provinsi"], where: { eventId: live.id, status: "PAID" }, _count: { _all: true } }),
    db.webinarRegistration.groupBy({ by: ["jenjang"], where: { eventId: live.id, status: "PAID" }, _count: { _all: true } }),
  ]);

  const count = (name: string) => byStatus.find((row) => row.status === name)?._count._all ?? 0;
  return NextResponse.json({
    event: {
      slug,
      title: spec.title,
      feeAmount: spec.feeAmount,
      state: live.state,
      opens: live.opens.toISOString(),
      closes: live.closes.toISOString(),
      opensLabel: formatWib(live.opens),
      closesLabel: formatWib(live.closes),
      capacity: live.capacity,
      eventLink: live.eventLink,
      attendanceCode: live.attendanceCode,
    },
    counts: {
      total: byStatus.reduce((sum, row) => sum + row._count._all, 0),
      paid: count("PAID"),
      pending: count("PENDING_PAYMENT"),
      byProvinsi: byProvinsi.map((row) => ({ provinsi: row.provinsi, total: row._count._all })),
      byJenjang: byJenjang.map((row) => ({ jenjang: row.jenjang, total: row._count._all })),
    },
    rows,
  });
}

async function adminPATCH(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
  const slug = typeof body.slug === "string" ? body.slug : WEBINAR_SLUG;
  const spec = getWebinarSpec(slug);
  if (!spec) return NextResponse.json({ error: "Webinar tidak ditemukan." }, { status: 404 });

  const link = parseEventLink(body.eventLink);
  if (!link.ok) return NextResponse.json({ error: link.error }, { status: 400 });
  const code = parseAttendanceCode(body.attendanceCode);
  if (!code.ok) return NextResponse.json({ error: code.error }, { status: 400 });
  const capacity = parseCapacity(body.capacity);
  if (!capacity.ok) return NextResponse.json({ error: capacity.error }, { status: 400 });
  const window = parseWindowPair(body.registrationOpensAt, body.registrationClosesAt);
  if (!window.ok) return NextResponse.json({ error: window.error }, { status: 400 });

  const event = await loadLiveEvent(spec);
  await db.webinarEvent.update({
    where: { id: event.id },
    data: {
      eventLink: link.value,
      attendanceCode: code.value,
      capacity: capacity.value,
      registrationOpensAt: window.opens,
      registrationClosesAt: window.closes,
    },
  });
  return NextResponse.json({ ok: true });
}

export const GET = withAdmin(adminGET, { route: "/api/admin/webinar", method: "GET" });
export const PATCH = withAdmin(adminPATCH, { route: "/api/admin/webinar", method: "PATCH" });
