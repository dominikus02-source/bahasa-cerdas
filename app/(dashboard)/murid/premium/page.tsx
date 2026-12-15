"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BarChart3, Brain, Target } from "lucide-react";
import { loadMidtransSnap } from "@/lib/midtrans-client";
import { reconcilePayment } from "@/lib/billing/reconcile-client";
import { paymentErrorMessage, PAYMENT_HELP_CODES } from "@/lib/billing/messages";
import PaymentStatusPanel, { PanelView, fetchPaymentView } from "@/components/billing/PaymentStatusPanel";
import PaymentHistory from "@/components/billing/PaymentHistory";
import { formatTanggal, sisaHari } from "@/components/billing/parts";
import "@/components/billing/billing.css";
import MintaOrangTuaBayar from "@/components/premium/MintaOrangTuaBayar";
import PremiumPeran from "@/components/premium/PremiumPeran";
import { Catatan, PesanGalat, TombolBayar } from "@/components/premium/bagian";
import { buatPenawaran, formatRupiah } from "@/lib/premium/penawaran";

type MuridPlan = "MURID_PREMIUM_MONTHLY" | "MURID_PREMIUM_YEARLY";

// Paket, harga, dan fitur dari lib/premium/penawaran.ts (sumber: plans.ts).
const PENAWARAN = buatPenawaran().murid;
const HARGA = PENAWARAN.kartu.find((k) => k.kind === "premium")!.harga!;
const HARGA_PLAN: Record<MuridPlan, number> = { MURID_PREMIUM_MONTHLY: HARGA.bulanan, MURID_PREMIUM_YEARLY: HARGA.tahunan };

interface UserInfo { isPremium: boolean; premiumUntil: string | null }

