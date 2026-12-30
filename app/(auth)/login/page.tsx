"use client";

import { authErrorMessage } from "@/lib/auth/auth-error-message";
import { Alert } from "@/components/ui/alert";
import { guestLearningHref } from "@/lib/auth/guest-learning";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isAuthEmail } from "@/lib/auth/registration-form";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Eye, EyeOff, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resumeLoginSession } from "@/lib/auth/resume-login-session";
import { loginWithBrowserPassword } from "@/lib/auth/browser-password-login";
import { pendingStudentRoleHref } from "@/lib/auth/pending-student-registration";
import { isSafeNext, resolvePostAuthDestinationForUser } from "@/lib/auth/redirect";
import { bacaMfaHref } from "@/lib/auth/baca-sso-navigation";
import { BRAND_ICON, BRAND_ICON_DARK } from "@/lib/brand";
import styles from "./login.module.css";
import { SwRegister } from "@/components/SwRegister";
import { InstallGuide } from "@/components/InstallGuide";

// The SSR form cannot be submitted until its React handlers are attached.
const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export default function LoginPage() {
  const formReady = useSyncExternalStore(subscribeReady, clientReady, serverReady);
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
  const [recoveryHint, setRecoveryHint] = useState(false);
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
  const emailInput = useRef<HTMLInputElement>(null);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [next, setNext] = useState("");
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
    if (params.get("reset") === "request") {
      setRecoveryHint(true);
      emailInput.current?.focus();
    }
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

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    resumeAbort.current?.abort(); // explicit login wins over an in-flight cold-start probe
    if (cooldownSeconds > 0 || loading || googleLoading) return;
    setRecoveryMessage("");
    setRecoveryHint(false);
    if (!isAuthEmail(email)) {
      setEmailInvalid(true);
      setError("Masukkan alamat email yang dipakai saat mendaftar, bukan nama pengguna.");
      emailInput.current?.focus();
      return;
    }
    setEmailInvalid(false);
    if (!password) {
      setError("Masukkan kata sandi akunmu.");
      const input = e.currentTarget.elements.namedItem("password");
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }
    setLoading(true);
    setError("");

    try {
      const result = await loginWithBrowserPassword({ email, password });
      if (!result.ok) {
        if (result.needsStudentApproval) {
          window.location.replace(pendingStudentRoleHref(next || (isArenaEntry ? "/arena" : ""), isMobileApp));
          return;
        }
        if (result.requiresFounderMfa) {
          window.location.replace(bacaMfaHref(next));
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
    } catch {
      setError("Belum bisa masuk. Periksa koneksi internet kamu, lalu coba lagi.");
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

  return (
    <div className={`relative min-h-screen bg-[var(--bc-login-canvas)] px-4 py-4 dark:bg-slate-950 sm:py-6 ${isArenaEntry ? "" : styles.web}`}>
      {isArenaEntry && <SwRegister />}
      {!isArenaEntry && (
        <header data-bc-login="back" className="relative mx-auto mb-4 flex w-full max-w-5xl items-center justify-between gap-3 border-b border-slate-200 pb-2 dark:border-slate-800 sm:mb-6">
          <Link href="/" aria-label="BahasaCerdas, kembali ke beranda" className="flex min-h-11 min-w-0 items-center">
            <Image src="/brand/login/wordmark.webp" alt="BahasaCerdas" width={420} height={131} unoptimized className="h-auto w-32 rounded-md dark:bg-white sm:w-40" />
          </Link>
          <Link href="/" className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-[var(--bc-login-blue-hover)] hover:bg-bc-violet-soft rounded-bc-sm px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bc-focus dark:text-indigo-300">
            Beranda
          </Link>
        </header>
      )}

      <div data-bc-login="grid" className={`relative mx-auto grid w-full grid-cols-1 ${isArenaEntry ? "max-w-md" : styles.webGrid}`}>
        {!isArenaEntry && (
          <aside data-bc-login="hero" aria-label="Pintu Kata" className={styles.hero}>
            <p className={styles.eyebrow}>Ekosistem Pembelajaran Bahasa Indonesia</p>
            <p className={styles.headline}>
              Satu pintu, seribu kemampuan <strong>berbahasa.</strong>
            </p>
            <div aria-hidden="true" data-bc-login-art className={styles.art} />
          </aside>
        )}
        {/* ── LOGIN CARD ── */}
        <div data-bc-login="card" className="min-w-0">
          <div data-bc-login="panel" className={`mx-auto w-full max-w-md rounded-3xl border border-slate-200/80 bg-white px-4 py-5 shadow-lg shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 sm:p-7 ${isArenaEntry ? "" : styles.panel}`}>
            <div className="mb-4">
              {/* Merek ringkas: hanya tampil di aplikasi Android (html.bc-android-app). */}
              <div data-bc-login="brand" className="mb-3 hidden items-center justify-center gap-2.5">
                <Image src={BRAND_ICON_DARK} alt="" width={48} height={48} className="h-12 w-12 object-contain dark:hidden" />
                <Image src={BRAND_ICON} alt="" width={48} height={48} className="hidden h-12 w-12 object-contain dark:inline" />
                <span className="text-lg font-extrabold tracking-tight text-bc-violet">BahasaCerdas</span>
              </div>
              <h2 className={`text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white ${isArenaEntry ? "" : styles.title}`}>
                {isArenaEntry ? "Selamat datang kembali!" : "Selamat datang!"}
              </h2>
              {!isArenaEntry && (
                <p data-bc-login="extras" className="mt-2 text-sm text-bc-text-2">
                  Lanjutkan belajar, mengajar, atau berkarya.
                </p>
              )}
            </div>

            {recoveryHint && <Alert tone="info" className="mb-4">Masukkan email akunmu, lalu pilih Lupa kata sandi untuk meminta tautan baru.</Alert>}
            {recoveryMessage && <Alert tone="success" className="mb-4">{recoveryMessage}</Alert>}
            {error && (
              <Alert tone="danger" className="mb-4">{error}</Alert>
            )}
            {offerAppReturn && (
              <a href="bahasacerdas://oauth/callback?flow=login&error=failed" data-bc-app-return
                className="mb-4 flex min-h-11 items-center justify-center rounded-xl border border-bc-line bg-bc-surface-2 px-4 text-sm font-bold text-bc-text">
                Kembali ke aplikasi BahasaCerdas
              </a>
            )}

            {!offerAppReturn && (
              <Link href={guestLearningHref(next, isMobileApp)}
                className={buttonClass({ variant: "secondary", size: "md", block: true, className: "mb-3" })}>
                Coba latihan tanpa akun
              </Link>
            )}

            <button
              onClick={handleGoogleLogin}
              disabled={!formReady || googleLoading || loading}
              className="flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800"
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
              {googleLoading ? "Memproses..." : "Lanjutkan dengan Google"}
            </button>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200 dark:border-slate-700" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-500 dark:bg-slate-900 dark:text-slate-400">atau dengan email</span>
              </div>
            </div>

            <form method="post" onSubmit={handleLogin} noValidate aria-busy={!formReady} className="space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Email
                </label>
                <Input
                  id="email"
                  disabled={!formReady}
                  ref={emailInput}
                  variant="bc"
                  type="email"
                  inputMode="email"
                  aria-invalid={emailInvalid || undefined}
                  aria-describedby="login-email-help"
                  value={email}
                  onChange={(e) => {
                    resumeAbort.current?.abort();
                    setEmail(e.target.value);
                    if (emailInvalid) {
                      setEmailInvalid(false);
                      setError("");
                    }
                  }}
                  placeholder="nama@contoh.com"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
                <p id="login-email-help" className="mt-1 text-xs leading-relaxed text-bc-text-2">Gunakan email yang dipakai saat mendaftar.</p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Kata Sandi
                  </label>
                  <Button type="button" variant="quiet" size="sm" disabled={!formReady || recoveryLoading || recoveryCooldown > 0 || loading} onClick={async () => {
                    setRecoveryHint(false);
                    const emailVal = email.trim();
                     if (!isAuthEmail(emailVal)) {
                       setEmailInvalid(true);
                       setError("Isi email akunmu dulu untuk mengirim tautan pemulihan.");
                       emailInput.current?.focus();
                       return;
                     }
                     setEmailInvalid(false);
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
                  <Input
                    id="password"
                    name="password"
                    disabled={!formReady}
                    variant="bc"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => { resumeAbort.current?.abort(); setPassword(e.target.value); }}
                    className="pr-12"
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    disabled={!formReady}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300"
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={!formReady || loading || googleLoading || cooldownSeconds > 0}
                className={`flex h-12 w-full items-center justify-center rounded-xl px-3 text-base font-bold text-white shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bc-focus disabled:cursor-not-allowed disabled:opacity-60 ${isArenaEntry ? "bg-[var(--bc-login-blue)] hover:bg-[var(--bc-login-blue-hover)] dark:bg-indigo-600 dark:hover:bg-indigo-700" : styles.submit}`}
              >
                {loading ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                ) : (
                  <>
                    {cooldownSeconds > 0 ? `Coba lagi dalam ${Math.ceil(cooldownSeconds / 60)} menit` : "Masuk"}
                  </>
                )}
              </button>
            </form>

            <div className="mt-3 border-t border-slate-100 pt-2 text-center dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum punya akun?{" "}
                <Link href={registerWithNext} className="inline-flex min-h-11 items-center font-semibold text-[var(--bc-login-blue-hover)] underline underline-offset-2 dark:text-indigo-300">
                  Daftar
                </Link>
              </p>

            </div>
          </div>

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
