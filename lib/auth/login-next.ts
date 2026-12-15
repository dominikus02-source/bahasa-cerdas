import { isSafeNext } from "@/lib/auth/redirect";

/**
 * URL /login yang membawa jalur kembali yang AMAN (same-origin, divalidasi
 * isSafeNext). Dipakai gerbang layout agar pengguna kembali ke halaman
 * asalnya (mis. /murid/premium) setelah masuk. Tidak mengubah logika login:
 * /login sudah menghormati ?next= lewat resolvePostAuthDestinationForUser.
 */
export function loginUrlWithNext(path: string | null | undefined, loginPath = "/login"): string {
  if (!path || path === "/" || !isSafeNext(path)) return loginPath;
  return loginPath + "?next=" + encodeURIComponent(path);
}
