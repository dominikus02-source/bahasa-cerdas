import { redirect, notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { pilotDiizinkan } from "@/lib/buku/pilot-access";
import { cariPptPilot } from "@/lib/buku/pilot-ppt";
import { BukuSayaPilot } from "./buku-saya-pilot";
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ ppt?: string | string[] }> }) {
  if (process.env.BC_BUKU_SERIAL_PILOT !== "staging-only") notFound();
  const user = await getUser();
  if (!user) redirect("/login?next=%2Fbuku-saya");
  if (!pilotDiizinkan(user)) notFound();
  const id = (await searchParams).ppt;
  const ppt = user.role === "GURU" && typeof id === "string" ? cariPptPilot(id) : null;
  return <BukuSayaPilot tampilPpt={user.role === "GURU"} tujuan={ppt && typeof id === "string" ? { id, edisi: ppt.edisi, judulBuku: ppt.judulBuku } : null} />;
}
