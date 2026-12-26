"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { guestLearningHref } from "@/lib/auth/guest-learning";
import { isSafeNext } from "@/lib/auth/redirect";
import { BookOpen, Check, Compass, GraduationCap, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { tujuanBukuDariNext } from "@/lib/buku/akses";
import { BRAND_ICON, BRAND_ICON_DARK, BRAND_TAGLINE } from "@/lib/brand";
import BatikAccent from "@/components/decorations/BatikAccent";
import { useRoleUmumAvailable } from "@/components/auth/useRoleUmumAvailable";

/**
 * PILIH PERAN — role selection for NEW Google users.
 *
 * Reached only when Google authentication succeeded but no application User
 * exists yet and no valid role intent was consumed at the callback.
 * Existing users NEVER land here (callbacks preserve their role and redirect).
 *
 * - CTA disabled until a role is chosen.
 * - Idempotent: refresh or retry re-checks provisioning status first, so no
 *   duplicate User can be created.
 */
type Role = "GURU" | "MURID" | "UMUM";

// Kartu "Umum" hanya tampil bila server mengaktifkan ENABLE_ROLE_UMUM.
const ROLE_CARDS: { key: Role; title: string; copy: string }[] = [
  {
    key: "GURU",
    title: "Guru",
    copy: "Mengajar, membuat latihan, dan mendampingi murid.",
  },
  {
    key: "MURID",
    title: "Murid",
    copy: "Belajar, berlatih, dan mengembangkan kemampuanmu.",
  },
  {
    key: "UMUM",
    title: "Umum",
    copy: "Siapa pun yang ingin belajar, ngobrol dengan NARA, dan bermain kata.",
  },
];

const ROLE_ACCENT: Record<Role, { border: string; bg: string; text: string; title?: string }> = {
  GURU: {
    border: "border-emerald-500 bg-emerald-50 shadow-lg dark:border-emerald-400 dark:bg-emerald-500/10",
    bg: "bg-emerald-100 dark:bg-emerald-500/20",
    text: "text-emerald-600 dark:text-emerald-300",
  },
  MURID: {
    border: "border-violet-500 bg-violet-50 shadow-lg dark:border-violet-400 dark:bg-violet-500/10",
    bg: "bg-violet-100 dark:bg-violet-500/20",
    text: "text-violet-600 dark:text-violet-300",
  },
  UMUM: {
    // Sentuhan warna merek BahasaCerdas (token tema, aman terang & gelap).
    border: "border-bc-info bg-bc-info-soft shadow-bc-glow",
    bg: "bg-bc-brand",
    text: "text-bc-on-brand",
    title: "text-bc-info",
  },
};

export default function PilihPeranPage() {
  const [checking, setChecking] = useState(true);
  const [role, setRole] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [next, setNext] = useState("");
  const [mobile, setMobile] = useState(false);
  const [verificationReference, setVerificationReference] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState("");
  async function shareWithGuardian() {
    if (!verificationReference) return;
    setShareStatus("");
    const text = "Bapak/Ibu, mohon buka formulir persetujuan wali BahasaCerdas: https://www.bahasacerdas.com/auth/guardian-consent\nKode murid: " + verificationReference + "\nBagikan hanya kepada orang tua atau wali yang berwenang. Jangan bagikan kata sandi.";
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text });
        // A returned share sheet does not mean a message was delivered.
        setShareStatus("Jika belum terkirim, pilih orang tua atau wali secara pribadi.");
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareStatus("Teks dan kode disalin. Tempel ke chat pribadi orang tua atau wali.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareStatus("Belum dapat dibagikan. Buka petunjuk, salin kode, dan kirim link secara pribadi.");
    }
  }
  const umumAvailable = useRoleUmumAvailable();
  const cards = ROLE_CARDS.filter((r) => r.key !== "UMUM" || umumAvailable);
  const canContinue = !!role;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get("next") || "";
    setMobile(params.get("bc_app") === "1" || "BahasaCerdasMobile" in window);
    if (nextParam && isSafeNext(nextParam)) setNext(nextParam);
    const buku = tujuanBukuDariNext(nextParam);
    const halamanMasuk = buku ? `/login?${new URLSearchParams({ next: buku })}` : "/login";

    (async () => {
      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          window.location.href = halamanMasuk;
          return;
        }
        const res = await fetch("/api/auth/complete-role", { cache: "no-store" });
        const status = await res.json().catch(() => ({}));
        if (!status.session) {
          window.location.href = halamanMasuk;
          return;
        }
        if (status.provisioned && status.redirect) {
          window.location.href = buku ?? status.redirect;
          return;
        }
        if (status.pendingStudent === true && typeof status.reference === "string") {
          setRole("MURID");
          setVerificationReference(status.reference);
        }
      } catch {
        // Stay on the page; submission will surface any session problem.
      }
      setChecking(false);
    })();
  }, []);

  const handleContinue = async () => {
    if (!canContinue || saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/auth/complete-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          next: next || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const buku = tujuanBukuDariNext(next);
        if (res.status === 401 && buku) {
          window.location.replace(`/login?${new URLSearchParams({ next: buku })}`);
          return;
        }
        if (res.status === 403 && data.code === "STUDENT_VERIFICATION_REQUIRED" && role === "MURID") {
          setVerificationReference(typeof data.reference === "string" ? data.reference : "");
          setSaving(false);
          return;
        }
        setError(data.error || "Gagal menyimpan peran. Silakan coba lagi.");
        setSaving(false);
        return;
      }
      window.location.href =
        data.redirect ||
        (role === "MURID" ? "/murid/beranda" : role === "UMUM" ? "/umum" : "/guru/beranda");
    } catch {
      setError("Koneksi terputus. Periksa koneksi internet kamu.");
      setSaving(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-white via-indigo-50/60 to-violet-50 px-4 py-8 dark:from-slate-950 dark:via-[#0b1220] dark:to-[#1e1b4b]">
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-violet-200/40 blur-3xl dark:bg-violet-900/20" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-teal-100/50 blur-3xl dark:bg-teal-900/10" />
      <BatikAccent />

      <div className="relative mx-auto flex min-h-[80vh] w-full max-w-2xl flex-col items-center justify-center">
        <div className="flex items-center gap-3">
          <Image src={BRAND_ICON_DARK} alt="Logo BahasaCerdas" width={56} height={56} className="h-12 w-12 object-contain dark:hidden" />
          <Image src={BRAND_ICON} alt="Logo BahasaCerdas" width={56} height={56} className="hidden h-12 w-12 object-contain dark:inline" />
          <span className="flex flex-col">
            <span className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">BahasaCerdas</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{BRAND_TAGLINE}</span>
          </span>
        </div>

        <h1 className="mt-6 text-center text-3xl font-black tracking-tight text-slate-900 dark:text-white">
          Selamat datang di BahasaCerdas
        </h1>
        <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-300">
          {verificationReference !== null ? "Pendaftaran diterima. Akun sementara menunggu persetujuan wali." : "Bagaimana kamu akan menggunakan BahasaCerdas?"}
        </p>

        {error && (
          <div className="mt-4 flex w-full items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
            {error}
          </div>
        )}

        {verificationReference !== null ? (
          <section className="mt-6 w-full space-y-4 rounded-2xl border border-bc-line bg-bc-surface p-5 text-bc-text" aria-label="Langkah persetujuan murid">
            <h2 className="text-xl font-bold">Ruang belajar sementara</h2>
            <p className="text-sm text-bc-text-2">Kamu bisa mencoba 3 soal sekarang tanpa menunggu orang tua. Nilai latihan tamu tidak disimpan.</p>
            <Link href={`${guestLearningHref(next, mobile)}${guestLearningHref(next, mobile).includes("?") ? "&" : "?"}menunggu_wali=1`} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-bc-brand px-4 py-3 font-bold text-bc-on-brand">Coba latihan tanpa akun</Link>
            <div role="status" className="rounded-xl bg-bc-field p-3">
              <p className="text-sm font-semibold text-bc-text">Notifikasi: aktivasi akun</p>
              <p className="mt-1 text-sm text-bc-text-2">Akun belajar penuh menunggu persetujuan wali. Selesaikan nanti bersama wali untuk menyimpan nilai dan bergabung ke kelas.</p>
            </div>
            <button type="button" onClick={shareWithGuardian} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-bc-line px-4 py-3 font-semibold">Bagikan ke orang tua</button>
            <p className="text-xs text-bc-text-2">Pilih WhatsApp atau aplikasi pesan, lalu kirim hanya ke wali secara pribadi.</p>
            {shareStatus && <p role="status" className="text-sm">{shareStatus}</p>}
            <details className="space-y-3 rounded-xl border border-bc-line p-3">
              <summary className="cursor-pointer text-sm font-semibold">Cara mengaktifkan akun bersama wali</summary>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>Tunjukkan kode di bawah kepada wali. Wali membuka <Link href="/auth/guardian-consent" target="_blank" rel="noopener noreferrer" className="font-semibold text-bc-accent-strong">halaman persetujuan wali</Link>. Wali yang sudah punya akun dapat masuk seperti biasa.</li>
              <li>Wali memverifikasi email tanpa daftar akun umum, memasukkan kode murid, lalu memilih Ajukan penautan. Tim meninjau usia, hubungan dan kewenangan wali melalui panel. Tidak perlu mengirim email ke BahasaCerdas. Jangan bagikan kode ke grup publik atau mengirim kata sandi.</li>
              <li>Setelah akun ditautkan dan wali menyetujui, kembali ke sini lalu pilih Periksa persetujuan untuk membuka kelas dan menyimpan nilai.</li>
            </ol>
            {verificationReference && <div className="rounded-xl bg-bc-field p-3">
              <p className="text-xs font-semibold">Kode akun murid (untuk pemeriksaan resmi)</p>
              <p className="mt-1 break-all select-all font-mono text-xs">{verificationReference}</p>
            </div>}
            </details>

            <button type="button" onClick={handleContinue} disabled={saving} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-bc-line px-4 py-3 font-semibold disabled:opacity-60">{saving ? "Memeriksa…" : "Periksa persetujuan"}</button>
            <button type="button" onClick={() => { setVerificationReference(null); setRole(null); setError(""); }} disabled={saving} className="text-sm font-semibold text-bc-text-2">Kembali jika salah memilih peran</button>
          </section>
        ) : <>
        <div
          className={`mt-6 grid w-full grid-cols-1 gap-3 sm:gap-4 ${cards.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
          role="radiogroup"
          aria-label="Pilih peran"
        >
          {cards.map((r) => {
            const active = role === r.key;
            const accent = ROLE_ACCENT[r.key];
            const Icon = r.key === "GURU" ? GraduationCap : r.key === "UMUM" ? Compass : BookOpen;
            return (
              <button
                key={r.key}
                type="button"
                role="radio"
                aria-checked={active}
                data-role={r.key}
                onClick={() => { setRole(r.key); setError(""); }}
                disabled={saving}
                className={`relative flex w-full items-start gap-4 rounded-2xl border-2 p-5 text-left transition-all active:scale-[0.99] ${
                  active
                    ? accent.border
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                }`}
              >
                {active && (
                  <div className="absolute right-3 top-3">
                    <div className={`flex h-6 w-6 items-center justify-center rounded-full ${accent.bg}`}>
                      <Check className={`h-4 w-4 ${accent.text}`} />
                    </div>
                  </div>
                )}
                <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${active ? accent.bg : "bg-slate-100 dark:bg-slate-700/50"}`}>
                  <Icon className={`h-7 w-7 ${active ? accent.text : "text-slate-400 dark:text-slate-500"}`} />
                </div>
                <div className="min-w-0">
                  <p className={`text-lg font-bold ${active ? (accent.title ?? accent.text) : "text-slate-700 dark:text-slate-200"}`}>
                    {r.title}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{r.copy}</p>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleContinue}
          disabled={!role || !canContinue || saving}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-700 text-base font-bold text-white shadow-lg shadow-violet-600/25 transition-all hover:from-violet-700 hover:to-violet-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:from-violet-500 dark:to-violet-600 dark:hover:from-violet-600 dark:hover:to-violet-700"
        >
          {saving ? (
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          ) : (
            "LANJUTKAN"
          )}
        </button>
        <p className="mt-3 text-center text-xs text-slate-400 dark:text-slate-500">
          Pilihan ini menentukan pengalamanmu di BahasaCerdas.
        </p>
        <Link href={guestLearningHref(next, mobile)} className="mt-4 text-sm font-semibold text-bc-accent-strong">Coba latihan tanpa akun</Link>
        <Link href="/auth/guardian-consent" className="mt-3 text-sm font-semibold text-bc-text-2">Saya orang tua atau wali</Link>
        </>}
      </div>
    </div>
  );
}
