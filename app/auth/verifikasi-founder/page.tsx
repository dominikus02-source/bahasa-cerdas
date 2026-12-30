import { redirect } from "next/navigation";
import { bacaMfaReturn } from "@/lib/auth/baca-sso-navigation";
import { founderVerificationState } from "@/lib/supabase/server";
import { FounderVerification } from "./verification";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = bacaMfaReturn((await searchParams).next);
  const state = await founderVerificationState();
  if (state === "anonymous") redirect(next ? "/login?next=" + encodeURIComponent(next) : "/login");
  if (state === "complete") redirect(next || "/admin");
  return <FounderVerification next={next || "/admin"} />;
}
