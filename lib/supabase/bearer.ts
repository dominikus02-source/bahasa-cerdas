/**
 * Ekstraksi token Bearer untuk klien native (JUMPA Flutter dan aplikasi
 * mandiri berikutnya). Fungsi murni — tanpa I/O, tanpa verifikasi JWT.
 *
 * Verifikasi tanda tangan tetap di `getClaims(token)` pada
 * `lib/supabase/server.ts` (JWKS lokal, pola yang sama dengan sesi cookie).
 */

const MAX_BEARER_LENGTH = 8192;
const JWT_SEGMENT = /^[A-Za-z0-9_-]+$/;

/** True bila nilai tampak seperti JWT compact (tiga segmen base64url). */
export function isCompactJwt(token: string): boolean {
  if (!token || token.length > MAX_BEARER_LENGTH) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  return parts.every((part) => part.length > 0 && JWT_SEGMENT.test(part));
}

/**
 * Ambil JWT dari header `Authorization`. Mengembalikan null bila header
 * kosong, skema bukan Bearer, atau token bukan JWT compact.
 */
export function extractBearerToken(authorization: string | null | undefined): string | null {
  if (!authorization) return null;
  const trimmed = authorization.trim();
  const match = /^Bearer\s+(\S+)$/i.exec(trimmed);
  if (!match) return null;
  const token = match[1];
  return isCompactJwt(token) ? token : null;
}

export type ClaimsLookup =
  | { source: "cookie" }
  | { source: "bearer"; token: string }
  | { source: "none" };

/**
 * Cookie yang sudah menghasilkan `sub` selalu menang. Bearer hanya dipakai
 * bila sesi cookie tidak ada (klien native) atau cookie tidak menghasilkan
 * identitas.
 */
export function resolveClaimsLookup(
  cookieSub: string | null | undefined,
  authorization: string | null | undefined,
): ClaimsLookup {
  if (cookieSub) return { source: "cookie" };
  const token = extractBearerToken(authorization);
  if (token) return { source: "bearer", token };
  return { source: "none" };
}
