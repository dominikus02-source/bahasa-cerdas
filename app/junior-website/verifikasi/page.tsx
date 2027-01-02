import { redirect } from "next/navigation";
import { juniorDomainAccess } from "@/lib/supabase/server";
import { JUNIOR_ACCESS, JUNIOR_LOGIN } from "@/lib/arena-junior/domain";
import { JuniorLogout } from "../akses/logout";
import { FounderVerification } from "@/app/auth/verifikasi-founder/verification";

export default async function JuniorMfaPage() {
  const access = await juniorDomainAccess();
  if (access === "anonymous") redirect(JUNIOR_LOGIN);
  if (access !== "mfa") redirect(JUNIOR_ACCESS);
  return <><FounderVerification next={JUNIOR_ACCESS} /><div className="mx-auto max-w-md px-4 pb-6"><JuniorLogout /></div></>;
}
