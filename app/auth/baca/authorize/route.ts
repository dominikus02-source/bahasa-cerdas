import { bacaEmailFounderAuthorization, bacaFounderVerificationState, getUser } from "@/lib/supabase/server";
import { BACA_PROD_CALLBACK, bacaMfaHref, bacaMfaReturn, parseBacaAuthorize } from "@/lib/auth/baca-sso-navigation";
import { bacaBroker, bacaDenied, bacaDisabled, bacaHeaders, bacaInvalid } from "@/lib/baca/sso-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const broker = bacaBroker();
  if (!broker) return bacaDisabled();
  const go = (location: string) => new Response(null, { status: 303, headers: { ...bacaHeaders, Location: new URL(location, broker.origin).toString() } });
  const url = new URL(request.url);
  const values = parseBacaAuthorize(url.searchParams, broker.callback);
  const continuation = bacaMfaReturn(url.pathname + url.search);
  if (!values || !continuation) return bacaInvalid();
  // Browser entry only, no bearer identity accepted on this endpoint.
  if (request.headers.has("authorization")) return bacaDenied();
  try {
    // The founder-approved BACA production reader accepts the verified BC
    // email login, without requiring a separate TOTP enrollment. Staging
    // and every non-BACA founder route retain their existing MFA policy.
    if (broker.callback === BACA_PROD_CALLBACK) {
      const scoped = await bacaEmailFounderAuthorization();
      if (scoped.state === "anonymous") return go("/login?next=" + encodeURIComponent(continuation));
      if (scoped.state !== "complete" || !scoped.user) return bacaDenied();
      const location = await broker.issue(scoped.user, values.state, values.challenge);
      return location ? go(location) : bacaDenied();
    }
    const state = await bacaFounderVerificationState();
    if (state === "anonymous") return go("/login?next=" + encodeURIComponent(continuation));
    if (state === "required") return go(bacaMfaHref(continuation));
    if (state === "forbidden") return bacaDenied();
    const user = await getUser();
    if (user?.isFounder !== true) return bacaDenied();
    const location = await broker.issue(user, values.state, values.challenge);
    return location ? go(location) : bacaDenied();
  } catch { return bacaDenied(); }
}
