import { isSafeNext } from "@/lib/auth/redirect";

export const GUEST_LEARNING_PATH = "/belajar-dulu";

// This is navigation context only. It grants no account/session access.
export function guestLearningHref(
  next?: string,
  mobile = false,
  pending = false,
): string {
  const params = new URLSearchParams();
  if (pending) params.set("cek_email", "1");
  if (mobile) params.set("bc_app", "1");
  const safe = safeLearningReturn(next);
  if (safe) params.set("next", safe);
  return params.size ? `${GUEST_LEARNING_PATH}?${params}` : GUEST_LEARNING_PATH;
}

export function guestLearningLoginHref(next?: string, mobile = false): string {
  const params = new URLSearchParams();
  if (mobile) params.set("bc_app", "1");
  const safe = safeLearningReturn(next);
  if (safe) params.set("next", safe);
  return params.size ? `/login?${params}` : "/login";
}

function safeLearningReturn(next?: string) {
  if (!next || next.length > 1024 || !isSafeNext(next) || next === "/") return "";
  const base = next.split(/[?#]/, 1)[0];
  return base === GUEST_LEARNING_PATH || base.startsWith(GUEST_LEARNING_PATH + "/") ? "" : next;
}
