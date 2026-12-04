import { redirect, notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isSuperFounder } from "@/lib/auth/super-founder";
import { pilotDiizinkan } from "@/lib/buku/pilot-access";
import { PanelPilot } from "./panel-pilot";
export const dynamic = "force-dynamic";

export default async function Page() {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") notFound();
  const user = await getUser();
  if (!user) redirect("/login?next=%2Fpenerbitan%2Fbatch-cetak");
  if (!pilotDiizinkan(user) || !isSuperFounder(user)) notFound();
  return <PanelPilot />;
}
