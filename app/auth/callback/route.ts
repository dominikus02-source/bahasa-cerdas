import { tujuanBukuDariNext } from "@/lib/buku/akses";
import { NextResponse } from "next/server";
import { mobileOAuthErrorHandoff, mobileOAuthHandoff } from "@/lib/auth/mobile-oauth-handoff";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  ROLE_INTENT_COOKIE,
  intentClearCookie,
  isSafeNext,
  resolveGoogleProvisioning,
  resolvePostAuthDestination,
  verifyRoleSelectionIntent,
} from "@/lib/auth/role-intent";
import { findApplicationUser, provisionGoogleUser } from "@/lib/auth/google-provision";
import { resolvePublicAuthOrigin } from "@/lib/auth/public-origin";

/**
 * GET /auth/callback — Google (dan pemulihan) OAuth callback.
 *
 * PRODUCT RULE: Google is authentication only.
 * - Existing application User → role preserved (only backfill supabaseId),
 *   pending intent ignored. Safe specific `next` honored; "/" resolves to
 *   the role dashboard (never the public landing page).
 * - New User + valid pending intent → provisioned ONCE with the intent role,
 *   intent consumed, role-based redirect.
 * - New User WITHOUT valid intent → NEVER silently created as MURID.
 *   Session stays authenticated, user is routed to /auth/pilih-peran to choose.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = resolvePublicAuthOrigin({
    requestUrl,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    isProduction: process.env.NODE_ENV === "production",
  });
  const code = requestUrl.searchParams.get("code");
  const token_hash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  const next = requestUrl.searchParams.get("next") ?? "/";

  if (code && requestUrl.searchParams.get("bc_app") === "1") {
    return mobileOAuthHandoff({ code, next, flow: "register" });
  }
  // Dibatalkan/gagal di Google: kembalikan ke aplikasi, bukan terjebak di browser.
  if (!code && requestUrl.searchParams.get("bc_app") === "1" && requestUrl.searchParams.has("error")) {
    return mobileOAuthErrorHandoff({ error: requestUrl.searchParams.get("error"), flow: "register" });
  }

  const clearIntent = intentClearCookie();
  const withClearedIntent = (res: NextResponse) => {
    res.headers.append("Set-Cookie", clearIntent);
    return res;
  };
  // Passwordless guardian flow: authentication only. Never invoke role
  // intent, Google provisioning, account linking, or a decision from a link.
  // PKCE binds code exchange to the browser that requested the email.
  if (requestUrl.searchParams.get("guardian") === "1") {
    const destination = new URL("/auth/guardian-consent", origin);
    if (next !== "/auth/guardian-consent" || !code || token_hash) {
      destination.searchParams.set("error", "guardian_link");
      return withClearedIntent(NextResponse.redirect(destination));
    }
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.user?.email_confirmed_at || !data.user.email) {
        destination.searchParams.set("error", "guardian_link");
      }
    } catch {
      destination.searchParams.set("error", "guardian_link");
    }
    const response = withClearedIntent(NextResponse.redirect(destination));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const roleSelectionUrl = `${origin}/auth/pilih-peran${
    typeof next === "string" && next !== "/" && isSafeNext(next)
      ? `?next=${encodeURIComponent(next)}`
      : ""
  }`;

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    const buku = tujuanBukuDariNext(next);
    if (error && buku) {
      return withClearedIntent(NextResponse.redirect(new URL(`/login?${new URLSearchParams({ error: "auth", next: buku })}`, origin)));
    }

    // Sync Prisma User record for OAuth logins (Google, etc.)
    if (data?.user?.email) {
      const existing = await findApplicationUser({
        supabaseId: data.user.id,
        email: data.user.email,
      });

      const cookieHeader = request.headers.get("cookie") ?? "";
      const intentValue = cookieHeader
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith(`${ROLE_INTENT_COOKIE}=`))
        ?.slice(ROLE_INTENT_COOKIE.length + 1);
      // v1 (GURU/MURID) atau v2 (UMUM+kategori, hanya bila ENABLE_ROLE_UMUM aktif).
      const intent = verifyRoleSelectionIntent(intentValue ? decodeURIComponent(intentValue) : null);
      const decision = resolveGoogleProvisioning({
        existingRole: existing?.role ?? null,
        intentRole: intent?.role ?? null,
        intentKategoriUmum: intent?.kategoriUmum ?? null,
      });

      if (decision.action === "preserve" && existing) {
        if (existing.supabaseId !== data.user.id) {
          await db.user.update({
            where: { id: existing.id },
            data: { supabaseId: data.user.id },
          });
        }
        // Existing user: role preserved. Never fall back to the public
        // landing page — "/" (or absent/unsafe next) resolves to dashboard.
        return withClearedIntent(
          NextResponse.redirect(
            `${origin}${resolvePostAuthDestination(existing.role, next)}`
          )
        );
      }

      if (decision.action === "create") {
        const provisioned = await provisionGoogleUser({
          studentVerification: data.user.app_metadata?.bc_student_verification,
          supabaseId: data.user.id,
          email: data.user.email,
          fullName:
            (data.user.user_metadata?.full_name as string) ||
            data.user.email.split("@")[0] ||
            "User",
          role: decision.role,
          kategoriUmum: decision.kategoriUmum ?? null,
        });
        if (!provisioned) return withClearedIntent(NextResponse.redirect(roleSelectionUrl));
        return withClearedIntent(
          NextResponse.redirect(`${origin}${resolvePostAuthDestination(provisioned.user.role, next)}`)
        );
      }

      // New user, no valid intent → role selection (no silent MURID row).
      return withClearedIntent(NextResponse.redirect(roleSelectionUrl));
    }
  }

  if (token_hash && type) {
    const confirmation = new URL("/confirm", origin);
    confirmation.searchParams.set("token_hash", token_hash);
    confirmation.searchParams.set("type", type);
    const buku = tujuanBukuDariNext(next);
    if (buku) confirmation.searchParams.set("next", buku);
    return NextResponse.redirect(confirmation);
  }

  return NextResponse.redirect(`${origin}${isSafeNext(next) ? next : "/"}`);
}
