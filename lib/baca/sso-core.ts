import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { BACA_CALLBACK, BACA_PROD_CALLBACK, BACA_CLIENT_ID, allowedBacaCallback, isBacaOpaque } from "../auth/baca-sso-navigation";
export function configuredBacaMode(env: { NODE_ENV?: string; BC_BACA_SSO_MODE?: string; NEXT_PUBLIC_SITE_URL?: string }, redisAvailable: boolean) {
  if (env.NODE_ENV !== "production" || !redisAvailable) return null;
  if (env.BC_BACA_SSO_MODE === "staging-only" && env.NEXT_PUBLIC_SITE_URL === "https://staging.bahasacerdas.com") return "staging";
  if (env.BC_BACA_SSO_MODE === "founder-review" && env.NEXT_PUBLIC_SITE_URL === "https://www.bahasacerdas.com") return "founder-review";
  return null;
}
export const BACA_CODE_TTL = 60;
export const BACA_TOKEN_TTL = 600;
const random = () => randomBytes(32).toString("base64url");
const hash = (val: string) => createHash("sha256").update(val).digest("base64url");
const eq = (a: unknown, b: unknown) => isBacaOpaque(a) && isBacaOpaque(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const validId = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= 200;
export type BacaIdentity = { id: string; isFounder: boolean };
export type BacaStore = {
  put: (key: string, value: string, ttl: number) => Promise<boolean>;
  take: (key: string) => Promise<string | null>;
  get: (key: string) => Promise<string | null>;
  del: (key: string) => Promise<void>;
};
type Stored = { hash: string; id: string; challenge?: string; scope: string; callback: string; expires: number; revocationVersion?: string | null };
const decode = (raw: string | null): Stored | null => {
  if (!raw || raw.length > 2048) return null;
  try { const v = JSON.parse(raw); return v && typeof v === "object" ? v : null; } catch { return null; }
};
export function createBacaBroker({ store, findFounder, now = Date.now, callback = BACA_CALLBACK, revocationVersion = async () => null }: {
  store: BacaStore; findFounder: (id: string) => Promise<boolean>; now?: () => number; callback?: string; revocationVersion?: (id: string) => Promise<string | null>;
}) {
  if (!allowedBacaCallback(callback)) throw new Error("Unrecognized BACA callback");
  const namespace = callback === BACA_PROD_CALLBACK ? "founder-review" : "staging";
  const key = (kind: "code" | "session", digest: string) => "bc:baca:sso:" + namespace + ":v1:" + kind + ":" + digest;
  const verified = async (id: unknown): Promise<boolean> => validId(id) && await findFounder(id) === true;
  const matching = (rec: Stored | null, digest: string): rec is Stored => !!rec && eq(rec.hash, digest) &&
    validId(rec.id) && rec.callback === callback && rec.scope === BACA_CLIENT_ID &&
    Number.isFinite(rec.expires) && rec.expires > now();
  return {
    callback,
    async issue(identity: BacaIdentity | null, state: string, challenge: string) {
      if (identity?.isFounder !== true || !isBacaOpaque(state) || !isBacaOpaque(challenge)) return null;
      try {
        if (!await verified(identity.id)) return null;
        const version = await revocationVersion(identity.id);
        const code = random(), digest = hash(code);
        const record: Stored = { hash: digest, id: identity.id, callback, challenge, scope: BACA_CLIENT_ID, expires: now() + BACA_CODE_TTL * 1000, revocationVersion: version };
        if (!await store.put(key("code", digest), JSON.stringify(record), BACA_CODE_TTL)) return null;
        const url = new URL(callback);
        url.search = new URLSearchParams({ code, state }).toString();
        return url.toString();
      } catch { return null; }
    },
    async exchange(body: unknown) {
      if (!body || typeof body !== "object" || Array.isArray(body)) return null;
      const b = body as Record<string, unknown>;
      if (Object.keys(b).length !== 4 || b.client_id !== BACA_CLIENT_ID || b.redirect_uri !== callback ||
          !isBacaOpaque(b.code) || !isBacaOpaque(b.code_verifier)) return null;
      try {
        const digest = hash(b.code);
        // Consume atomically even when PKCE does not match. Never reuse a code.
        const rec = decode(await store.take(key("code", digest)));
        if (!matching(rec, digest) || !eq(rec.challenge, hash(b.code_verifier)) || !await verified(rec.id) || rec.revocationVersion !== await revocationVersion(rec.id)) return null;
        const token = random(), sessionDigest = hash(token);
        const session: Stored = { hash: sessionDigest, id: rec.id, callback, scope: BACA_CLIENT_ID, expires: now() + BACA_TOKEN_TTL * 1000, revocationVersion: rec.revocationVersion };
        if (!await store.put(key("session", sessionDigest), JSON.stringify(session), BACA_TOKEN_TTL)) return null;
        return { access_token: token, token_type: "Bearer", scope: BACA_CLIENT_ID, expires_in: BACA_TOKEN_TTL };
      } catch { return null; }
    },
    async introspect(token: unknown) {
      if (!isBacaOpaque(token)) return null;
      try {
        const digest = hash(token), sessionKey = key("session", digest);
        const rec = decode(await store.get(sessionKey));
        if (!matching(rec, digest) || !await verified(rec.id) || rec.revocationVersion !== await revocationVersion(rec.id)) {
          await store.del(sessionKey);
          return null;
        }
        return { id: rec.id, isFounder: true, scope: BACA_CLIENT_ID };
      } catch { return null; }
    },
    async revoke(token: unknown) {
      if (!isBacaOpaque(token)) return false;
      try { await store.del(key("session", hash(token))); return true; } catch { return false; }
    },
  };
}

// Production BACA uses only the actual authenticated, email-confirmed BC account
// and a currently assigned founder role. No email address typed by a visitor,
// test identity, unconfirmed account, or ordinary admin can issue BACA access.
export function bacaEmailFounderMatches(auth: { id?: string; email?: string; email_confirmed_at?: string } | null,
  account: { id?: string; supabaseId?: string | null; email?: string; isFounder?: boolean } | null) {
  const authEmail = auth?.email?.trim().toLowerCase();
  const dbEmail = account?.email?.trim().toLowerCase();
  return !!auth?.id && !!authEmail && !!auth.email_confirmed_at &&
    !!account?.id && account.supabaseId === auth.id && account.isFounder === true &&
    authEmail === dbEmail && !authEmail.endsWith("@account.invalid");
}
