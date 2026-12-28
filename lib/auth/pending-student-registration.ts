import { isSafeNext } from "@/lib/auth/redirect";

/** Only the fresh server session can identify an unprovisioned pending account.
 * Its saved intent is a presentation preference, not evidence of age, role,
 * consent or permission to access any application data.
 */
export async function hasPendingStudentRegistration(fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetcher("/api/auth/complete-role", {
      cache: "no-store", credentials: "same-origin", signal,
    });
    if (!response.ok || signal?.aborted) return false;
    const status = await response.json();
    return !signal?.aborted && status.session === true
      && status.provisioned === false && status.pendingStudent === true
      && typeof status.reference === "string";
  } catch {
    return false;
  }
}

export function pendingStudentRoleHref(next?: string, mobile = false): string {
  const params = new URLSearchParams();
  if (next && next !== "/" && isSafeNext(next)
    && !/^\/(?:arena\/|auth\/)?(?:login|register|arena-login|pilih-peran)(?:[/?#]|$)/.test(next)) params.set("next", next);
  if (mobile) params.set("bc_app", "1");
  const query = params.toString();
  return "/auth/pilih-peran" + (query ? "?" + query : "");
}
