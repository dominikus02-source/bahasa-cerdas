import { needsFounderTotp } from "@/lib/auth/founder-mfa";
import { bacaEmailFounderMatches } from "@/lib/baca/sso-core";
import { redirect } from "next/navigation";
import { hasStudentConsentAccess } from "@/lib/auth/student-consent-access";
import { identitySelect, normalizedIdentity } from "@/lib/account/identity";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { cache } from "react";
import { getForwardedIp } from "@/lib/security";
import { isValidSupabaseUrl } from "@/lib/supabase/url-guard";
import { E2E_SESSION_COOKIE, readE2eSession, e2eLocalEnabled } from "@/lib/auth/e2e-local";
import { juniorHost, juniorDomainEnabled, juniorSessionOptions, isJuniorSessionCookie, JUNIOR_MFA, JUNIOR_ACCESS, type JuniorAccess } from "@/lib/arena-junior/domain";
import { resolveJuniorDomainAccess } from "@/lib/arena-junior/domain-access";
import { extractBearerToken, resolveClaimsLookup } from "@/lib/supabase/bearer";

// IP Address Forwarding (Authentication → Rate Limits): biar rate limit
// Supabase dihitung per IP murid, bukan per IP egress Vercel yang dibagi
// semua pengguna. Syarat dari dokumentasi Supabase:
//   1. Toggle IP Address Forwarding AKTIF di dashboard.
//   2. Header `Sb-Forwarded-For` berisi IP klien asli.
//   3. Panggilan memakai SECRET API key (sb_secret_...) — anon/service_role
//      legacy tidak didukung.
// Jika SUPABASE_SECRET_KEY belum diset, jatuh ke anon (perilaku lama, header
// diabaikan Supabase) supaya tidak ada yang rusak di environment lain.
const SUPABASE_SECRET_KEY =
  process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const h = await headers();
  const ip = getForwardedIp(h);
  return ip ? { "sb-forwarded-for": ip } : {};
}

export async function createClient() {
  // Same masking guard as lib/supabase/proxy.ts and lib/supabase/client.ts:
  // with a literal `[SENSITIVE]` placeholder URL, createServerClient throws
  // synchronously and every API route becomes a 500. Degrade to a local
  // endpoint instead; auth calls then fail with a null session, which the
  // existing anonymous paths already tolerate (getUser()/requireAuth()).
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const usable = isValidSupabaseUrl(url) ? url! : "http://localhost:3000";
  const usableKey = SUPABASE_SECRET_KEY || "local-dev-anon-key";

  const cookieStore = await cookies();
  const host = (await headers()).get("host");
  const junior = juniorHost(host);

  return createServerClient(
    usable,
    usableKey,
    {
      cookieOptions: juniorSessionOptions(host),
      global: { headers: await buildAuthHeaders() },
      cookies: {
        getAll() {
          return cookieStore.getAll().filter(c => !junior || isJuniorSessionCookie(c.name, host));
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {}
        },
      },
    }
  );
}

/**
 * Identitas murid/guru yang sedang masuk, beserta barisnya di database.
 *
 * Verifikasinya memakai `getClaims()`, BUKAN `getUser()`. Keduanya sama-sama
 * aman — `getClaims()` memeriksa tanda tangan JWT secara kriptografis — tetapi
 * `getUser()` selalu mengirim permintaan jaringan ke server Auth Supabase,
 * sedangkan `getClaims()` memverifikasi secara lokal (WebCrypto + JWKS yang
 * di-cache) selama proyeknya memakai kunci JWT asimetris.
 *
 * Ini penting karena fungsi ini dipanggil dari ~199 berkas, praktis sekali per
 * permintaan API. Pada 28 Jul 2026 pola itu menghasilkan 43.461 permintaan auth
 * dalam 60 menit; 26.572 di antaranya ditolak, dan murid tidak bisa masuk sama
 * sekali karena Supabase Auth membalas 429 pada endpoint sign-in.
 *
 * CATATAN: kalau proyek masih memakai secret simetris (bawaan lama),
 * `getClaims()` tetap memanggil server persis seperti `getUser()` — jadi tidak
 * lebih buruk, tapi juga belum ada penghematan. Penghematannya baru muncul
 * setelah proyek dipindah ke kunci asimetris di Dashboard Supabase
 * (Authentication -> JWT Keys).
 *
 * Wewenang sebenarnya tetap datang dari baris User di database (peran, status),
 * yang selalu dibaca segar di bawah — JWT hanya menetapkan "siapa".
 */
