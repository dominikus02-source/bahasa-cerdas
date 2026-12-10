"use client";

import { authErrorMessage } from "@/lib/auth/auth-error-message";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { LogIn, Eye, EyeOff, ShieldCheck, GraduationCap, BookOpen, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resumeLoginSession } from "@/lib/auth/resume-login-session";
import { loginWithBrowserPassword } from "@/lib/auth/browser-password-login";
import { isSafeNext, resolvePostAuthDestinationForUser } from "@/lib/auth/redirect";
import { tujuanBukuDariNext } from "@/lib/buku/akses";
import { BRAND_ICON, BRAND_ICON_DARK, BRAND_TAGLINE } from "@/lib/brand";
import BatikAccent from "@/components/decorations/BatikAccent";
import { SwRegister } from "@/components/SwRegister";
import { InstallGuide } from "@/components/InstallGuide";

/**
 * LOGIN 3.0 — gerbang utama ekosistem BahasaCerdas (netral guru & murid).
 *
 * Dua kolom: brand hero (logo BC 2026 + headline + value cards) di kiri,
 * kartu login bersih di kanan. Light = pengalaman utama (putih → lavender
 * lembut); dark = variant lengkap. SELURUH logic auth (password, Google OAuth,
 * retry 429, role redirect, forgot-password) TIDAK diubah — hanya visual.
 */

