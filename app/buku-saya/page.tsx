import { redirect, notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { pilotDiizinkan } from "@/lib/buku/pilot-access";
import { BukuSayaPilot } from "./buku-saya-pilot";
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ lanjut?: string }> }) {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") notFound();
  const user = await getUser();
  if (!user) redirect("/login?next=%2Fbuku-saya");
  if (!pilotDiizinkan(user)) notFound();
  return <BukuSayaPilot tampilPpt={user.role === "GURU"} lanjutPpt={(await searchParams).lanjut === "ppt"} />;
}
