/**
 * Unduhan JUMPA dari navbar publik.
 * URL APK stabil; versi hanya nama rilis (bukan nomor bangun).
 */

export const JUMPA_APK_URL = "https://unduh.bahasacerdas.com/jumpa/JUMPA.apk";
export const JUMPA_LATEST_URL = "https://unduh.bahasacerdas.com/jumpa/latest.json";
export const JUMPA_WEB_URL = "https://www.bahasacerdas.com/jumpa";
export const JUMPA_APK_NAMA = "JUMPA.apk";
export const PESAN_IZIN_ANDROID = "Jika muncul peringatan, izinkan instal dari browser.";

export type PerangkatUnduh = "android" | "ios" | "lainnya";

export function deteksiPerangkatUnduh(
  ua: string,
  extras?: { platform?: string; maxTouchPoints?: number },
): PerangkatUnduh {
  const s = ua || "";
  if (/Android/i.test(s)) return "android";
  if (/iPhone|iPad|iPod/i.test(s)) return "ios";
  // iPadOS 13+ bisa tampil sebagai Macintosh.
  if (extras?.platform === "MacIntel" && (extras.maxTouchPoints ?? 0) > 1) return "ios";
  return "lainnya";
}

/** Ambil versionName saja. Abaikan versionCode dan field lain. */
export function bacaVersiRilis(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const nama = (data as { versionName?: unknown }).versionName;
  if (typeof nama !== "string") return null;
  const versi = nama.trim();
  if (!/^\d+(?:\.\d+){1,3}$/.test(versi)) return null;
  return versi;
}
