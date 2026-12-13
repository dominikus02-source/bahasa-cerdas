import { getUser } from "@/lib/supabase/server";
import { isSuperFounder } from "@/lib/auth/super-founder";
import { resolvePublicAuthOrigin } from "@/lib/auth/public-origin";

/** Configured only on a separate staging instance. No actual billing entitlement is written. */
export function pilotDiizinkan(user: { id: string } | null) {
  return process.env.BC_BUKU_SERIAL_PILOT === "staging-only" && !!user &&
    (process.env.BC_BUKU_PILOT_USER_IDS ?? "").split(",").map(s=>s.trim()).filter(Boolean).includes(user.id);
}

export function bolehLihatAktivasiPilot(user: { id: string; isFounder?: boolean | null } | null) {
  return user?.isFounder === true && pilotDiizinkan(user);
}

/** getUser verifies the session, including any required founder MFA, before this check. */
export function lingkupLaporanAktivasi(user: { id: string; isFounder?: boolean | null } | null): "pilot" | "produksi" | null {
  if (user?.isFounder !== true) return null;
  if (process.env.BC_BUKU_SERIAL_PILOT === "staging-only") {
    return bolehLihatAktivasiPilot(user) ? "pilot" : null;
  }
  return "produksi";
}

export async function aksesPilot(request?: Request, admin = false) {
  const user = await getUser();
  if (!user || !pilotDiizinkan(user) || (admin && !isSuperFounder(user))) return null;
  if (request?.method === "POST") {
    const origin = resolvePublicAuthOrigin({ requestUrl: new URL(request.url), siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
      isProduction: process.env.NODE_ENV === "production" });
    if (request.headers.get("origin") !== origin || request.headers.get("x-bc-serial-action") !== "konfirmasi") return null;
  }
  return user;
}
