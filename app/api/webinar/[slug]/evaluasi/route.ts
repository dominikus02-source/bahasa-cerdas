import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimitRoute } from "@/lib/rate-limit";
import { getWebinarSpec } from "@/lib/webinar/catalog";
import { codesMatch } from "@/lib/webinar/codes";
import { newCertificateNumber } from "@/lib/webinar/certificate";
import { evaluationSchema } from "@/lib/webinar/validate";
import { allowLocal } from "@/lib/webinar/local-limit";

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status });
}

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const spec = getWebinarSpec(slug);
  if (!spec) return json(404, { error: "Webinar tidak ditemukan." });

  const limited = await rateLimitRoute(req, { maxRequests: 8, windowSeconds: 600, identifier: "webinar-evaluasi" });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Data tidak valid." });
  }
  const parsed = evaluationSchema.safeParse(body);
  if (!parsed.success) return json(400, { error: parsed.error.errors[0]?.message || "Data tidak valid." });
  if (!allowLocal(`eval:${parsed.data.email}`, 6, 60 * 60 * 1000)) {
    return json(429, { error: "Terlalu banyak permintaan. Silakan coba lagi nanti." });
  }

  const event = await db.webinarEvent.findUnique({ where: { slug } });
  if (!event?.attendanceCode) return json(403, { error: "Kode kehadiran belum dibuka." });

  const reg = await db.webinarRegistration.findUnique({
    where: { eventId_email: { eventId: event.id, email: parsed.data.email } },
  });
  if (!reg || reg.status !== "PAID" || !codesMatch(parsed.data.kode, event.attendanceCode)) {
    return json(400, { error: "Email atau kode kehadiran tidak cocok." });
  }

  const now = new Date();
  await db.webinarRegistration.update({
    where: { id: reg.id },
    data: {
      attendanceStatus: "HADIR",
      attendedAt: reg.attendedAt ?? now,
      evaluationSubmittedAt: now,
      evaluationJson: { berguna: parsed.data.berguna, rencana: parsed.data.rencana, saran: parsed.data.saran },
    },
  });

  let certificateNumber = reg.certificateNumber;
  if (!certificateNumber) {
    const year = spec.startsAt.getUTCFullYear();
    for (let attempt = 0; attempt < 3 && !certificateNumber; attempt += 1) {
      const candidate = newCertificateNumber(year);
      try {
        await db.webinarRegistration.update({
          where: { id: reg.id },
          data: { certificateNumber: candidate, certificateIssuedAt: now },
        });
        certificateNumber = candidate;
      } catch (err) {
        if ((err as { code?: string }).code !== "P2002") throw err;
      }
    }
  }

  return json(200, {
    ok: true,
    certificateNumber,
    message: certificateNumber
      ? `Evaluasi tersimpan. Nomor sertifikat ${certificateNumber}.`
      : "Evaluasi tersimpan. Nomor sertifikat menyusul.",
  });
}
