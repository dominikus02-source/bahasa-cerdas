"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gift, Loader2, Store } from "lucide-react";
import { loadMidtransSnap } from "@/lib/midtrans-client";
import { reconcilePayment } from "@/lib/billing/reconcile-client";
import { paymentErrorMessage, PAYMENT_HELP_CODES } from "@/lib/billing/messages";
import type { UmumTrialView } from "@/lib/umum/trial";
import PaymentStatusPanel, { PanelView, fetchPaymentView } from "@/components/billing/PaymentStatusPanel";
import PaymentHistory from "@/components/billing/PaymentHistory";
import CouponInput, { AppliedCoupon } from "@/components/billing/CouponInput";
import { PriceSummary, formatTanggal, sisaHari } from "@/components/billing/parts";
import "@/components/billing/billing.css";
import PremiumPeran from "@/components/premium/PremiumPeran";
import { Catatan, PesanGalat, TombolBayar } from "@/components/premium/bagian";
import { buatPenawaran, formatRupiah } from "@/lib/premium/penawaran";

export interface UmumPlanView { planId: string; label: string; price: number; durationDays: number }

// Paket, harga, dan fitur dari lib/premium/penawaran.ts (sumber: plans.ts).
// Jual karya akun Umum belum jalan → ditandai "segera", tidak dijual.
const PENAWARAN = buatPenawaran().umum;

