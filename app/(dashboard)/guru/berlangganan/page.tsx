"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadMidtransSnap } from "@/lib/midtrans-client";
import { reconcilePayment } from "@/lib/billing/reconcile-client";
import { paymentErrorMessage, PAYMENT_HELP_CODES } from "@/lib/billing/messages";
import CouponInput, { AppliedCoupon } from "@/components/billing/CouponInput";
import PaymentStatusPanel, { PanelView, fetchPaymentView } from "@/components/billing/PaymentStatusPanel";
import PaymentHistory from "@/components/billing/PaymentHistory";
import { PriceSummary, formatTanggal, sisaHari } from "@/components/billing/parts";
import "@/components/billing/billing.css";
import PremiumPeran from "@/components/premium/PremiumPeran";
import { Catatan, PesanGalat, TombolBayar } from "@/components/premium/bagian";
import { buatPenawaran, formatRupiah } from "@/lib/premium/penawaran";

type GuruPlan = "GURU_PRO_MONTHLY" | "GURU_PRO_YEARLY";

// Paket, harga, dan fitur dari lib/premium/penawaran.ts (sumber: plans.ts).
const PENAWARAN = buatPenawaran().guru;
const HARGA = PENAWARAN.kartu.find((k) => k.kind === "premium")!.harga!;
const HARGA_PLAN: Record<GuruPlan, number> = { GURU_PRO_MONTHLY: HARGA.bulanan, GURU_PRO_YEARLY: HARGA.tahunan };
const LABEL_PLAN: Record<GuruPlan, string> = { GURU_PRO_MONTHLY: "Guru Pro Bulanan", GURU_PRO_YEARLY: "Guru Pro Tahunan" };

/** Kode Program Guru Cerdas — hanya untuk paket Bulanan. */
const PROMO_GURU = "bcgurucerdas1000";

interface UserInfo { isPremium: boolean; premiumPlan: string; premiumUntil: string | null }
interface PlanInfo { isTrial: boolean; daysRemaining: number }

export default function BerlanggananPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [plan, setPlan] = useState<GuruPlan>("GURU_PRO_YEARLY");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [planInfo, setPlanInfo] = useState<PlanInfo | null>(null);
  const [userLoading, setUserLoading] = useState(true);
  const [userGalat, setUserGalat] = useState(false);
  const [order, setOrder] = useState<PanelView | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/user/me?fresh=1", { cache: "no-store", headers: { "Cache-Control": "no-cache" } });
      const d = await res.json();
      const next: UserInfo = {
        isPremium: d.isPremium || d.user?.isPremium || false,
        premiumPlan: d.premiumPlan || d.user?.premiumPlan || "FREE",
        premiumUntil: d.premiumUntil || d.user?.premiumUntil || null,
      };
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
    setOrder(view ?? { orderId, status: fallback, kind: "GURU_PRO", planLabel: null, owner: null });
    setHistoryKey((k) => k + 1);
    if (view?.status === "SUCCESS") await refreshUser();
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [refreshUser]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("plan") === "monthly") setPlan("GURU_PRO_MONTHLY");
    const orderId = params.get("order_id");
    refreshUser().finally(() => setUserLoading(false));
    if (orderId) void showOrder(orderId);
    fetch("/api/ai/quota/status")
      .then((r) => r.json())
      .then((d) => d?.plan && setPlanInfo({ isTrial: !!d.isTrial, daysRemaining: d.daysRemaining || 0 }))
      .catch(() => {});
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
        body: JSON.stringify({ planId: plan, ...(coupon ? { couponCode: coupon.kode } : {}) }),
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
  }, [plan, coupon, refreshUser, showOrder]);

  const until = user?.premiumUntil ?? null;
  const daysLeft = sisaHari(until);
  const active = Boolean(user?.isPremium) && (!until || daysLeft > 0);
  const expired = Boolean(until) && daysLeft === 0;
  const price = HARGA_PLAN[plan];
  const total = coupon ? coupon.hargaDiskon : price;
  const tahunan = plan === "GURU_PRO_YEARLY";
  const choose = (id: GuruPlan) => {
    setPlan(id);
    setCoupon(null);
    setError(null);
  };
  // Panel status hanya untuk pesanan yang belum menjadi Pro aktif atau baru lunas.
  const showPanel = order && !(order.status === "REPLACED" && active);

  return (
    <PremiumPeran
      aud="guru"
      p={PENAWARAN}
      judul={active ? "Guru Pro aktif" : "Guru Pro"}
      lencana={
        active ? (
          <>
            <span className="pp-badge pp-badge--pro">Guru Pro</span>
            <span className="pp-badge pp-badge--ok">{until ? "Aktif sampai " + formatTanggal(until, { short: true }) : "Aktif"}</span>
          </>
        ) : expired ? (
          <span className="pp-badge pp-badge--bad">Masa Pro habis</span>
        ) : planInfo?.isTrial ? (
          <span className="pp-badge pp-badge--wait">{"Masa coba · " + planInfo.daysRemaining + " hari lagi"}</span>
        ) : (
          <span className="pp-badge">Paket Gratis</span>
        )
      }
      info={active && until ? <p className="pp-info">{"Tersisa " + daysLeft + " hari. Bayar lagi untuk menambah masa aktif."}</p> : undefined}
      tahunan={tahunan}
      onPeriode={(t) => choose(t ? "GURU_PRO_YEARLY" : "GURU_PRO_MONTHLY")}
      aktif={active}
      memuat={userLoading}
      galat={userGalat}
      onCobaLagi={() => void refreshUser()}
      atas={
        <>
          {notice && <Catatan status>{notice}</Catatan>}
          {showPanel && (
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
          <div className="bp pp-bp pp-kupon">
            {plan === "GURU_PRO_MONTHLY" ? (
              <CouponInput
                planId={plan}
                price={price}
                value={coupon}
                onChange={setCoupon}
                suggestedCode={PROMO_GURU}
                suggestedLabel="Program Guru Cerdas · Rp 1.000"
              />
            ) : (
              <CouponInput planId={plan} price={price} value={coupon} onChange={setCoupon} />
            )}
            {coupon && (
              <PriceSummary
                planName={LABEL_PLAN[plan]}
                price={price}
                promo={{ kode: coupon.kode, hargaDiskon: coupon.hargaDiskon }}
                period={tahunan ? "Aktif 365 hari" : "Aktif 30 hari"}
              />
            )}
          </div>
          {error && (
            <PesanGalat
              pesan={error.message}
              kode={PAYMENT_HELP_CODES.has(error.code) ? error.code : undefined}
              bantuan={PAYMENT_HELP_CODES.has(error.code) ? <> · <a href="/guru/bantuan/pembayaran" className="pp-link">Bantuan pembayaran</a></> : undefined}
            />
          )}
          <TombolBayar onClick={pay} sibuk={loading} mati={userLoading}>
            {loading ? "Membuka pembayaran…" : (active ? "Perpanjang " : "Bayar ") + formatRupiah(total)}
          </TombolBayar>
        </>
      }
      bawah={<div className="bp pp-bp"><PaymentHistory refreshKey={historyKey} onPaid={() => void refreshUser()} /></div>}
      ketentuan={[
        "Sekali bayar, tidak diperpanjang otomatis.",
        "Masa aktif dihitung sejak lunas. Bayar saat Pro aktif akan memperpanjang masa aktif.",
        "Setelah masa aktif habis, akun kembali ke paket Gratis.",
        "Pro belum aktif 5 menit setelah lunas? Tekan Cek lagi di riwayat, lalu hubungi admin lewat bantuan pembayaran.",
      ]}
    />
  );
}
