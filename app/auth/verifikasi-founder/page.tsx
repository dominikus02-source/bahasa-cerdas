import { redirect } from "next/navigation";
import { founderVerificationState } from "@/lib/supabase/server";
import { FounderVerification } from "./verification";

export default async function Page() {
  const state = await founderVerificationState();
  if (state === "anonymous") redirect("/login");
  if (state === "complete") redirect("/admin");
  return <FounderVerification />;
}
