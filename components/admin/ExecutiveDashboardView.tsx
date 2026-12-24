"use client";

import type { ExecutiveDashboardData } from "@/lib/admin/executive";
import type { AdminMenuPermissions } from "@/lib/admin/menu";
import { NO_BOOK_ACCESS } from "@/lib/admin/menu";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { ExecutiveCoreSummary, ExecutiveLegacyDetails } from "@/lib/admin/executive-summary";
import { Activity, ArrowRight, BookOpen, Crown, Database, FileText, ShieldAlert, ShieldCheck, Users, Wallet, BarChart3 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PaymentHealthAlert } from "@/components/admin/PaymentHealthAlert";
import { LivePulseCard } from "@/components/admin/LivePulseCard";

const panel = "min-w-0 rounded-2xl border border-slate-200 bg-white dark:bg-slate-800/90 dark:border-slate-700";
const number = (v: number) => v.toLocaleString("id-ID");
const rupiah = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);

function Metric({ label, value, description, href, icon: Icon }: { label: string; value: number | null; description: string; href: string; icon: LucideIcon }) {
  return <Link href={href} className={panel + " p-3 sm:p-4 transition-colors hover:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-500"}>
    <Icon aria-hidden="true" className="h-5 w-5 text-violet-600 dark:text-violet-300 mb-3" />
    <p className="text-xl sm:text-2xl font-bold tabular-nums break-words text-bc-text">{value === null ? "—" : number(value)}</p>
    <p className="mt-1 text-sm font-semibold text-bc-text leading-tight">{label}</p>
    <p className="mt-1 text-xs text-bc-text-2 leading-relaxed">{description}</p>
  </Link>;
}

function Action({ title, text, href, icon: Icon }: { title: string; text: string; href: string; icon: LucideIcon }) {
  return <Link href={href} className="flex min-h-14 min-w-0 items-center gap-3 rounded-xl px-3 py-3 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40 focus-visible:ring-2 focus-visible:ring-violet-500">
    <Icon className="w-5 h-5 shrink-0 text-violet-600 dark:text-violet-300" aria-hidden="true" />
    <div className="min-w-0 flex-1">
      <p className="font-semibold text-sm text-bc-text">{title}</p>
      <p className="text-xs text-bc-text-2 mt-0.5 break-words">{text}</p>
    </div>
    <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-bc-text-2" />
  </Link>;
}

function Row({ label, value }: { label: string; value: string | number }) {
  return <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b last:border-0 border-slate-100 dark:border-slate-700 py-2 text-sm">
    <dt className="text-bc-text-2">{label}</dt><dd className="font-semibold text-bc-text tabular-nums break-words">{value}</dd>
  </div>;
}

