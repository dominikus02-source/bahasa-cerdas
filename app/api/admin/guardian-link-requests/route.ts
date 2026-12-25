import { Prisma } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { withAdmin } from "@/lib/admin/guard";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";

const headers = { "Cache-Control": "private, no-store" };
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const base = z.object({ requestId: z.string().trim().min(1).max(100) });
const decision = z.discriminatedUnion("decision", [
  base.extend({ decision: z.literal("reject") }).strict(),
  base.extend({
    decision: z.literal("link"),
    // Key includes "auth" so the shared audit sanitizer redacts the child's name.
    studentAuthLabel: z.string().trim().min(1).max(100),
    reviewReference: z.string().trim().regex(/^[A-Za-z0-9_-]{6,64}$/),
    verifiedUntil: z.string().datetime().transform(value => new Date(value)),
    ageChecked: z.literal(true), guardianRelationshipChecked: z.literal(true),
    guardianAuthorityChecked: z.literal(true),
  }).strict(),
]);

export const GET = withAdmin(async () => {
  const requests = await db.guardianLinkRequest.findMany({
    where: { status: "PENDING", expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "asc" }, take: 50,
    select: { id: true, studentAuthId: true, guardianAuthId: true, createdAt: true, expiresAt: true },
  });
  return response({ requests });
});

export const POST = withAdmin(async (req: Request) => {
  const reviewer = await getUser();
  if (!reviewer?.isFounder && reviewer?.role !== "ADMIN") return response({ error: "Akses peninjau diperlukan." }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return response({ error: "Gunakan data JSON." }, 415);
  const parsed = decision.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return response({ error: "Lengkapi pemeriksaan dan keputusan." }, 400);
  const input = parsed.data;
  const now = new Date();
  const row = await db.guardianLinkRequest.findUnique({ where: { id: input.requestId } });
  if (!row || row.status !== "PENDING" || row.expiresAt <= now) return response({ error: "Permintaan sudah diproses atau kedaluwarsa." }, 409);
  if (input.decision === "reject") {
    const changed = await db.guardianLinkRequest.updateMany({ where: { id: row.id, status: "PENDING", expiresAt: { gt: now } }, data: { status: "REJECTED", resolvedAt: now } });
    return changed.count === 1 ? response({ status: "REJECTED" }) : response({ error: "Permintaan sudah diproses." }, 409);
  }
  if (input.verifiedUntil <= now || row.studentAuthId === row.guardianAuthId) return response({ error: "Verifikasi harus berlaku dan akun harus berbeda." }, 400);
  const requestedGate = await db.user.findUnique({ where: { supabaseId: row.studentAuthId }, select: { id: true } });
  const guardianProfile = await db.user.findUnique({ where: { supabaseId: row.guardianAuthId }, select: { role: true } });
  if (requestedGate || guardianProfile?.role === "MURID") return response({ error: "Gunakan jalur pemeriksaan yang sesuai dengan akun ini." }, 422);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return response({ error: "Layanan verifikasi belum tersedia." }, 503);
  const auth = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }).auth.admin;
  const [student, guardian] = await Promise.all([auth.getUserById(row.studentAuthId), auth.getUserById(row.guardianAuthId)]);
  if (student.error || guardian.error || !student.data.user?.email_confirmed_at || !guardian.data.user?.email_confirmed_at
      || student.data.user.user_metadata?.bc_pending_student_registration !== true
      || guardian.data.user.user_metadata?.bc_pending_student_registration === true) {
    return response({ error: "Akun belum siap diperiksa. Pastikan identitas dan email kedua akun." }, 422);
  }
  // Verified identity, explicit human review and distinct accounts are necessary.
  // Linking never grants: guardian must separately decide using the existing endpoint.
  try {
    const linked = await db.$transaction(async tx => {
      const changed = await tx.guardianLinkRequest.updateMany({ where: { id: row.id, status: "PENDING", expiresAt: { gt: new Date() } }, data: { status: "LINKED", resolvedAt: new Date() } });
      if (!changed.count) return false;
      await tx.studentGuardianConsent.create({ data: {
        studentAuthId: row.studentAuthId, guardianAuthId: row.guardianAuthId,
        studentLabel: input.studentAuthLabel, reviewReference: input.reviewReference,
        verifiedUntil: input.verifiedUntil, reviewedBy: reviewer.id,
      } });
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return linked ? response({ status: "LINKED", consentStatus: "PENDING" }, 201) : response({ error: "Permintaan sudah diproses." }, 409);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(err.code)) return response({ error: "Catatan sudah ada atau proses bersamaan. Periksa status." }, 409);
    return response({ error: "Penautan belum berhasil." }, 503);
  }
});