export default function LoginPage() {
  // /login adalah sumber tunggal UI dan logika autentikasi. /arena/login
  // hanya memberi konteks navigasi agar aplikasi Android tetap di dalam scope.
  const pathname = usePathname() ?? "/login";
  const isArenaEntry = pathname === "/arena/login";
  const [isMobileApp, setIsMobileApp] = useState(false);
  useEffect(() => {
    setIsMobileApp(
      new URLSearchParams(window.location.search).get("bc_app") === "1" ||
      "BahasaCerdasMobile" in window
    );
  }, []);
  const resumeAbort = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    resumeAbort.current = controller;
    // Bounded, cancellable probe: never hold the form hostage on an offline cold start.
    const timer = window.setTimeout(() => controller.abort(), 8000);
    void resumeLoginSession({ search: window.location.search, arenaEntry: isArenaEntry, signal: controller.signal })
      .then((target) => {
        if (target && !controller.signal.aborted) window.location.replace(target);
      });
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [isArenaEntry]);

  const [guideOpen, setGuideOpen] = useState(false);
  const [offerAppReturn, setOfferAppReturn] = useState(false);
  const [isInstalled, setIsInstalled] = useState(true);
  const registerHref = isArenaEntry ? "/arena/register" : "/register";
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryCooldown, setRecoveryCooldown] = useState(0);

  useEffect(() => {
    if (recoveryCooldown <= 0) return;
    const timer = window.setTimeout(() => setRecoveryCooldown(recoveryCooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [recoveryCooldown]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [next, setNext] = useState("");
  const tujuanBuku = tujuanBukuDariNext(next);
  const kodeBuku = tujuanBuku?.startsWith("/b/") ? tujuanBuku.slice(3) : null;
  // Tautan undangan (mis. JUMPA) tetap dibawa saat pengguna baru memilih daftar.
  const registerWithNextBase =
    !isArenaEntry && next !== "/" && isSafeNext(next) ? `${registerHref}?next=${encodeURIComponent(next)}` : registerHref;
  const registerWithNext = isMobileApp
    ? `${registerWithNextBase}${registerWithNextBase.includes("?") ? "&" : "?"}bc_app=1`
    : registerWithNextBase;
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => setCooldownSeconds((remaining) => Math.max(0, remaining - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    // /arena/login harus kembali ke Arena setelah login tanpa membuat UI kedua.
    // Parameter next tetap divalidasi lagi oleh resolver bersama.
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get("next") || (isArenaEntry ? "/arena" : "");
    if (nextParam) setNext(nextParam);

    if (params.get("reset") === "success") setRecoveryMessage("Kata sandi berhasil diubah. Silakan masuk.");
    const authError = params.get("error");
    if (authError) {
      setError(authErrorMessage(authError) ?? "");
      // State OAuth kedaluwarsa membuat GoTrue kehilangan penanda aplikasi,
      // sehingga halaman ini terbuka di browser Android, bukan di aplikasi.
      // Tawarkan kembali ke aplikasi dengan kode error tetap (tanpa kode OAuth).
      setOfferAppReturn(authError === "google_expired" && !("BahasaCerdasMobile" in window) && /Android/i.test(navigator.userAgent));
      params.delete("error");
      const query = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    }
  }, [isArenaEntry]);

  useEffect(() => {
    if (!isArenaEntry) return;
    setIsInstalled(window.matchMedia("(display-mode: standalone)").matches);
  }, [isArenaEntry]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resumeAbort.current?.abort(); // explicit login wins over an in-flight cold-start probe
    if (cooldownSeconds > 0) return;
    setLoading(true);
    setError("");

    try {
      const result = await loginWithBrowserPassword({ email, password, bookEntry: Boolean(tujuanBuku) });
      if (!result.ok) {
        if (result.needsRole && tujuanBuku) {
          window.location.replace(`/auth/pilih-peran?${new URLSearchParams({ next: tujuanBuku })}`);
          return;
        }
        if (result.requiresFounderMfa) {
          window.location.replace("/auth/verifikasi-founder");
          return;
        }
        setError(result.error);
        if (result.retryAfterSeconds) setCooldownSeconds(result.retryAfterSeconds);
        setLoading(false);
        return;
      }

      // Pertahankan aturan Arena: halaman ini menerima akun murid dan akun
      // umum (UMUM → dasbor /umum; Founder tetap diizinkan untuk QA). Halaman
      // web umum mengikuti peran akun.
      const isUmumAccount = result.user.role === "UMUM";
      if (isArenaEntry && result.user.role !== "MURID" && !isUmumAccount && !result.user.isFounder) {
        setError("Halaman ini khusus untuk akun murid. Akun guru dapat masuk melalui halaman utama.");
        setLoading(false);
        return;
      }

      // Resolver bersama memvalidasi next dan menggunakan dasbor peran sebagai
      // tujuan aman. Entri APK/Arena default ke /arena.
      const target = resolvePostAuthDestinationForUser(
        result.user.role,
        result.user.isFounder,
        next || (isArenaEntry && !isUmumAccount ? "/arena" : "")
      );
      window.location.href = target;
    } catch (err: any) {
      console.error("Login error:", err);
      setError(
        err?.message?.includes("Failed to fetch")
          ? "Koneksi terputus. Periksa koneksi internet kamu."
          : "Terjadi kesalahan. Silakan coba lagi."
      );
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    resumeAbort.current?.abort();
    setGoogleLoading(true);
    setError("");

    try {
      const baseUrl = isMobileApp
        ? window.location.origin
        : (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin || "https://www.bahasacerdas.com");
      const supabase = createClient();
      const authNext = next || (isArenaEntry ? "/arena" : "");
      const callbackUrl = new URL("/api/auth/callback", baseUrl);
      if (authNext && isSafeNext(authNext)) callbackUrl.searchParams.set("next", authNext);
      if (isMobileApp) callbackUrl.searchParams.set("bc_app", "1");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl.toString(), skipBrowserRedirect: isMobileApp },
      });
      if (error) {
        // Teks mentah penyedia tidak ditampilkan (bahasa Inggris/teknis).
        setError(authErrorMessage("google_failed") ?? "");
      } else if (isMobileApp && data.url) {
        // The PKCE verifier belongs to WebView, not the external system browser.
        const bridge = (window as Window & {
          BahasaCerdasMobile?: { postMessage: (url: string) => void };
        }).BahasaCerdasMobile;
        if (bridge) bridge.postMessage(data.url);
        else setError("Google Login harus dibuka melalui aplikasi BahasaCerdas. Silakan buka ulang aplikasi.");
      }
    } catch {
      setError("Gagal login dengan Google");
    }
    setGoogleLoading(false);
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-violet-500 focus:ring-2 focus:ring-violet-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-violet-500 dark:focus:ring-violet-500/25";

  const valueCards = [
    { icon: GraduationCap, tint: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300", title: "Untuk Guru", copy: "Mengajar, membuat materi, kelola kelas, dan pantau perkembangan siswa." },
    { icon: BookOpen, tint: "bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300", title: "Untuk Murid", copy: "Belajar, berlatih, selesaikan tantangan, dan raih prestasi." },
    { icon: ShieldCheck, tint: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300", title: "Aman & Terpercaya", copy: "Data Anda terlindungi dengan standar keamanan terbaik." },
  ];

  const ecosystem = [
    { title: "NARA", copy: "Teman Berpikir, Berkata, dan Berkarya" },
    { title: "Materi & Latihan", copy: "Ribuan materi dan latihan sesuai kebutuhan" },
    { title: "Arena & Prestasi", copy: "Tantangan seru dan sistem poin yang memotivasi" },
    { title: "Aman & Terpercaya", copy: "Sistem keamanan berstandar tinggi untuk data Anda" },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-white via-indigo-50/60 to-violet-50 px-4 py-8 dark:from-slate-950 dark:via-[var(--bc-login-night-via)] dark:to-[var(--bc-login-night-to)]">
      {isArenaEntry && <SwRegister />}
      {/* Dekorasi edukatif ringan — tidak mengganggu form */}
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-violet-200/40 blur-3xl dark:bg-violet-900/20" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-teal-100/50 blur-3xl dark:bg-teal-900/10" />
      {/* Nuansa batik BahasaCerdas — subtle cultural accent, memudar ke kanan */}
      <BatikAccent />

            {/* Tautan kembali hanya di web umum; tautan keluar scope membuka browser eksternal di APK. */}
      {!isArenaEntry && !tujuanBuku && <div data-bc-login="back" className="relative mx-auto mb-6 flex w-full max-w-6xl">
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 text-sm font-semibold text-slate-600 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-violet-700 dark:hover:bg-violet-500/10 dark:hover:text-violet-300"
          aria-label="Kembali ke Beranda"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          Beranda
        </Link>
      </div>}

<div data-bc-login="grid" className={tujuanBuku ? "relative mx-auto w-full max-w-md" : "relative mx-auto grid grid-cols-1 w-full max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-14"}>
        {/* ── BRAND HERO ── */}
        {!tujuanBuku && <div data-bc-login="hero" className="order-2 lg:order-1">
                    <Link href={isArenaEntry ? "/arena/login" : "/"} className="inline-flex items-center gap-4" aria-label="BahasaCerdas">
            <Image src={BRAND_ICON_DARK} alt="Logo BahasaCerdas" width={72} height={72} className="h-16 w-16 object-contain dark:hidden md:h-20 md:w-20" />
            <Image src={BRAND_ICON} alt="Logo BahasaCerdas" width={72} height={72} className="hidden h-16 w-16 object-contain dark:inline md:h-20 md:w-20" />
            <span className="flex flex-col">
              <span className="text-3xl font-black tracking-tight text-slate-900 dark:text-white md:text-4xl">BahasaCerdas</span>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{BRAND_TAGLINE}</span>
            </span>
          </Link>

          <h1 className="mt-6 text-4xl font-black leading-tight tracking-tight text-slate-900 dark:text-white md:text-5xl">
            Satu Pintu,
            <br />
            <span className="bg-gradient-to-r from-violet-600 to-teal-500 bg-clip-text text-transparent dark:from-violet-400 dark:to-teal-300">Seribu</span> Kemampuan
            <br />
            <span className="text-slate-900 dark:text-white">Berbahasa</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Masuk dengan akun Anda — sistem kami mengenali peran Anda secara otomatis dan mengarahkan ke dasbor yang tepat.
          </p>

          <div className="mt-6 hidden space-y-2.5 lg:block">
            {valueCards.map((v) => (
              <div key={v.title} className="flex items-start gap-3 rounded-2xl border border-slate-200/70 bg-white/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${v.tint}`}>
                  <v.icon size={17} />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{v.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{v.copy}</p>
                </div>
              </div>
            ))}
          </div>
        </div>}

        {/* ── LOGIN CARD ── */}
        <div data-bc-login="card" className="order-1 lg:order-2">
          <div data-bc-login="panel" className="mx-auto w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 md:p-8">
            <div className="mb-6 text-center">
              {/* Merek ringkas: hanya tampil di aplikasi Android (html.bc-android-app). */}
              <div data-bc-login="brand" className="mb-3 hidden items-center justify-center gap-2.5">
                <Image src={BRAND_ICON_DARK} alt="" width={48} height={48} className="h-12 w-12 object-contain dark:hidden" />
                <Image src={BRAND_ICON} alt="" width={48} height={48} className="hidden h-12 w-12 object-contain dark:inline" />
                <span className="text-lg font-extrabold tracking-tight text-bc-violet">BahasaCerdas</span>
              </div>
              {tujuanBuku && (
                <Badge tone="info" className="mb-2" icon={<BookOpen size={14} aria-hidden="true" />}>Buku Interaktif SD</Badge>
              )}
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {tujuanBuku ? "Masuk untuk lanjut belajar" : "Selamat datang kembali!"}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {tujuanBuku ? "Aktivitas dari QR ini akan terbuka setelah kamu masuk."
                  : "Masuk ke BahasaCerdas untuk melanjutkan perjalanan belajar dan mengajar Anda."}
              </p>
              {kodeBuku && <p className="mt-2 text-xs text-bc-text-2">Kode buku: <code>{kodeBuku}</code></p>}
            </div>

            {recoveryMessage && <Alert tone="success" className="mb-4">{recoveryMessage}</Alert>}
            {error && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
                {error}
              </div>
            )}
            {offerAppReturn && (
              <a href="bahasacerdas://oauth/callback?flow=login&error=failed" data-bc-app-return
                className="mb-4 flex min-h-11 items-center justify-center rounded-xl border border-bc-line bg-bc-surface-2 px-4 text-sm font-bold text-bc-text">
                Kembali ke aplikasi BahasaCerdas
              </a>
            )}

            <button
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800"
            >
              {googleLoading ? (
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
              )}
              {googleLoading ? "Memproses..." : "Masuk dengan Google"}
            </button>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200 dark:border-slate-700" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-500 dark:bg-slate-900 dark:text-slate-400">atau masuk dengan email</span>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Email atau Username
                </label>
                <input
                  id="email"
                  type="text"
                  inputMode="email"
                  value={email}
                  onChange={(e) => { resumeAbort.current?.abort(); setEmail(e.target.value); }}
                  className={inputCls}
                  placeholder="nama@sekolah.sch.id atau username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Kata Sandi
                  </label>
                  <Button type="button" variant="quiet" size="sm" disabled={recoveryLoading || recoveryCooldown > 0 || loading} onClick={async () => {
                    const emailVal = email.trim();
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) { setError("Masukkan alamat email yang valid terlebih dahulu."); return; }
                    resumeAbort.current?.abort();
                    setRecoveryLoading(true);
                    setError("");
                    setRecoveryMessage("");
                    try {
                      const res = await fetch("/api/auth/forgot-password", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email: emailVal.toLowerCase() }),
                      });
                      const data = await res.json();
                      if (res.ok) {
                        setRecoveryMessage(data.message);
                        setRecoveryCooldown(60);
                      } else {
                        setError(data.error || "Gagal mengirim email pemulihan.");
                        if (res.status === 429) setRecoveryCooldown(Math.max(60, Number(res.headers.get("Retry-After")) || 60));
                      }
                    } catch { setError("Gagal mengirim email pemulihan. Silakan coba lagi."); }
                    finally { setRecoveryLoading(false); }
                  }}>
                    {recoveryLoading ? "Mengirim…" : recoveryCooldown > 0 ? `Kirim ulang (${recoveryCooldown} dtk)` : "Lupa kata sandi?"}
                  </Button>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => { resumeAbort.current?.abort(); setPassword(e.target.value); }}
                    className={`${inputCls} pr-11`}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300"
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-violet-600 accent-violet-600"
                />
                Ingat saya
              </label>

              <button
                type="submit"
                disabled={loading || cooldownSeconds > 0}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-700 text-base font-bold text-white shadow-lg shadow-violet-600/25 transition-all hover:from-violet-700 hover:to-violet-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:from-violet-500 dark:to-violet-600 dark:hover:from-violet-600 dark:hover:to-violet-700"
              >
                {loading ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                ) : (
                  <>
                    <LogIn className="h-5 w-5" />
                    {cooldownSeconds > 0 ? `Coba lagi dalam ${Math.ceil(cooldownSeconds / 60)} menit` : "Masuk Sekarang"}
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-5 text-center dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum punya akun?{" "}
                <Link href={registerWithNext} className={tujuanBuku ? buttonClass({ variant: "secondary", size: "md", className: "mt-2 w-full" })
                  : "font-semibold text-violet-600 hover:text-violet-700 hover:underline dark:text-violet-400"}>
                  Daftar sekarang
                </Link>
              </p>
            </div>
          </div>

          {/* Mobile: value cards compact (desktop tampil di kiri) */}
          {!tujuanBuku && <div data-bc-login="extras" className="mt-5 grid gap-2 lg:hidden">
            {valueCards.map((v) => (
              <div key={v.title} className="flex items-center gap-3 rounded-xl border border-slate-200/70 bg-white/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${v.tint}`}>
                  <v.icon size={17} />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{v.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{v.copy}</p>
                </div>
              </div>
            ))}
          </div>}
        </div>
      </div>

      {isArenaEntry && !isInstalled && (
        <div className="relative mx-auto mt-8 w-full max-w-md">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200"
          >
            <Smartphone size={18} /> Pasang aplikasi Arena
          </button>
          {guideOpen && <InstallGuide onClose={() => setGuideOpen(false)} />}
        </div>
      )}
    </div>
  );
}
