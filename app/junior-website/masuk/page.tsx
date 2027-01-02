import { redirect } from "next/navigation";
import { juniorDomainAccess } from "@/lib/supabase/server";
import { JUNIOR_ACCESS } from "@/lib/arena-junior/domain";
import { landingArtwork } from "../landing-art";
import { JuniorPasswordForm } from "./password-form";
export default async function JuniorLoginPage({ searchParams }: {searchParams: Promise<{periksa?: string}>}) {
  if (await juniorDomainAccess() !== "anonymous") redirect(JUNIOR_ACCESS);
  const art=await landingArtwork();
  return <JuniorPasswordForm periksa={(await searchParams).periksa === "1"} artRoot={art?.root} />;
}