const getSessionIdentity = cache(async () => {
  const e2eSub = readE2eSession((await cookies()).get(E2E_SESSION_COOKIE)?.value);
  if (e2eSub) {
    try {
      const user = await db.user.findUnique({ where: { supabaseId: e2eSub }, include: { subscriptions: identitySelect.subscriptions } });
      if (!user || user.email.endsWith("@account.invalid")) return null;
      if (!(await hasStudentConsentAccess(user.role, e2eSub))) return null;
      return { user: normalizedIdentity(user), needsTotp: false as const, bacaNeedsTotp: true as const };
    } catch {
      return null;
    }
  }

  const supabase = await createClient();

  // IMPORTANT: getClaims() is the server-side identity check. Do not fall
  // back to getUser() here: getUser() always performs a network request and
  // can become a second refresh owner when many Server Components/API routes
  // resolve the same request at once.
  let supabaseId: string | null = null;

  let assurance: { aal?: unknown; amr?: unknown } = {};
  let cookieVerifyFailed = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error) {
      console.warn("AUTH_CLAIMS_VERIFY_FAILED", { error: error.message });
      cookieVerifyFailed = true;
    } else {
      assurance = data?.claims ?? {};
      supabaseId = data?.claims?.sub ?? null;
    }
  } catch (error: any) {
    console.warn("AUTH_CLAIMS_VERIFY_EXCEPTION", {
      error: error?.message || String(error),
    });
    cookieVerifyFailed = true;
  }

  // Klien native (Flutter) tidak membawa cookie sesi. Bila cookie tidak
  // menghasilkan identitas, verifikasi Authorization: Bearer dengan
  // getClaims(token) — JWKS lokal yang sama, tanpa getUser().
  if (!supabaseId) {
    const authorization = (await headers()).get("authorization");
    const lookup = resolveClaimsLookup(null, authorization);
    if (lookup.source === "bearer") {
      try {
        const { data, error } = await supabase.auth.getClaims(lookup.token);
        if (error) {
          console.warn("AUTH_BEARER_CLAIMS_VERIFY_FAILED", { error: error.message });
          return null;
        }
        assurance = data?.claims ?? {};
        supabaseId = data?.claims?.sub ?? null;
      } catch (error: any) {
        console.warn("AUTH_BEARER_CLAIMS_VERIFY_EXCEPTION", {
          error: error?.message || String(error),
        });
        return null;
      }
    } else if (cookieVerifyFailed) {
      return null;
    }
  }

  if (!supabaseId) return null;

  try {
    const user = await db.user.findUnique({ where: { supabaseId }, include: { subscriptions: identitySelect.subscriptions } });
    if (!user || user.email.endsWith("@account.invalid")) return null;
    if (!(await hasStudentConsentAccess(user.role, supabaseId))) return null;
    return { user: normalizedIdentity(user), needsTotp: needsFounderTotp(user, assurance), bacaNeedsTotp: needsFounderTotp(user, assurance, "") };
  } catch (error: any) {
    console.error("AUTH_DB_USER_LOOKUP_FAILED", {
      error: error?.message || String(error),
    });
    return null;
  }
});

export async function founderVerificationState() {
  const identity = await getSessionIdentity();
  if (!identity) return "anonymous";
  return identity.needsTotp ? "required" : "complete";
}

/** BACA requires MFA for every founder, independently of the historical BC pilot.
 * For browser authorization only; never issue from a bearer or a local test session. */
export async function bacaFounderVerificationState() {
  if ((await headers()).has("authorization")) return "forbidden";
  const identity = await getSessionIdentity();
  if (!identity) return "anonymous";
  if (identity.user.isFounder !== true) return "forbidden";
  return identity.bacaNeedsTotp ? "required" : "complete";
}

/** Production BACA only: authenticate the real Supabase cookie and confirmed email.
 * Does not alter the global founder MFA policy, dashboard access, or native bearer auth.
 * Only the exact BACA production callback route may consume this scoped identity. */
