// Client-safe, only the exact BACA SSO authorization continuation may cross MFA.
export const BACA_AUTHORIZE_PATH = "/auth/baca/authorize";
export const BACA_STAGE_ORIGIN = "https://staging.bahasacerdas.com";
export const BACA_CALLBACK = "https://baca-staging.bahasacerdas.com/auth/baca/callback";
export const BACA_PROD_ORIGIN = "https://www.bahasacerdas.com";
export const BACA_PROD_CALLBACK = "https://baca.bahasacerdas.com/auth/baca/callback";
export const allowedBacaCallback = (value: unknown): value is typeof BACA_CALLBACK | typeof BACA_PROD_CALLBACK => value === BACA_CALLBACK || value === BACA_PROD_CALLBACK;
export const BACA_CLIENT_ID = "baca-founder-review";
export const isBacaOpaque = (val: unknown): val is string =>
  typeof val === "string" && /^[A-Za-z0-9_-]{43}$/.test(val);
const names = ["response_type", "client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method"] as const;
export function parseBacaAuthorize(params: URLSearchParams, expectedCallback: string | undefined = BACA_CALLBACK) {
  if (Array.from(params.keys()).length !== names.length || names.some(n => params.getAll(n).length !== 1)) return null;
  const state = params.get("state"), challenge = params.get("code_challenge"), callback = params.get("redirect_uri");
  if (params.get("response_type") !== "code" || params.get("client_id") !== BACA_CLIENT_ID ||
      !allowedBacaCallback(callback) || (expectedCallback !== undefined && callback !== expectedCallback) || params.get("code_challenge_method") !== "S256" ||
      !isBacaOpaque(state) || !isBacaOpaque(challenge)) return null;
  return { state, challenge };
}
export function bacaMfaReturn(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 1024 || !raw.startsWith(BACA_AUTHORIZE_PATH + "?") ||
      raw.includes("#") || raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return null;
  try {
    const u = new URL(raw, BACA_STAGE_ORIGIN);
    const callback = u.searchParams.get("redirect_uri");
    if (u.origin !== BACA_STAGE_ORIGIN || u.pathname !== BACA_AUTHORIZE_PATH || !allowedBacaCallback(callback) || !parseBacaAuthorize(u.searchParams, callback)) return null;
    return u.pathname + "?" + u.searchParams.toString();
  } catch { return null; }
}
export function bacaMfaHref(next: unknown) {
  const continuation = bacaMfaReturn(next);
  return "/auth/verifikasi-founder" + (continuation ? "?next=" + encodeURIComponent(continuation) : "");
}
