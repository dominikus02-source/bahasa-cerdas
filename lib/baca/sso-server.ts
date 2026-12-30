import "server-only";
import { db } from "@/lib/db";
import { createHash, randomBytes } from "node:crypto";
import { redisStandaloneUrl, standaloneSecurityCommand } from "@/lib/redis-standalone";
import { BACA_STAGE_ORIGIN, BACA_PROD_ORIGIN, BACA_CALLBACK, BACA_PROD_CALLBACK, isBacaOpaque } from "@/lib/auth/baca-sso-navigation";
import { configuredBacaMode, createBacaBroker } from "./sso-core";
import { bacaRedisStore } from "./sso-store";

export const bacaHeaders = { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
export function bacaJson(body: unknown, status = 200) { return Response.json(body, { status, headers: bacaHeaders }); }
export const bacaDenied = () => bacaJson({ error: "Akses BACA tidak tersedia." }, 403);
export const bacaDisabled = () => bacaJson({ error: "Tidak ditemukan." }, 404);
export const bacaInvalid = () => bacaJson({ error: "Permintaan tidak valid." }, 400);

function bacaMode() { return configuredBacaMode({ NODE_ENV: process.env.NODE_ENV, BC_BACA_SSO_MODE: process.env.BC_BACA_SSO_MODE, NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL }, !!redisStandaloneUrl()); }
const markerKey = (mode: string, id: string) => "bc:baca:sso:" + mode + ":v1:revocation:" + createHash("sha256").update(id).digest("hex");
export async function revokeBacaAccount(id: string) {
  const mode = bacaMode();
  if (!mode || !id) return;
  const result = await standaloneSecurityCommand("SET", markerKey(mode,id), randomBytes(24).toString("base64url"), "EX", "900");
  if (result !== "OK") throw new Error("BACA revocation unavailable");
}
export function bacaBroker() {
  const mode = bacaMode();
  if (!mode) return null;
  const isStage = mode === "staging";
  const allow = new Set((process.env.BC_BACA_SSO_FOUNDER_IDS || "").split(",").map(s => s.trim()).filter(id => /^[A-Za-z0-9_-]{1,200}$/.test(id)));
  if (isStage && !allow.size) return null;
  const broker = createBacaBroker({
    callback: isStage ? BACA_CALLBACK : BACA_PROD_CALLBACK,
    store: bacaRedisStore,
    async revocationVersion(id) {
      const marker = await standaloneSecurityCommand("GET", markerKey(mode,id));
      if (marker !== null && typeof marker !== "string") throw new Error("Invalid BACA revocation marker");
      return marker;
    },
    async findFounder(id) {
      if ((isStage || allow.size > 0) && !allow.has(id)) return false;
      const user = await db.user.findUnique({ where: { id }, select: { isFounder: true, email: true, supabaseId: true } });
      return user?.isFounder === true && !!user.supabaseId && !user.email.endsWith("@account.invalid");
    },
  });
  return { ...broker, origin: isStage ? BACA_STAGE_ORIGIN : BACA_PROD_ORIGIN };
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
