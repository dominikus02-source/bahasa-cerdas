"use client";

import type { AdminMenuPermissions } from "@/lib/admin/menu";
import { NO_BOOK_ACCESS } from "@/lib/admin/menu";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ExecutiveCoreSummary, ExecutiveLegacyDetails } from "@/lib/admin/executive-summary";
import { Activity, ArrowRight, BookOpen, Crown, Database, FileText, ShieldAlert, ShieldCheck, Users, Wallet, BarChart3 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PaymentHealthAlert } from "@/components/admin/PaymentHealthAlert";
import { LivePulseCard } from "@/components/admin/LivePulseCard";
import { createExecutivePaymentCheck, INITIAL_PAYMENT_CHECK, type PaymentCheckState } from "@/lib/admin/executive-payment-state";

const panel = "min-w-0 rounded-bc-hero border border-bc-line bg-bc-surface";
const number = (v: number) => v.toLocaleString("id-ID");
const rupiah = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);

function Metric({ label, value, description, href, icon: Icon, alert = false }: {
  label: string; value: number | null; description: string; href: string; icon: LucideIcon; alert?: boolean;
}) {
  return <Link data-admin-kpi={label} href={href}
    className="min-w-0 min-h-[84px] rounded-bc-tile border border-bc-line bg-bc-surface px-2.5 py-2 sm:px-3 hover:border-bc-violet focus-visible:ring-2 focus-visible:ring-bc-focus">
    <div className="flex min-w-0 items-center justify-between gap-1.5">
      <p className="min-w-0 text-xs font-semibold leading-tight text-bc-text-2">{label}</p>
      <Icon aria-hidden="true" className={"h-4 w-4 shrink-0 " + (alert ? "text-bc-danger" : "text-bc-violet")} />
    </div>
    <p className="mt-1 text-2xl font-extrabold leading-none tabular-nums break-words text-bc-text">{value === null ? "—" : number(value)}</p>
    <p className="mt-1 text-[11px] leading-tight text-bc-text-2">{description}</p>
  </Link>;
}

function Action({ title, text, href, icon: Icon }: { title: string; text: string; href: string; icon: LucideIcon }) {
  return <Link data-admin-action href={href}
    className="flex min-h-[52px] min-w-0 items-center gap-2.5 rounded-bc-ctl px-2 py-1.5 hover:bg-bc-surface-2 focus-visible:ring-2 focus-visible:ring-bc-focus">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-bc-sm bg-bc-violet-soft text-bc-violet">
      <Icon className="w-4 h-4" aria-hidden="true" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="font-semibold text-sm text-bc-text leading-tight">{title}</p>
      <p className="text-xs text-bc-text-2 leading-snug mt-0.5">{text}</p>
    </div>
    <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-bc-text-2" />
  </Link>;
}

function Row({ label, value }: { label: string; value: string | number }) {
  return <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b last:border-0 border-slate-100 dark:border-slate-700 py-2 text-sm">
    <dt className="text-bc-text-2">{label}</dt><dd className="font-semibold text-bc-text tabular-nums break-words">{value}</dd>
  </div>;
}

