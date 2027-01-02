import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isUmum, UMUM_HOME } from "@/lib/auth/roles";
import SuryakertaGame from "@/src/game/suryakerta-petualangan/SuryakertaGame";

/**
 * Pratinjau terpisah dari Pendekar Suryakerta RPG.
 * Tidak terdaftar di katalog gim, tidak memanggil API RPG, dan tidak menulis data produksi.
 */
export default async function SuryakertaPetualanganPage() {
  const user = await getUser();
  if (!user) redirect("/arena/login");
  if (isUmum(user.role)) redirect(UMUM_HOME);
  return <SuryakertaGame />;
}