export default function MuridPremiumPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [plan, setPlan] = useState<MuridPlan>("MURID_PREMIUM_YEARLY");
  const [user, setUser] = useState<UserInfo | null>(null);
  const [userLoading, setUserLoading] = useState(true);
  const [userGalat, setUserGalat] = useState(false);
  const [order, setOrder] = useState<PanelView | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/user/me?fresh=1", { cache: "no-store", headers: { "Cache-Control": "no-cache" } });
      const d = await res.json();
      const u = d.user || d;
      const next: UserInfo = { isPremium: Boolean(u.isPremium), premiumUntil: u.premiumUntil || null };
      setUser(next);
      setUserGalat(false);
      return next;
    } catch {
      setUserGalat(true);
      return null;
    }
  }, []);

  const showOrder = useCallback(async (orderId: string, fallback: PanelView["status"] = "PENDING") => {
    await reconcilePayment(orderId);
    const view = await fetchPaymentView(orderId);
    setOrder(view ?? { orderId, status: fallback, kind: "MURID_PREMIUM", planLabel: null, owner: null });
    setHistoryKey((k) => k + 1);
    if (view?.status === "SUCCESS") await refreshUser();
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [refreshUser]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order_id");
    if (params.get("plan") === "monthly") setPlan("MURID_PREMIUM_MONTHLY");
    if (params.get("ortu") === "1") requestAnimationFrame(() => document.getElementById("minta-ortu")?.scrollIntoView({ block: "center" }));
    refreshUser().finally(() => setUserLoading(false));
    if (orderId) void showOrder(orderId);
    loadMidtransSnap(process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "").catch(() => {});
  }, [refreshUser, showOrder]);

  const pay = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotice("");
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || result.ok === false) {
        const code = result.error || "CHECKOUT_FAILED";
        setError({ code, message: paymentErrorMessage(code, result.message) });
        return;
      }
      if (result.bypass) {
        setNotice(result.message || "Akun pendiri/admin — Premium aktif tanpa pembayaran.");
        await refreshUser();
        return;
      }
      const orderId: string | null = typeof result.orderId === "string" ? result.orderId : null;
      const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY;
      if (result.token && clientKey && (await loadMidtransSnap(clientKey).catch(() => false)) && window.snap) {
        window.snap.pay(result.token, {
          onSuccess: () => { if (orderId) void showOrder(orderId, "SUCCESS"); },
          onPending: () => { if (orderId) void showOrder(orderId); },
          onError: () => setError({ code: "SNAP_FAILED", message: paymentErrorMessage("SNAP_FAILED") }),
          onClose: () => setHistoryKey((k) => k + 1),
        });
        return;
      }
      if (result.redirectUrl) {
        window.location.href = result.redirectUrl;
        return;
      }
      setError({ code: "SNAP_UNAVAILABLE", message: paymentErrorMessage("SNAP_UNAVAILABLE") });
    } catch {
      setError({ code: "NETWORK", message: paymentErrorMessage("NETWORK") });
    } finally {
      setLoading(false);
    }
  }, [plan, refreshUser, showOrder]);

  const until = user?.premiumUntil ?? null;
  const daysLeft = sisaHari(until);
  const active = Boolean(user?.isPremium) && (!until || daysLeft > 0);
  const tahunan = plan === "MURID_PREMIUM_YEARLY";

  return (
    <PremiumPeran
      aud="murid"
      p={PENAWARAN}
      judul={active ? "Premium aktif" : "Premium murid"}
      lencana={
        active ? (
          <>
            <span className="pp-badge pp-badge--pro">Premium</span>
            <span className="pp-badge pp-badge--ok">{until ? "Sampai " + formatTanggal(until, { short: true }) : "Aktif"}</span>
          </>
        ) : (
          <span className="pp-badge">Paket Gratis</span>
        )
      }
      info={active ? (
        <div className="pp-aksi-cepat">
          <Link href="/murid/belajar" className="pp-btn pp-btn--ghost"><Target size={18} aria-hidden="true" /> Latihan</Link>
          <Link href="/murid/mentor" className="pp-btn pp-btn--ghost"><Brain size={18} aria-hidden="true" /> NARA Mentor</Link>
          <Link href="/murid/progresku" className="pp-btn pp-btn--ghost"><BarChart3 size={18} aria-hidden="true" /> Perkembangan</Link>
        </div>
      ) : undefined}
      tahunan={tahunan}
      onPeriode={(t) => { setPlan(t ? "MURID_PREMIUM_YEARLY" : "MURID_PREMIUM_MONTHLY"); setError(null); }}
      aktif={active}
      memuat={userLoading}
      galat={userGalat}
      onCobaLagi={() => void refreshUser()}
      atas={
        <>
          {active && until && daysLeft <= 7 && <Catatan>{"Tinggal " + daysLeft + " hari. Perpanjang agar belajarmu tidak terputus."}</Catatan>}
          {notice && <Catatan status>{notice}</Catatan>}
          {order && !(order.status === "REPLACED" && active) && (
            <div ref={panelRef} className="bp pp-bp" style={{ scrollMarginTop: 80 }}>
              <PaymentStatusPanel
                key={order.orderId + order.status}
                initial={order}
                loggedIn
                onSettled={() => { void refreshUser(); setHistoryKey((k) => k + 1); }}
              />
            </div>
          )}
        </>
      }
      aksiPremium={
        <>
          {error && <PesanGalat pesan={error.message} kode={PAYMENT_HELP_CODES.has(error.code) ? error.code : undefined} />}
          <TombolBayar onClick={pay} sibuk={loading} mati={userLoading}>
            {loading ? "Membuka pembayaran…" : (active ? "Perpanjang " : "Bayar ") + formatRupiah(HARGA_PLAN[plan])}
          </TombolBayar>
          {!active && (
            <div id="minta-ortu" style={{ scrollMarginTop: 96 }}>
              <MintaOrangTuaBayar planId={plan} harga={formatRupiah(HARGA_PLAN[plan]) + (tahunan ? "/tahun" : "/bulan")} />
            </div>
          )}
        </>
      }
      bawah={<div className="bp pp-bp"><PaymentHistory refreshKey={historyKey} onPaid={() => void refreshUser()} /></div>}
      ketentuan={[
        "Sekali bayar, tanpa perpanjangan otomatis.",
        "Bayar saat Premium aktif menambah masa aktif.",
        "Setelah masa aktif habis, akun kembali ke paket Gratis. Data belajarmu tetap tersimpan.",
      ]}
      catatanBanding="Jalur Cerdas, XP, koin, dan lencana tetap gratis untuk semua."
    />
  );
}