export default function UmumPremiumClient({ view, plans }: { view: UmumTrialView; plans: UmumPlanView[] }) {
  const router = useRouter();
  const monthly = plans.find((p) => p.durationDays < 365);
  const yearly = plans.find((p) => p.durationDays >= 365);
  const [plan, setPlan] = useState<string>(yearly?.planId ?? plans[0]?.planId ?? "");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [loading, setLoading] = useState(false);
  const [trialBusy, setTrialBusy] = useState<"claim" | "cancel" | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [order, setOrder] = useState<PanelView | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const showOrder = useCallback(async (orderId: string, fallback: PanelView["status"] = "PENDING") => {
    await reconcilePayment(orderId);
    const v = await fetchPaymentView(orderId);
    setOrder(v ?? { orderId, status: fallback, kind: "UMUM_PREMIUM", planLabel: null, owner: null });
    setHistoryKey((k) => k + 1);
    if (v?.status === "SUCCESS") router.refresh();
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order_id");
    if (params.get("plan") === "monthly" && monthly) setPlan(monthly.planId);
    if (orderId) void showOrder(orderId);
    if (view.enabled) loadMidtransSnap(process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "").catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sekali saat dibuka
  }, [showOrder, view.enabled]);

  const trial = useCallback(async (method: "POST" | "DELETE") => {
    setTrialBusy(method === "POST" ? "claim" : "cancel");
    setError(null);
    setNotice("");
    try {
      const res = await fetch("/api/umum/trial", { method });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.ok === false) {
        const code = d.error || "CHECKOUT_UNKNOWN_ERROR";
        setError({ code, message: paymentErrorMessage(code, d.message) });
        return;
      }
      setConfirmCancel(false);
      setNotice(method === "POST" ? "Uji coba Premium Umum aktif. Selamat mencoba!" : "Uji coba dihentikan. Akunmu kembali ke paket Gratis, tanpa biaya.");
      router.refresh();
    } catch {
      setError({ code: "NETWORK", message: paymentErrorMessage("NETWORK") });
    } finally {
      setTrialBusy(null);
    }
  }, [router]);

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
        const code = result.error || "CHECKOUT_UNKNOWN_ERROR";
        setError({ code, message: paymentErrorMessage(code, result.message) });
        return;
      }
      if (result.bypass) {
        setNotice(result.message || "Akun pendiri/admin — Premium aktif tanpa pembayaran.");
        router.refresh();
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
  }, [plan, coupon, router, showOrder]);

  const current = plans.find((p) => p.planId === plan) ?? plans[0];
  const paidDays = sisaHari(view.paidUntil);
  const trialDays = sisaHari(view.endsAt);
  const state: "paid" | "trial" | "free" = view.paid ? "paid" : view.active ? "trial" : "free";
  const canBuy = view.enabled;
  const tahunan = Boolean(current && current.durationDays >= 365);
  const pilihPeriode = (t: boolean) => {
    const target = t ? yearly : monthly;
    if (!target) return;
    setPlan(target.planId);
    setCoupon(null);
    setError(null);
  };

  return (
    <div data-testid="umum-premium" data-state={state}>
      <PremiumPeran
        aud="umum"
        p={PENAWARAN}
        judul={state === "paid" ? "Premium Umum aktif" : state === "trial" ? "Uji coba Premium Umum" : "Premium Umum"}
        lencana={
          <>
            {state === "paid" && (
              <>
                <span className="pp-badge pp-badge--pro">Premium Umum</span>
                {view.paidUntil && <span className="pp-badge pp-badge--ok">{"Sampai " + formatTanggal(view.paidUntil, { short: true })}</span>}
              </>
            )}
            {state === "trial" && (
              <>
                <span className="pp-badge pp-badge--pro">Uji coba</span>
                {view.endsAt && <span className="pp-badge pp-badge--ok" data-testid="trial-ends">{"Sisa " + trialDays + " hari · sampai " + formatTanggal(view.endsAt, { short: true })}</span>}
              </>
            )}
            {state === "free" && <span className="pp-badge">Paket Gratis</span>}
          </>
        }
        info={state === "paid" && view.paidUntil && paidDays <= 7 ? (
          <p className="pp-info">{"Tinggal " + paidDays + " hari. Setelah itu akunmu kembali ke Gratis, tanpa tagihan otomatis."}</p>
        ) : undefined}
        tahunan={tahunan}
        onPeriode={pilihPeriode}
        aktif={state !== "free"}
        atas={
          <>
            {notice && <Catatan status>{notice}</Catatan>}
            {!view.enabled && state === "free" && (
              <p className="pp-note" role="status" data-testid="premium-closed">Premium Umum segera dibuka. Semua fitur Gratis tetap bisa kamu pakai.</p>
            )}
            {order && (
              <div ref={panelRef} className="bp pp-bp" style={{ scrollMarginTop: 80 }}>
                <PaymentStatusPanel
                  key={order.orderId + order.status}
                  initial={order}
                  loggedIn
                  onSettled={() => { router.refresh(); setHistoryKey((k) => k + 1); }}
                />
              </div>
            )}
            {(view.eligible || state === "trial") && (
              <section className="pp-uji" aria-labelledby="uji-coba" data-testid="trial-card">
                <span className="pp-uji__ikon" aria-hidden="true"><Gift size={22} /></span>
                <div style={{ minWidth: 0 }}>
                  <p className="pp-eyebrow">Uji coba gratis</p>
                  <h2 id="uji-coba" className="pp-h3">{state === "trial" ? "Uji coba sedang berjalan" : "Coba gratis 1 bulan"}</h2>
                  <p className="pp-sub">
                    {state === "trial"
                      ? "Berhenti kapan saja. Saat uji coba selesai, akunmu kembali ke Gratis. Tidak ada tagihan dan tidak berubah jadi langganan."
                      : "Tanpa kartu, tanpa tagihan. Sekali per orang. Setelah 30 hari akunmu kembali ke Gratis dengan sendirinya."}
                  </p>
                  <div className="pp-uji__aksi">
                    {state === "trial" ? (
                      confirmCancel ? (
                        <>
                          <button type="button" className="pp-btn pp-btn--primary" onClick={() => void trial("DELETE")} disabled={trialBusy !== null} data-testid="trial-cancel-confirm">
                            {trialBusy === "cancel" ? <Loader2 size={18} className="pp-spin" aria-hidden="true" /> : null} Ya, hentikan
                          </button>
                          <button type="button" className="pp-btn pp-btn--ghost" onClick={() => setConfirmCancel(false)}>Batal</button>
                        </>
                      ) : (
                        <button type="button" className="pp-btn pp-btn--ghost" onClick={() => setConfirmCancel(true)} data-testid="trial-cancel">Hentikan uji coba</button>
                      )
                    ) : (
                      <button type="button" className="pp-btn pp-btn--primary" onClick={() => void trial("POST")} disabled={trialBusy !== null} data-testid="trial-claim">
                        {trialBusy === "claim" ? <Loader2 size={18} className="pp-spin" aria-hidden="true" /> : <Gift size={18} aria-hidden="true" />}
                        {trialBusy === "claim" ? "Mengaktifkan…" : "Coba gratis 1 bulan"}
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        }
        aksiPremium={
          <>
            {current && canBuy && (
              <div className="bp pp-bp pp-kupon">
                <CouponInput planId={plan} price={current.price} value={coupon} onChange={setCoupon} />
                {coupon && (
                  <PriceSummary
                    planName={current.label}
                    price={current.price}
                    promo={{ kode: coupon.kode, hargaDiskon: coupon.hargaDiskon }}
                    period={"Aktif " + current.durationDays + " hari" + (state === "trial" ? " + sisa uji coba" : "")}
                  />
                )}
              </div>
            )}
            {error && <PesanGalat pesan={error.message} kode={PAYMENT_HELP_CODES.has(error.code) ? error.code : undefined} />}
            <TombolBayar onClick={pay} sibuk={loading} mati={!canBuy || !current}>
              <span data-testid="pay">
                {!canBuy ? "Segera dibuka" : loading ? "Membuka pembayaran…" : "Bayar " + formatRupiah(coupon ? coupon.hargaDiskon : current?.price ?? 0)}
              </span>
            </TombolBayar>
            <p className="pp-small" data-testid="no-autorenew">
              Pembayaran sekali saja lewat Midtrans. <strong>Tidak ada perpanjangan atau tagihan otomatis.</strong> Kamu bisa berhenti kapan saja cukup dengan tidak membayar lagi.{state === "trial" ? " Sisa hari uji coba ditambahkan ke masa aktif." : ""}
            </p>
          </>
        }
        bawah={
          <>
            <section id="jual-karya" className="pp-uji" aria-labelledby="judul-jual" data-testid="jual-karya-hook">
              <span className="pp-uji__ikon" aria-hidden="true"><Store size={22} /></span>
              <div style={{ minWidth: 0 }}>
                <p className="pp-eyebrow">Toko Karya</p>
                <h2 id="judul-jual" className="pp-h3">Jual karya (Premium)</h2>
                <p className="pp-sub">Menjelajah dan membeli karya gratis untuk semua. Menjual karya akan dibuka untuk Premium Umum. Kami sedang menyiapkan pencairan dana dan peninjauan karya.</p>
                <div className="pp-uji__aksi">
                  <Link href="/marketplace" className="pp-btn pp-btn--ghost"><Store size={18} aria-hidden="true" /> Jelajahi Toko Karya</Link>
                </div>
              </div>
            </section>
            <div className="bp pp-bp"><PaymentHistory refreshKey={historyKey} onPaid={() => router.refresh()} /></div>
          </>
        }
        ketentuan={[
          "Sekali bayar lewat Midtrans. Tidak ada perpanjangan otomatis dan kami tidak pernah menagihmu otomatis.",
          "Uji coba gratis 1 bulan hanya sekali per orang, tanpa kartu. Bisa dihentikan kapan saja dan tidak berubah jadi langganan.",
          "Bayar saat uji coba berjalan: sisa hari uji coba ditambahkan ke masa aktif. Bayar saat Premium aktif menambah masa aktif.",
          "Setelah masa aktif habis, akun kembali ke Gratis. Tulisan dan karyamu tetap tersimpan dan bisa dibaca serta diekspor.",
          "Kode promo yang berlaku hanya kode khusus Premium Umum.",
        ]}
        catatanBanding="Fitur bertanda segera terbuka otomatis untuk Premium Umum saat diluncurkan."
      />
    </div>
  );
}
