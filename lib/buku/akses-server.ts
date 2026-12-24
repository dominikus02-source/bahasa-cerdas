import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { loginBukuInteraktif } from "./akses";

export async function wajibAnggotaBuku(kode?: string | null) {
  const user = await getUser();
  if (!user) redirect(loginBukuInteraktif(kode));
  return user;
}
