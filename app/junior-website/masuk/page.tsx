import { redirect } from "next/navigation";
import { juniorDomainAccess } from "@/lib/supabase/server";
import { JUNIOR_ACCESS } from "@/lib/arena-junior/domain";
import { JuniorPasswordForm } from "./password-form";
export default async function JuniorLoginPage({ searchParams }: {searchParams: Promise<{periksa?: string}>}) {
  if (await juniorDomainAccess() !== "anonymous") redirect(JUNIOR_ACCESS);
  return <JuniorPasswordForm periksa={(await searchParams).periksa === "1"} />;
}
