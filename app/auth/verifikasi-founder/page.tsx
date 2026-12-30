import { redirect } from "next/navigation";
import { bacaMfaReturn, parseBacaAuthorize } from "@/lib/auth/baca-sso-navigation";
import { bacaFounderVerificationState, founderVerificationState } from "@/lib/supabase/server";
import { bacaBroker } from "@/lib/baca/sso-server";
import { FounderVerification } from "./verification";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const requested = bacaMfaReturn((await searchParams).next);
  const broker = requested ? bacaBroker() : null;
  const next = requested && broker && parseBacaAuthorize(new URL(requested, broker.origin).searchParams, broker.callback) ? requested : null;
  const state = next ? await bacaFounderVerificationState() : await founderVerificationState();
  if (state === "anonymous") redirect(next ? "/login?next=" + encodeURIComponent(next) : "/login");
  if (state === "forbidden") redirect(next || "/admin");
  if (state === "complete") redirect(next || "/admin");
  return <FounderVerification next={next || "/admin"} />;
}
