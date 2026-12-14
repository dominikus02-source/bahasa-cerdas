import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isSuperFounder } from "@/lib/auth/super-founder";
import { GeneratorSerial } from "./generator-serial";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!isSuperFounder(await getUser())) redirect("/admin");
  return <GeneratorSerial />;
}
