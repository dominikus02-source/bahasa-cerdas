import { redirect } from "next/navigation";
import { BACA_PROD_CALLBACK, bacaMfaReturn, parseBacaAuthorize } from "@/lib/auth/baca-sso-navigation";
import { bacaFounderVerificationState, founderVerificationState } from "@/lib/supabase/server";
import { bacaBroker } from "@/lib/baca/sso-server";
import { FounderVerification } from "./verification";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const requested = bacaMfaReturn((await searchParams).next);
  const broker = requested ? bacaBroker() : null;
  const next = requested && broker && parseBacaAuthorize(new URL(requested, broker.origin).searchParams, broker.callback) ? requested : null;
  // Login may still send a global MFA-required account here. Only a validated
  // BACA-specific production continuation may bypass this enrollment screen;
  // the BACA authorize route performs its own verified email/role check.
  if (next && broker?.callback === BACA_PROD_CALLBACK) redirect(next);
  const state = next ? await bacaFounderVerificationState() : await founderVerificationState();
  if (state === "anonymous") redirect(next ? "/login?next=" + encodeURIComponent(next) : "/login");
  if (state === "forbidden") redirect(next || "/admin");
  if (state === "complete") redirect(next || "/admin");
  return <FounderVerification next={next || "/admin"} />;
}
