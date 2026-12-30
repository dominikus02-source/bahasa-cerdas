import "server-only";
import { db } from "@/lib/db";
import { redisStandaloneUrl } from "@/lib/redis-standalone";
import { BACA_STAGE_ORIGIN, isBacaOpaque } from "@/lib/auth/baca-sso-navigation";
import { createBacaBroker } from "./sso-core";
import { bacaRedisStore } from "./sso-store";

export const bacaHeaders = { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
export function bacaJson(body: unknown, status = 200) { return Response.json(body, { status, headers: bacaHeaders }); }
export const bacaDenied = () => bacaJson({ error: "Akses BACA tidak tersedia." }, 403);
export const bacaDisabled = () => bacaJson({ error: "Tidak ditemukan." }, 404);
export const bacaInvalid = () => bacaJson({ error: "Permintaan tidak valid." }, 400);

export function bacaBroker() {
  // This branch cannot enable production SSO. A deployment decision and a
  // separate implementation/review are needed to permit a production callback.
  if (process.env.NODE_ENV !== "production" ||
      process.env.BC_BACA_SSO_MODE !== "staging-only" ||
      process.env.NEXT_PUBLIC_SITE_URL !== BACA_STAGE_ORIGIN ||
      // The existing MFA policy must cover every participating founder.
      process.env.FOUNDER_MFA_PILOT_EMAIL?.trim() ||
      !redisStandaloneUrl()) return null;
  const allow = new Set((process.env.BC_BACA_SSO_FOUNDER_IDS || "").split(",").map(s => s.trim()).filter(id => /^[A-Za-z0-9_-]{1,200}$/.test(id)));
  if (!allow.size) return null;
  return createBacaBroker({
    store: bacaRedisStore,
    async findFounder(id) {
      if (!allow.has(id)) return false;
      const user = await db.user.findUnique({ where: { id }, select: { isFounder: true, email: true, supabaseId: true } });
      return user?.isFounder === true && !!user.supabaseId && !user.email.endsWith("@account.invalid");
    },
  });
}
export function bacaBearer(request: Request): string | null {
  const raw = request.headers.get("authorization");
  const value = raw?.startsWith("Bearer ") ? raw.slice(7) : null;
  return isBacaOpaque(value) ? value : null;
}
export async function bacaBody(request: Request): Promise<unknown> {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || "")) return null;
  // Bound streaming reads; content-length is not trusted.
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > 2048)) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  try {
    let size = 0; const chunks: Uint8Array[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return null; } finally { reader.releaseLock(); }
}
