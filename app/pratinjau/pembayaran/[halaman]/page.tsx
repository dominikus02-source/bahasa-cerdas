import { notFound } from "next/navigation";
import BerlanggananPage from "@/app/(dashboard)/guru/berlangganan/page";
import MuridPremiumPage from "@/app/(dashboard)/murid/premium/page";
import UmumPremiumClient from "@/components/umum/UmumPremiumClient";
import { MuridShellFrame } from "@/components/shell/MuridShellFrame";
import { levelFromXp } from "@/lib/gamification/levels";
import { rankFromLevel } from "@/lib/gamification/ranks";
import { getUmumPlans } from "@/lib/billing/plans";
import CheckoutPage from "@/app/checkout/page";
import OrdersPage from "@/app/orders/page";
import PaymentFinishView from "@/components/billing/PaymentFinishView";
import type { PanelView } from "@/components/billing/PaymentStatusPanel";

export const dynamic = "force-dynamic";

/**
 * Pratinjau halaman transaksi dengan data contoh, untuk tangkapan layar
 * lokal. Hanya aktif bila BC_UI_PREVIEW=1 (tidak pernah di produksi).
 */
export default async function Preview({ params, searchParams }: { params: Promise<{ halaman: string }>; searchParams: Promise<Record<string, string>> }) {
  if (process.env.BC_UI_PREVIEW !== "1") notFound();
  const { halaman } = await params;
  const sp = await searchParams;
  const wrap = (n: React.ReactNode) => <div style={{ minHeight: "100vh", background: "var(--clr-bg)", padding: "24px 16px" }}>{n}</div>;
  switch (halaman) {
    case "guru-berlangganan": return wrap(<BerlanggananPage />);
    case "murid-premium": return wrap(<MuridPremiumPage />);
    case "murid-premium-shell":
      return (
        <MuridShellFrame user={{ fullName: "Dimas Pratama", avatar: null, role: "MURID", isFounder: false }} rank={rankFromLevel(levelFromXp(1800))}>
          <MuridPremiumPage />
        </MuridShellFrame>
      );
    case "umum-premium": {
      const plans = getUmumPlans().map((p) => ({ planId: p.planId, label: p.label, price: p.price, durationDays: p.durationDays }));
      const akhir = new Date(Date.now() + 20 * 864e5).toISOString();
      const fx: Record<string, { enabled: boolean; eligible: boolean; active: boolean; used: boolean; endsAt: string | null; paid: boolean; paidUntil: string | null }> = {
        gratis: { enabled: true, eligible: true, active: false, used: false, endsAt: null, paid: false, paidUntil: null },
        tutup: { enabled: false, eligible: false, active: false, used: false, endsAt: null, paid: false, paidUntil: null },
        coba: { enabled: true, eligible: false, active: true, used: true, endsAt: akhir, paid: false, paidUntil: null },
        aktif: { enabled: true, eligible: false, active: false, used: true, endsAt: null, paid: true, paidUntil: akhir },
      };
      return wrap(<UmumPremiumClient view={fx[sp.s || "gratis"] || fx.gratis} plans={plans} />);
    }
    case "checkout": return <CheckoutPage />;
    case "pesanan": return <OrdersPage />;
    case "bayar-selesai": {
      const orderId = sp.order_id || "PM-E68Z5G-cmqxh3uo";
      const owner = { amount: 1000, hargaAsli: 49000, kuponKode: "BCGURUCERDAS1000", premiumUntil: new Date(Date.now() + 30 * 864e5).toISOString(), isPremium: true };
      const base: PanelView = { orderId, status: "SUCCESS", kind: "GURU_PRO", planLabel: "Guru Pro Bulanan", owner };
      const fx: Record<string, [PanelView, boolean]> = {
        sukses: [base, true],
        menunggu: [{ ...base, status: "PENDING", owner: { ...owner, isPremium: false, premiumUntil: null } }, true],
        keluar: [{ ...base, owner: null }, false],
        diganti: [{ ...base, status: "REPLACED" }, true],
        gagal: [{ ...base, status: "EXPIRED" }, true],
      };
      const [view, loggedIn] = fx[sp.fx || "sukses"] || fx.sukses;
      return <PaymentFinishView view={view} loggedIn={loggedIn} />;
    }
    default: notFound();
  }
}
