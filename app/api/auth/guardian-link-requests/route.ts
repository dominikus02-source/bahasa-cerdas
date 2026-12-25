import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import { rateLimitRoute } from "@/lib/rate-limit";

const headers = { "Cache-Control": "private, no-store" };
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const schema = z.object({ studentReference: z.string().trim().uuid().transform(id => id.toLowerCase()) }).strict();
const LIFETIME = 14 * 24 * 60 * 60 * 1000;

async function verifiedGuardian() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const profile = await db.user.findUnique({ where: { supabaseId: user.id }, select: { role: true } });
  // Pending student metadata is not authority; it can only restrict this intake.
  if (profile?.role === "MURID" || user.user_metadata?.bc_pending_student_registration === true) return null;
  return user;
}

export async function GET(req: Request) {
  const limited = await rateLimitRoute(req, { maxRequests: 30, windowSeconds: 60, identifier: "guardian-link-read" });
  if (limited) return limited;
  const guardian = await verifiedGuardian();
  if (!guardian) return response({ error: "Masuk dengan akun wali sendiri yang emailnya sudah dikonfirmasi." }, 403);
  const requests = await db.guardianLinkRequest.findMany({
    where: { guardianAuthId: guardian.id, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" }, take: 5,
    select: { id: true, status: true, createdAt: true, expiresAt: true },
  });
  return response({ requests });
}

export async function POST(req: Request) {
  const limited = await rateLimitRoute(req, { maxRequests: 20, windowSeconds: 60, identifier: "guardian-link-ip" });
  if (limited) return limited;
  const guardian = await verifiedGuardian();
  if (!guardian) return response({ error: "Masuk dengan akun wali sendiri yang emailnya sudah dikonfirmasi." }, 403);
  const subjectLimited = await rateLimitRoute(req, { maxRequests: 6, windowSeconds: 3600, identifier: "guardian-link-write", subject: guardian.id });
  if (subjectLimited) return subjectLimited;
  if (!req.headers.get("content-type")?.startsWith("application/json")) return response({ error: "Gunakan data JSON." }, 415);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.studentReference === guardian.id) return response({ error: "Masukkan kode akun murid yang berbeda dari akun wali." }, 400);
  const studentAuthId = parsed.data.studentReference, guardianAuthId = guardian.id;
  const now = new Date();
  try {
    const result = await db.$transaction(async tx => {
      const existing = await tx.guardianLinkRequest.findUnique({ where: { studentAuthId_guardianAuthId: { studentAuthId, guardianAuthId } } });
      if (existing && existing.expiresAt > now) return { id: existing.id, status: existing.status };
      if (existing) await tx.guardianLinkRequest.delete({ where: { id: existing.id } });
      const count = await tx.guardianLinkRequest.count({ where: { guardianAuthId, expiresAt: { gt: now } } });
      if (count >= 5) return null;
      // Do not query or disclose the target identity to the claimant. The
      // unverified code creates only an expiring request for an authorized reviewer.
      return tx.guardianLinkRequest.create({ data: { studentAuthId, guardianAuthId, expiresAt: new Date(now.getTime() + LIFETIME) }, select: { id: true, status: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!result) return response({ error: "Batas permintaan aktif tercapai. Coba kembali nanti." }, 429);
    const message = result.status === "PENDING"
      ? "Permintaan diterima untuk diperiksa. Ini belum merupakan persetujuan."
      : result.status === "LINKED"
      ? "Permintaan sebelumnya sudah ditautkan. Periksa penautan dan berikan keputusan."
      : "Permintaan sebelumnya ditolak. Periksa status; jangan ajukan kembali kode yang sama.";
    return response({ request: result, message }, 202);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(err.code)) {
      return response({ error: "Permintaan sedang diproses. Periksa daftar atau coba lagi." }, 409);
    }
    return response({ error: "Permintaan belum dapat diproses. Coba kembali nanti." }, 503);
  }
}
