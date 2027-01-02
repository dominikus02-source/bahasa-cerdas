import { getUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { lingkupLaporanAktivasi } from "@/lib/buku/pilot-access";
import { isSuperFounder } from "@/lib/auth/super-founder";
import { getExecutiveCoreSummary } from "@/lib/admin/executive-summary";
import { NalarFounderCard } from "@/components/admin/NalarFounderCard";
import { ExecutiveDashboardView } from "@/components/admin/ExecutiveDashboardView";

export const dynamic = "force-dynamic";

export default async function ExecutiveDashboard() {
  const user = await getUser();
  if (!user || !user.isFounder) redirect("/login");
  try {
    const data = await getExecutiveCoreSummary();
    return <><NalarFounderCard user={user} /><ExecutiveDashboardView data={data} permissions={{ activationReport: Boolean(lingkupLaporanAktivasi(user)), batchPrint: isSuperFounder(user) }} /></>;
  } catch (error) {
    console.error("[Executive summary] Failed:", error);
    return <><NalarFounderCard user={user} /><section className="rounded-2xl border border-bc-line bg-bc-surface p-4 space-y-3">
      <h1 className="text-xl font-bold text-bc-text">Ringkasan Founder</h1>
      <p role="alert" className="text-sm text-bc-text-2">Ringkasan utama belum bisa dimuat. Angka yang tidak tersedia tidak dianggap nol.</p>
      <a href="/admin/executive" className="inline-flex min-h-11 items-center font-semibold text-violet-700 dark:text-violet-300">Muat ulang ringkasan</a>
    </section></>;
  }
}