function DeferredReport<T>({ kind, children }: { kind: "legacy" | "payment"; children: (data: T) => ReactNode }) {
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
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const time = new Date(data.timestamp);
  const validTime = Number.isFinite(time.getTime());
  const updated = validTime ? time.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WIB" : "Waktu pengambilan tidak tersedia";
  const affected = data.paymentMismatchCount;
  const pending = data.pendingTransactions;
  const affectedText = affected === null ? "Pemeriksaan belum tersedia" : affected > 0 ? number(affected) + " akun perlu diperiksa" : "Tidak ada indikasi mismatch pada pemeriksaan ini";
  return (
    <div className="space-y-5 min-w-0">
      <header className="space-y-2">
        <p className="text-xs font-semibold tracking-wide text-violet-600 dark:text-violet-300">PT BAHASA CERDAS INDONESIA</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-bc-text">Ringkasan Founder</h1>
          <Link href="/admin/agent" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-violet-700 dark:text-violet-300 rounded-lg px-2 focus-visible:ring-2 focus-visible:ring-violet-500">BC Agent <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <p className="text-sm text-bc-text-2">Pantau pembelajaran, pengguna, transaksi, dan tindakan yang memerlukan perhatian.</p>
        <p className="text-xs text-bc-text-2">Data diambil: {updated}. Muat ulang untuk memperbarui ringkasan.</p>
      </header>

      <section aria-labelledby="founder-kpi">
        <h2 id="founder-kpi" className="mb-3 text-base font-semibold text-bc-text">Indikator utama</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          <Metric label="Akun terdaftar" value={data.users.total} icon={Users} description={number(data.users.murid) + " murid · " + number(data.users.guru) + " guru; bukan pengguna aktif"} href="/admin/users" />
          <Metric label="Premium tercatat" value={data.premiumRecorded} icon={Crown} description="Flag akses lama non-founder; belum direkonsiliasi dengan hak aktif" href="/admin/premium" />
          <Metric label="Unit selesai" value={data.completedUnits7d} icon={BookOpen} description="Catatan penyelesaian unit, 7 hari; bukan jumlah murid" href="/admin/analytics" />
          <Metric label="Transaksi tertunda" value={pending} icon={Wallet} description="Transaksi berstatus PENDING" href="/admin/payments" />
          <Metric label="Akses perlu dicek" value={affected} icon={ShieldAlert} description={affected === null ? "Pemeriksaan belum tersedia; buka rincian untuk mencoba lagi" : "Akun dengan indikasi ketidaksesuaian pembayaran Premium"} href="#pembayaran-bermasalah" />
        </div>
      </section>

      <section aria-labelledby="founder-actions" className={panel + " p-3 sm:p-4"}>
        <div className="mb-3">
          <h2 id="founder-actions" className="text-base font-semibold text-bc-text">Yang perlu diperiksa</h2>
          <p className="text-xs text-bc-text-2 mt-1">Langsung ke modul tujuan. Tanda “periksa” bukan klaim ada masalah.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          <Action title="Pembayaran & akses Premium" text={affectedText} href="#pembayaran-bermasalah" icon={ShieldAlert} />
          <Action title="Transaksi tertunda" text={number(pending) + " transaksi tertunda · tinjau status"} href="/admin/payments" icon={Wallet} />
          <Action title="Payout Guru" text="Periksa antrian dan persetujuan" href="/admin/teacher-payouts" icon={Wallet} />
          <Action title="Persetujuan Wali" text="Tinjau permintaan dan perlindungan murid" href="/admin/guardian-consent" icon={ShieldCheck} />
          <Action title="Konten & Bank Soal" text="Tinjau materi pembelajaran" href="/admin/bank-soal" icon={FileText} />
          {permissions.activationReport && <Action title="Aktivasi Buku" text="Lihat rekap aktivasi yang diizinkan" href="/admin/buku-interaktif/aktivasi" icon={BookOpen} />}
          {permissions.batchPrint && <Action title="Batch Cetak" text="Kelola batch sesuai kewenangan" href="/admin/buku-interaktif" icon={BookOpen} />}
          <Action title="Sistem & layanan" text="Buka pemantauan operasional" href="/admin/monitoring" icon={Activity} />
          <Action title="Integritas data" text="Belum diperiksa di ringkasan ini" href="/admin/data-center" icon={Database} />
          <Action title="Analitik pembelajaran" text="Periksa hasil dan tren belajar" href="/admin/analytics" icon={BarChart3} />
        </div>
      </section>

      <section id="pembayaran-bermasalah" className={panel + " p-3 sm:p-4 scroll-mt-20"} aria-labelledby="founder-payment">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="founder-payment" className="text-base font-semibold text-bc-text">Kepercayaan pembayaran</h2>
          <Link href="/admin/payments" className="inline-flex min-h-11 items-center gap-1 text-sm text-violet-700 dark:text-violet-300 font-semibold focus-visible:ring-2 focus-visible:ring-violet-500">Buka Pembayaran <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <p className="text-sm text-bc-text-2">{affected === null ? "Pemeriksaan pembayaran belum tersedia. Buka rincian untuk mencoba lagi." : affected > 0 ? number(affected) + " akun terindikasi tidak sesuai periode akses; verifikasi transaksi sebelum memperbaiki." : "Belum ditemukan ketidaksesuaian pada cakupan pemeriksaan ini. Bukan jaminan seluruh sistem sehat."}</p>
        <details className="mt-3" onToggle={event => setPaymentOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer min-h-11 py-2 text-sm font-semibold text-bc-text focus-visible:ring-2 focus-visible:ring-violet-500">Rincian dan tindakan perbaikan akses</summary>
          {/* Preserve the existing founder-only repair workflow and typed confirmation. */}
          {paymentOpen && <DeferredReport<ExecutiveDashboardData["paymentHealth"]> kind="payment">{report => report.summary.totalAffected > 0
            ? <PaymentHealthAlert data={report} />
            : <p className="py-3 text-sm text-bc-text-2">Tidak ditemukan indikasi ketidaksesuaian pada pemeriksaan terbaru.</p>
          }</DeferredReport>}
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
            <p className="text-xs text-bc-text-2 mb-2">Tabel kelompok XP lama tidak ditampilkan karena tanggal dan kematangan kohort belum tervalidasi. Gunakan analitik pembelajaran berbasis bukti yang tersedia di modul terpisah.</p>
            <Link className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-violet-700 dark:text-violet-300" href="/admin/analytics">Buka analitik pembelajaran <ArrowRight size={14} aria-hidden="true" /></Link>
          </section>
        </div>
        )}</DeferredReport>}
      </details>
    </div>
  );
}