function DeferredReport<T>({ kind, children }: { kind: "legacy"; children: (data: T) => ReactNode }) {
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ready"; data: T }>({ status: "loading" });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    // React's development remount runs cleanup before the next setup.
    // Defer dispatch one tick so a cancelled mount/rapid close never sends
    // a redundant request. Once dispatched, abort and ignore stale results.
    const timer = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      fetch("/api/admin/executive-details?kind=" + kind, { signal: controller.signal, cache: "no-store" })
        .then(async response => {
          if (!response.ok) throw new Error("Rincian tidak tersedia");
          const json = await response.json();
          if (!json.data) throw new Error("Rincian tidak tersedia");
          if (!controller.signal.aborted) setState({ status: "ready", data: json.data as T });
        })
        .catch(() => { if (!controller.signal.aborted) setState({ status: "error" }); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [kind, attempt]);

  if (state.status === "loading") return <p role="status" className="py-3 text-sm text-bc-text-2">Memuat rincian…</p>;
  if (state.status === "error") return <div role="alert" className="py-3 space-y-2">
    <p className="text-sm text-bc-text-2">Rincian belum bisa dimuat. Ringkasan utama tetap tersedia.</p>
    <button type="button" onClick={() => retry(i => i + 1)} className="min-h-11 px-3 rounded-xl border border-bc-line font-semibold text-sm text-bc-text">Coba lagi</button>
  </div>;
  return <>{children(state.data)}</>;
}

export function ExecutiveDashboardView({ data, permissions = NO_BOOK_ACCESS }: { data: ExecutiveCoreSummary; permissions?: AdminMenuPermissions }) {
  const [livePulseOpen, setLivePulseOpen] = useState(false);
  const [payment, setPayment] = useState<PaymentCheckState>(INITIAL_PAYMENT_CHECK);
  const paymentController = useRef<ReturnType<typeof createExecutivePaymentCheck> | null>(null);
  useEffect(() => {
    const controller = createExecutivePaymentCheck(fetch, setPayment);
    paymentController.current = controller;
    return () => { controller.dispose(); paymentController.current = null; };
  }, []);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const time = new Date(data.timestamp);
  const validTime = Number.isFinite(time.getTime());
  const updated = validTime ? time.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WIB" : "Waktu pengambilan tidak tersedia";
  const affected = payment.assessment.count;
  const pending = data.pendingTransactions;
  const checkStatus = payment.assessment.status;
  const checkLabel = checkStatus === "not-checked" ? "Belum diperiksa" : checkStatus === "loading" ? "Memeriksa…" : checkStatus === "error" ? "Belum tersedia" : affected === 0 ? "Tidak terindikasi" : "Indikasi selisih";
  const affectedText = checkStatus === "not-checked" ? "Pemeriksaan belum dilakukan"
    : checkStatus === "loading" ? "Pemeriksaan berjalan"
    : checkStatus === "error" ? "Pemeriksaan belum tersedia"
    : affected !== null && affected > 0 ? number(affected) + " akun perlu diperiksa" : "Tidak ada indikasi pada cakupan ini";
  return (
    <div className="bc-founder-dashboard min-w-0 space-y-4 sm:space-y-5">
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] sm:text-xs font-semibold tracking-wide text-bc-violet leading-tight">PT BAHASA CERDAS INDONESIA</p>
          <Link href="/admin/agent" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs sm:text-sm font-semibold text-bc-violet border border-bc-line bg-bc-surface rounded-bc-ctl px-2.5 focus-visible:ring-2 focus-visible:ring-violet-500">BC Agent <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-bc-text">Ringkasan Founder</h1>
        <p className="text-sm text-bc-text-2">Pantau akun, belajar, dan transaksi.</p>
        <p className="text-[11px] text-bc-text-2">Data diambil: {updated} · muat ulang untuk memperbarui.</p>
      </header>

      <section aria-labelledby="founder-kpi" data-admin-kpi-section>
        <h2 id="founder-kpi" className="mb-2 text-base font-semibold text-bc-text">Indikator utama</h2>
        <div className="grid gap-2.5 lg:grid-cols-2">
          <Link data-admin-kpi="Akun terdaftar" href="/admin/users"
            className="bc-founder-accounts flex min-w-0 flex-col justify-center gap-1 rounded-bc-hero p-3.5 sm:p-4 focus-visible:ring-2 focus-visible:ring-bc-focus">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold">Akun terdaftar</p>
              <Users aria-hidden="true" className="h-5 w-5 shrink-0" />
            </div>
            <p className="break-words text-4xl font-extrabold leading-none tracking-tight tabular-nums">{number(data.users.total)}</p>
            <p className="text-xs">{number(data.users.murid)} murid · {number(data.users.guru)} guru</p>
            <p className="text-[11px]">Jumlah akun, bukan pengguna aktif.</p>
          </Link>
          <div className="grid min-w-0 grid-cols-2 gap-2">
            <Metric label="Premium tercatat" value={data.premiumRecorded} icon={Crown} description="Flag akses lama" href="/admin/premium" />
            <Metric label="Unit selesai" value={data.completedUnits7d} icon={BookOpen} description="7 hari" href="/admin/analytics" />
            <Metric label="Transaksi tertunda" value={pending} icon={Wallet} description="Berstatus PENDING" href="/admin/payments" />
            <Metric label="Akses perlu dicek" value={affected} icon={ShieldAlert} alert={affected !== null && affected > 0} description={checkLabel} href="#pembayaran-bermasalah" />
          </div>
        </div>
        <p data-admin-kpi-scope className="mt-2 text-[11px] sm:text-xs leading-relaxed text-bc-text-2">
          Akun terdaftar bukan pengguna aktif; unit selesai bukan jumlah murid. Premium memakai flag akses lama non-founder, belum direkonsiliasi dengan hak aktif. Akses perlu dicek bukan hasil audit menyeluruh.
        </p>
      </section>

      <section aria-labelledby="founder-actions" className={panel + " p-2.5 sm:p-4"}>
        <div className="px-1 mb-1.5 sm:mb-2">
          <h2 id="founder-actions" className="text-base font-semibold text-bc-text">Yang perlu diperiksa</h2>
          <p className="text-xs text-bc-text-2 mt-1">Buka modul terkait; pemeriksaan bukan berarti ada masalah.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-0.5">
          <Action title="Verifikasi akses Premium" text={affectedText} href="#pembayaran-bermasalah" icon={ShieldAlert} />
          <Action title="Tinjau transaksi" text={number(pending) + " tertunda"} href="/admin/payments" icon={Wallet} />
          <Action title="Payout Guru" text="Antrian & persetujuan" href="/admin/teacher-payouts" icon={Wallet} />
          <Action title="Persetujuan Wali" text="Perlindungan murid" href="/admin/guardian-consent" icon={ShieldCheck} />
        </div>
      </section>

      <section aria-labelledby="founder-browse" className={panel + " p-2.5 sm:p-4"}>
        <h2 id="founder-browse" className="mb-1.5 px-1 text-base font-bold text-bc-text sm:mb-2">Jelajahi modul</h2>
        <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 sm:grid-cols-2 xl:grid-cols-3">
          <Action title="Bank Soal" text="Tinjau konten" href="/admin/bank-soal" icon={FileText} />
          {permissions.activationReport && <Action title="Aktivasi Buku" text="Rekap aktivasi" href="/admin/buku-interaktif/aktivasi" icon={BookOpen} />}
          {permissions.batchPrint && <Action title="Batch Cetak" text="Kelola batch" href="/admin/buku-interaktif" icon={BookOpen} />}
          <Action title="Pantau sistem" text="Status layanan" href="/admin/monitoring" icon={Activity} />
          <Action title="Integritas data" text="Belum diperiksa di ringkasan ini" href="/admin/data-center" icon={Database} />
          <Action title="Analitik pembelajaran" text="Hasil & tren belajar" href="/admin/analytics" icon={BarChart3} />
        </div>
      </section>

      <section id="pembayaran-bermasalah" className={panel + " p-3 sm:p-4 scroll-mt-20"} aria-labelledby="founder-payment">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="founder-payment" className="text-base font-semibold text-bc-text">Kepercayaan pembayaran</h2>
          <Link href="/admin/payments" className="inline-flex min-h-11 items-center gap-1 text-sm text-violet-700 dark:text-violet-300 font-semibold focus-visible:ring-2 focus-visible:ring-violet-500">Buka Pembayaran <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <div role="status" className="space-y-1">
          <p className="text-sm text-bc-text-2">{checkStatus === "not-checked" ? "Pemeriksaan pembayaran belum dilakukan."
            : checkStatus === "loading" ? "Memeriksa periode akses dari transaksi tercatat…"
            : checkStatus === "error" ? "Hasil pemeriksaan belum tersedia. Coba lagi."
            : affected !== null && affected > 0 ? number(affected) + " akun terindikasi tidak sesuai periode akses; verifikasi transaksi sebelum memperbaiki."
            : "Belum ditemukan ketidaksesuaian pada cakupan pemeriksaan ini. Bukan jaminan seluruh sistem sehat."}</p>
          {payment.assessment.checkedAt && <p className="text-xs text-bc-text-2">Pemeriksaan: {new Date(payment.assessment.checkedAt).toLocaleString("id-ID", { timeZone:"Asia/Jakarta" })} WIB.</p>}
        </div>
        <button type="button" onClick={() => paymentController.current?.checkSummary()} disabled={payment.busy || payment.detailOpen}
          className="mt-2 min-h-11 px-3 rounded-bc-ctl border border-bc-line text-sm font-semibold text-bc-text focus-visible:ring-2 focus-visible:ring-bc-focus disabled:opacity-50">
          {checkStatus === "error" ? "Coba lagi periksa akses" : checkStatus === "ready" ? "Periksa ulang akses" : "Periksa akses"}
        </button>
        {payment.detailOpen && <p className="mt-1 text-xs text-bc-text-2">Ringkasan mengikuti pemeriksaan rincian yang terbuka. Setelah perbaikan, tutup rincian untuk memeriksa ulang.</p>}
        <details className="mt-3" onToggle={event => event.currentTarget.open ? paymentController.current?.openDetail() : paymentController.current?.closeDetail()}>
          <summary className="cursor-pointer min-h-11 py-2 text-sm font-semibold text-bc-text focus-visible:ring-2 focus-visible:ring-violet-500">Rincian dan tindakan perbaikan akses</summary>
          {/* Existing repair workflow remains accessible only from the explicit detail. */}
          {payment.detailOpen && payment.detail.status === "loading" && <p role="status" className="py-3 text-sm text-bc-text-2">Memuat rincian…</p>}
          {payment.detailOpen && payment.detail.status === "error" && <div role="alert" className="py-3 space-y-2">
            <p className="text-sm text-bc-text-2">Rincian belum bisa dimuat. Ringkasan utama tetap tersedia.</p>
            <button type="button" onClick={() => paymentController.current?.retryDetail()} className="min-h-11 px-3 rounded-bc-ctl border border-bc-line font-semibold text-sm text-bc-text">Coba lagi rincian pembayaran</button>
          </div>}
          {payment.detailOpen && payment.detail.status === "ready" && (payment.detail.data.summary.totalAffected > 0
            ? <PaymentHealthAlert data={payment.detail.data} />
            : <p className="py-3 text-sm text-bc-text-2">Tidak ditemukan indikasi ketidaksesuaian pada pemeriksaan terbaru.</p>)}
        </details>
      </section>

      <details className={panel} onToggle={event => setLivePulseOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer min-h-12 p-4 font-semibold text-bc-text focus-visible:ring-2 focus-visible:ring-violet-500">Pemantauan langsung</summary>
        {livePulseOpen && <div className="px-3 pb-3"><LivePulseCard /></div>}
      </details>

      <details className={panel} onToggle={event => setLegacyOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer min-h-12 p-4 font-semibold text-bc-text focus-visible:ring-2 focus-visible:ring-violet-500">Analitik dan laporan investor (rincian)</summary>
        {legacyOpen && <DeferredReport<ExecutiveLegacyDetails> kind="legacy">{report => (
        <div className="px-3 sm:px-4 pb-4 space-y-4">
          <p className="text-xs text-bc-text-2">Rincian diambil: {new Date(report.timestamp).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB.</p>
          <p className="text-sm text-bc-text-2">Angka berikut adalah catatan dari sistem lama, bukan metrik investor tervalidasi. Konversi Premium belum ditampilkan karena pembilang dan penyebut berbeda cakupan; rasio retensi keseluruhan juga belum tervalidasi.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="min-w-0">
              <h3 className="font-semibold text-bc-text">Pertumbuhan & aktivitas XP</h3>
              <p className="text-xs text-bc-text-2">DAU/WAU/MAU berasal dari akun dengan transaksi XP, bukan pengukuran aktivitas belajar.</p>
              <dl>
                <Row label="Akun baru (7 hari)" value={number(report.growth.new7d.value)} />
                <Row label="Akun baru (30 hari)" value={number(report.growth.new30d.value)} />
                <Row label="DAU XP" value={number(report.active.dau.value)} />
                <Row label="WAU XP" value={number(report.active.wau.value)} />
                <Row label="MAU XP" value={number(report.active.mau.value)} />
              </dl>
            </section>
            <section className="min-w-0">
              <h3 className="font-semibold text-bc-text">Premium & transaksi</h3>
              <p className="text-xs text-bc-text-2">Jumlah Premium memakai flag akses lama, belum direkonsiliasi dengan hak aktif. MRR estimasi lama tidak mencakup UMUM. Nilai transaksi SUCCESS tidak sama dengan arus kas yang sudah direkonsiliasi.</p>
              <dl>
                <Row label="Premium murid tercatat" value={number(report.premium.murid)} />
                <Row label="Premium guru tercatat" value={number(report.premium.guru)} />
                <Row label="Trial aktif" value={number(report.premium.trialActive)} />
                <Row label="Estimasi MRR lama" value={rupiah(report.revenue.mrr.value)} />
                <Row label="MRR murid bulanan" value={rupiah(report.revenue.mrrBreakdown.muridMonthly)} />
                <Row label="MRR murid tahunan (per bulan)" value={rupiah(report.revenue.mrrBreakdown.muridYearly)} />
                <Row label="MRR guru bulanan" value={rupiah(report.revenue.mrrBreakdown.guruMonthly)} />
                <Row label="MRR guru tahunan (per bulan)" value={rupiah(report.revenue.mrrBreakdown.guruYearly)} />
                <Row label="Nilai transaksi SUCCESS, 30 hari" value={rupiah(report.revenue.cashCollected30d.value)} />
                <Row label="Transaksi SUCCESS, 30 hari" value={number(report.revenue.transactionsSuccess30d)} />
                <Row label="Nilai transaksi SUCCESS, seluruh periode" value={rupiah(report.revenue.cashCollectedAllTime)} />
              </dl>
              <Link href="/admin/keuangan" className="text-sm font-semibold text-violet-700 dark:text-violet-300 inline-flex min-h-11 items-center gap-1">Lihat Pusat Keuangan <ArrowRight size={14} aria-hidden="true" /></Link>
            </section>
            <section className="min-w-0">
              <h3 className="font-semibold text-bc-text">Pembelajaran & konten</h3>
              <dl>
                <Row label="Unit selesai (7 hari)" value={number(report.learning.jalurCompleted7d.value)} />
                <Row label="Sesi kompetensi dimulai (7 hari)" value={number(report.learning.ukbiSessions7d)} />
                <Row label="Karya murid dibuat (7 hari)" value={number(report.content.karya7d.value)} />
                <Row label="Catatan penggunaan AI (7 hari)" value={number(report.ai.generations7d)} />
              </dl>
            </section>
          </div>
          <section>
            <h3 className="font-semibold text-bc-text">Retensi belajar</h3>
            <p className="text-xs text-bc-text-2 mb-2">Tabel kelompok XP lama tidak ditampilkan. Analitik pembelajaran terpisah menggunakan profil pemain yang telah mencapai hari pengamatan, bukan seluruh akun terdaftar.</p>
            <Link className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-violet-700 dark:text-violet-300" href="/admin/analytics">Buka analitik pembelajaran <ArrowRight size={14} aria-hidden="true" /></Link>
          </section>
        </div>
        )}</DeferredReport>}
      </details>
    </div>
  );
}
