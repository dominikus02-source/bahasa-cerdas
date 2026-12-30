import { founderVerificationState, getUser } from "@/lib/supabase/server";
import { BACA_STAGE_ORIGIN, bacaMfaHref, bacaMfaReturn, parseBacaAuthorize } from "@/lib/auth/baca-sso-navigation";
import { bacaBroker, bacaDenied, bacaDisabled, bacaHeaders, bacaInvalid } from "@/lib/baca/sso-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const go = (location: string) => new Response(null, { status: 303, headers: { ...bacaHeaders, Location: new URL(location, BACA_STAGE_ORIGIN).toString() } });
export async function GET(request: Request) {
  const broker = bacaBroker();
  if (!broker) return bacaDisabled();
  const url = new URL(request.url);
  const values = parseBacaAuthorize(url.searchParams);
  const continuation = bacaMfaReturn(url.pathname + url.search);
  if (!values || !continuation) return bacaInvalid();
  // Browser entry only, no bearer identity accepted on this endpoint.
  if (request.headers.has("authorization")) return bacaDenied();
  try {
    const state = await founderVerificationState();
    if (state === "anonymous") return go("/login?next=" + encodeURIComponent(continuation));
    if (state === "required") return go(bacaMfaHref(continuation));
    const user = await getUser();
    if (user?.isFounder !== true) return bacaDenied();
    const location = await broker.issue(user, values.state, values.challenge);
    return location ? go(location) : bacaDenied();
  } catch { return bacaDenied(); }
}
