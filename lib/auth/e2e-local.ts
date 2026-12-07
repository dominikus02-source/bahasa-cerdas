/**
 * Sesi masuk hanya untuk uji lokal.
 * Tidak pernah aktif di produksi, dan hanya bila basis data menunjuk localhost.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const E2E_SESSION_COOKIE = "bc-e2e-session";
const EMAIL_AKHIR = "@e2e.bahasacerdas.local";

export function e2eLocalEnabled(): boolean {
  if (process.env.E2E_LOCAL_AUTH !== "1") return false;
  if (process.env.NODE_ENV === "production") return false;
  const secret = process.env.E2E_LOCAL_AUTH_SECRET ?? "";
  if (secret.length < 24) return false;
  let host = "";
  try {
    host = new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    return false;
  }
  return host === "localhost" || host === "127.0.0.1";
}

export function e2eEmailDiizinkan(email: string): boolean {
  return email.trim().toLowerCase().endsWith(EMAIL_AKHIR);
}

export function signE2eSession(sub: string): string {
  const body = Buffer.from(JSON.stringify({ sub, exp: Date.now() + 2 * 60 * 60 * 1000 })).toString("base64url");
  const sig = createHmac("sha256", process.env.E2E_LOCAL_AUTH_SECRET ?? "").update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readE2eSession(token: string | undefined | null): string | null {
  if (!e2eLocalEnabled() || !token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", process.env.E2E_LOCAL_AUTH_SECRET ?? "").update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { sub?: string; exp?: number };
    if (!parsed.sub?.startsWith("e2e-local-") || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}
