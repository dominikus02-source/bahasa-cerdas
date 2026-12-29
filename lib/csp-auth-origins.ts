/**
 * Origin auth / Supabase self-hosted untuk CSP connect-src.
 *
 * Browser memanggil NEXT_PUBLIC_SUPABASE_URL (login, daftar, refresh token,
 * storage, realtime). Host cloud `*.supabase.co` sudah diizinkan terpisah;
 * host self-hosted (produksi dan staging) harus ikut URL yang dikonfigurasi,
 * bukan satu hostname yang di-hardcode.
 *
 * Mengembalikan pasangan https+wss (atau http+ws untuk URL lokal).
 * URL tidak valid diabaikan.
 */

const AUTH_URL_ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_AUTH_URL",
] as const;

function originsFromAuthUrl(raw: string | undefined | null): string[] {
  const value = raw?.trim();
  if (!value) return [];
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return [];
    const wsProtocol = url.protocol === "https:" ? "wss:" : "ws:";
    return [`${url.protocol}//${url.host}`, `${wsProtocol}//${url.host}`];
  } catch {
    return [];
  }
}

export function supabaseCspConnectOrigins(
  urls: Array<string | undefined | null> = AUTH_URL_ENV_KEYS.map((key) => process.env[key]),
): string[] {
  const seen = new Set<string>();
  const origins: string[] = [];
  for (const url of urls) {
    for (const origin of originsFromAuthUrl(url)) {
      if (seen.has(origin)) continue;
      seen.add(origin);
      origins.push(origin);
    }
  }
  return origins;
}
