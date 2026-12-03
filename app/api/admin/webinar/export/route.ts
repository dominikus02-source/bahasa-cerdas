import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { withAdmin } from "@/lib/admin/guard";
import { getWebinarSpec, WEBINAR_SLUG } from "@/lib/webinar/catalog";
import { toCsv } from "@/lib/webinar/csv";

async function adminGET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || WEBINAR_SLUG;
  const spec = getWebinarSpec(slug);
  if (!spec) return NextResponse.json({ error: "Webinar tidak ditemukan." }, { status: 404 });
  const event = await db.webinarEvent.findUnique({ where: { slug } });
  if (!event) return new NextResponse("", { headers: { "Content-Type": "text/csv; charset=utf-8" } });

  const rows = await db.webinarRegistration.findMany({
    where: { eventId: event.id },
    orderBy: { createdAt: "asc" },
  });
  const csv = toCsv(rows.map((row) => ({
    nama: row.namaLengkap,
    email: row.email,
    whatsapp: row.whatsapp,
    peran: row.peran,
    jenjang: row.jenjang,
    instansi: row.instansi,
    kabupatenKota: row.kabupatenKota,
    provinsi: row.provinsi,
    status: row.status,
    lunas: row.paidAt ? row.paidAt.toISOString() : "",
    kehadiran: row.attendanceStatus,
    evaluasi: row.evaluationSubmittedAt ? "ya" : "tidak",
    sertifikat: row.certificateNumber ?? "",
    surel: row.confirmationEmailStatus,
    pengingat: row.reminderEmailStatus,
    whatsappStatus: row.whatsappStatus,
    orderId: row.orderId,
  })));
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="webinar-${slug}.csv"`,
    },
  });
}

export const GET = withAdmin(adminGET, { route: "/api/admin/webinar/export", method: "GET" });
