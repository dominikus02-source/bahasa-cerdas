import { requiresStudentVerification, STUDENT_VERIFICATION_REQUIRED } from "@/lib/auth/student-provisioning";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimitRoute } from "@/lib/rate-limit";
import { tujuanBukuDariNext } from "@/lib/buku/akses";
import {
  dashboardForRole,
  intentClearCookie,
  parseRoleSelection,
  resolvePostAuthDestination,
} from "@/lib/auth/role-intent";
import { findApplicationUser, provisionGoogleUser } from "@/lib/auth/google-provision";

/**
 * POST /api/auth/complete-role { role: "GURU" | "MURID" | "UMUM", kategoriUmum?, next? }
 * (UMUM hanya bila ENABLE_ROLE_UMUM aktif; kategori opsional → bawaan UMUM,
 * bila dikirim wajib MAHASISWA/DOSEN/UMUM.)
 *
 * Completes application provisioning for an authenticated email or Google session that
 * has no application User yet (the role-selection step). The role comes from
 * an explicit in-session choice and is validated against the allowlist.
 *
 * - Existing application User → role preserved, intent ignored (idempotent:
 *   refresh/retry can never duplicate or flip the role).
 * - New User → created once with the chosen role.
 */
export async function POST(req: Request) {
  const rl = await rateLimitRoute(req, { maxRequests: 10, windowSeconds: 60, identifier: "complete-role" });
  if (rl) return rl;

  let body: { role?: unknown; kategoriUmum?: unknown; next?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
  }
  const selection = parseRoleSelection(body?.role, body?.kategoriUmum);
  if (!selection) {
    return NextResponse.json({ error: "Peran tidak valid" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser || !authUser.email) {
    return NextResponse.json({ error: "Sesi tidak valid. Silakan login ulang." }, { status: 401 });
  }

  const existing = await findApplicationUser({ supabaseId: authUser.id, email: authUser.email });
  const res = NextResponse.json({
    ok: true,
    role: existing ? existing.role : selection.role,
    // Existing users keep their role; safe specific `next` honored, "/"
    // resolves to the dashboard (never the public landing page).
    redirect: existing
      ? resolvePostAuthDestination(existing.role, body.next)
      : tujuanBukuDariNext(body.next) ?? dashboardForRole(selection.role),
  });
  res.headers.append("Set-Cookie", intentClearCookie());

  if (existing) return res;
  if (requiresStudentVerification(selection.role) && !authUser.email_confirmed_at) {
    return NextResponse.json({
      code: "EMAIL_CONFIRMATION_REQUIRED",
      error: "Konfirmasi alamat email sebelum melanjutkan pendaftaran.",
    }, { status: 403 });
  }

  const provisioned = await provisionGoogleUser({
    studentVerification: authUser.app_metadata?.bc_student_verification,
    supabaseId: authUser.id,
    email: authUser.email,
    fullName:
      (authUser.user_metadata?.full_name as string) ||
      authUser.email.split("@")[0] ||
      "User",
    role: selection.role,
    kategoriUmum: selection.kategoriUmum,
  });
  if (!provisioned) return NextResponse.json(STUDENT_VERIFICATION_REQUIRED, { status: 403 });
  return res;
}

/**
 * GET /api/auth/complete-role — provisioning status for the role-selection page.
 * Never creates. { session: bool, provisioned: bool, role, redirect }
 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser || !authUser.email) {
    return NextResponse.json({ session: false, provisioned: false });
  }
  const existing = await findApplicationUser({ supabaseId: authUser.id, email: authUser.email });
  if (!existing) {
    const cekBuku = new URL(req.url).searchParams.get("buku") === "1";
    return NextResponse.json({
      session: true, provisioned: false,
      ...(cekBuku ? { emailVerified: Boolean(authUser.email_confirmed_at) } : {}),
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.json({
    session: true,
    provisioned: true,
    role: existing.role,
    redirect: dashboardForRole(existing.role),
  });
}