export async function bacaEmailFounderAuthorization() {
  if ((await headers()).has("authorization")) return { state: "forbidden" as const, user: null };
  if (process.env.NODE_ENV !== "production" || process.env.BC_BACA_SSO_MODE !== "founder-review" ||
      process.env.NEXT_PUBLIC_SITE_URL !== "https://www.bahasacerdas.com") {
    return { state: "forbidden" as const, user: null };
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!data?.user) return { state: error && Number(error.status) >= 429 ? "forbidden" as const : "anonymous" as const, user: null };
    if (error) return { state: "forbidden" as const, user: null };
    const auth = data.user;
    const account = await db.user.findUnique({ where: { supabaseId: auth.id },
      select: { id: true, supabaseId: true, email: true, isFounder: true } });
    if (!account || !bacaEmailFounderMatches(auth, account)) return { state: "forbidden" as const, user: null };
    return { state: "complete" as const, user: { id: account.id, isFounder: true as const } };
  } catch {
    return { state: "forbidden" as const, user: null };
  }
}

/** Only the verified cookie identity, even if this founder is still at AAL1. */
export async function bacaAccountForLogout() {
  if ((await headers()).has("authorization")) return null;
  const identity = await getSessionIdentity();
  return identity?.user.isFounder === true ? identity.user.id : null;
}

/** Id auth (sub) dari sesi uji lokal, cookie Supabase, atau Bearer native. */
export async function sessionAuthId(): Promise<string | null> {
  const fromCookie = readE2eSession((await cookies()).get(E2E_SESSION_COOKIE)?.value);
  if (fromCookie) return fromCookie;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id) return user.id;
  const token = extractBearerToken((await headers()).get("authorization"));
  if (!token) return null;
  try {
    const { data, error } = await supabase.auth.getClaims(token);
    if (error) return null;
    return data?.claims?.sub ?? null;
  } catch {
    return null;
  }
}

export const juniorDomainAccess = cache(async (): Promise<JuniorAccess> => {
  const h = await headers();
  if (!juniorHost(h.get("host")) || !juniorDomainEnabled() || h.has("authorization")) return "anonymous";
  const identity = await getSessionIdentity();
  if (!identity) return "anonymous";
  // AAL2 is required for every real founder on this new host. The signed
  // local-only E2E fixture has no real MFA provider and cannot run in prod.
  const mfaRequired = identity.needsTotp || (identity.bacaNeedsTotp && !e2eLocalEnabled());
  try {
    return await resolveJuniorDomainAccess(identity.user, mfaRequired);
  } catch {
    return "class";
  }
});

// Dedicated read-only teacher dashboard accessor. Do not add "teacher" to
// getUser's Junior-host allowlist: learner APIs and founder routes remain closed.
export const getJuniorTeacher = cache(async () => {
  if (await juniorDomainAccess() !== "teacher") return null;
  const identity=await getSessionIdentity();
  if (!identity || identity.user.role!=="GURU" || identity.user.isFounder) return null;
  return {id:identity.user.id,fullName:identity.user.fullName};
});

export const getUser = cache(async () => {
  const h = await headers();
  const identity = await getSessionIdentity();
  if (juniorHost(h.get("host"))) {
    const state = await juniorDomainAccess();
    if (state === "founder" || state === "student") return identity?.user ?? null;
    const path = h.get("x-pathname");
    if (path && !path.startsWith("/api/")) redirect(state === "mfa" ? JUNIOR_MFA : JUNIOR_ACCESS);
    return null;
  }
  if (identity?.needsTotp) {
    const path = (await headers()).get("x-pathname");
    if (path && !path.startsWith("/api/")) redirect("/auth/verifikasi-founder");
    return null;
  }
  return identity?.user ?? null;
});

export async function requireAuth() {
  const user = await getUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireRole(...roles: Role[]) {
  const user = await requireAuth();
  if (!roles.includes(user.role)) {
    throw new Error("Forbidden");
  }
  return user;
}

export async function requireFounder() {
  const user = await requireAuth();
  if (!user.isFounder && user.role !== "ADMIN") {
    throw new Error("Forbidden");
  }
  return user;
}

export function unauthorizedResponse(message = "Unauthorized") {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbiddenResponse(message = "Forbidden") {
  return NextResponse.json({ error: message }, { status: 403 });
}
