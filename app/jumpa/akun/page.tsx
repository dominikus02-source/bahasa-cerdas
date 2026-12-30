import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getUser } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/auth/roles";
import { loadJumpaAccountPlan } from "@/lib/jumpa/account-plan";
import { formatWib } from "@/lib/jumpa/schedule";
import { Badge } from "@/components/ui/badge";
import JumpaLogo from "@/components/jumpa/JumpaLogo";
import JumpaThemeToggle from "@/components/jumpa/JumpaThemeToggle";

export const dynamic = "force-dynamic";

/** /jumpa/akun — nama, peran, dan paket akun (Free atau Premium). */
export default async function JumpaAkunPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/jumpa/akun");
  const plan = await loadJumpaAccountPlan(user.id);
  const name = user.nickname || user.fullName || "Pengguna";
  const expires = plan.planExpiresAt ? formatWib(new Date(plan.planExpiresAt)) : null;

  return (
    <main className="jumpa-home mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-5 px-4 pb-10 pt-6 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <p className="jumpa-brand"><JumpaLogo size={22} className="jumpa-logo-sm" />JUMPA</p>
        <div className="flex items-center gap-2">
          <JumpaThemeToggle />
          <Link href="/jumpa" className="ui-btn ui-btn--ghost"><ArrowLeft size={16} /> Kembali</Link>
        </div>
      </header>
      <section className="rounded-bc-card border border-bc-line bg-bc-surface p-5">
        <p className="text-xs font-bold uppercase tracking-[.14em] text-bc-text-3">Akun</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold text-bc-text">{name}</h1>
          <Badge tone={plan.jumpaTier === "PREMIUM" ? "premium" : "neutral"}>{plan.planTrial ? "Premium uji coba" : plan.jumpaTierLabel}</Badge>
        </div>
        <p className="mt-1 text-sm text-bc-text-2">{user.email}</p>
        <p className="mt-1 text-sm text-bc-text-2">{roleLabel(user.role, user.isFounder === true)}</p>
        <dl className="mt-4 grid gap-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-bc-text-2">Paket JUMPA</dt>
            <dd className="font-semibold text-bc-text">{plan.jumpaTierLabel}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-bc-text-2">Berlaku sampai</dt>
            <dd className="font-semibold text-bc-text">{expires ?? (plan.jumpaTier === "PREMIUM" ? "Tanpa tanggal akhir" : "Tidak berlaku")}</dd>
          </div>
        </dl>
        {plan.planTrial && <p className="mt-3 text-sm text-bc-text-2">Ini masa uji coba. Setelah selesai, akun kembali ke Free bila tidak berlangganan.</p>}
      </section>
    </main>
  );
}
