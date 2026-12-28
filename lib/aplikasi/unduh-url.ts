/**
 * URL unduhan aplikasi mandiri. Hanya https atau path relatif situs sendiri.
 * Nilai env yang tidak aman diabaikan agar tombol jatuh ke status "belum siap".
 */

export function bacaUrlUnduhanPublik(raw: string | undefined | null): string | null {
  const value = raw?.trim();
  if (!value) return null;

  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) {
    if (value.includes("://") || value.includes("..")) return null;
    return value;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function jumpaApkUrl(): string | null {
  return bacaUrlUnduhanPublik(process.env.NEXT_PUBLIC_JUMPA_APK_URL);
}

export function jumpaIosUrl(): string | null {
  return bacaUrlUnduhanPublik(process.env.NEXT_PUBLIC_JUMPA_IOS_URL);
}
