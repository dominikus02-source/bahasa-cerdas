"use client";

import { authErrorMessage } from "@/lib/auth/auth-error-message";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { validateRegistrationFields } from "@/lib/auth/registration-form";
import Link from "next/link";
import Image from "next/image";
import { GraduationCap, BookOpen, Compass, ArrowRight, ArrowLeft, Check, Eye, EyeOff, ShieldCheck, AlertTriangle } from "lucide-react";
import { registerUser } from "@/app/actions/register";
import { createClient } from "@/lib/supabase/client";
import { loginWithBrowserPassword } from "@/lib/auth/browser-password-login";
import { guestLearningHref } from "@/lib/auth/guest-learning";
import { isSafeNext } from "@/lib/auth/redirect";
import { tujuanBukuDariNext } from "@/lib/buku/akses";
import { BRAND_ICON, BRAND_ICON_DARK, BRAND_TAGLINE } from "@/lib/brand";
import BatikAccent from "@/components/decorations/BatikAccent";
import { useRoleUmumAvailable } from "@/components/auth/useRoleUmumAvailable";
import { parseRegisterRoleParam } from "@/lib/auth/register-role-param";

/**
 * REGISTER 4.0 — Role Gate 1.0
 *
 * Murid: Pilih Peran → Formulir → Konfirmasi Data (atau Google dari formulir).
 * Guru/Umum mempertahankan konfirmasi peran terpisah.
 * No default role — user MUST explicitly choose GURU, MURID, or (when the
 * server flag ENABLE_ROLE_UMUM is on) UMUM. No kategori question: the server
 * stores kategoriUmum = UMUM by default.
 * Account creation ONLY after final confirmation.
 */

type Role = "GURU" | "MURID" | "UMUM";

const STEPS = ["Pilih Peran", "Formulir", "Konfirmasi Peran", "Konfirmasi Data"];

const ROLE_CONFIG: Record<Role, {
  borderActive: string;
  bgLight: string;
  textActive: string;
  bgIcon: string;
  iconColor: string;
  label: string;
  formTitle: string;
  features: string[];
}> = {
  GURU: {
    borderActive: "border-emerald-500 dark:border-emerald-400",
    bgLight: "bg-emerald-50 dark:bg-emerald-500/10",
    textActive: "text-emerald-700 dark:text-emerald-300",
    bgIcon: "bg-emerald-100 dark:bg-emerald-500/20",
    iconColor: "text-emerald-600 dark:text-emerald-300",
    label: "Guru",
    formTitle: "Pendaftaran Guru",
    features: [
      "Buat Rencana Pembelajaran dengan AI",
      "Bank Soal & Kuis Game interaktif",
      "Kelola kelas dan pantau perkembangan siswa",
      "Akses Pusat Literasi & Komunitas Guru",
    ],
  },
  MURID: {
    borderActive: "border-violet-500 dark:border-violet-400",
    bgLight: "bg-violet-50 dark:bg-violet-500/10",
    textActive: "text-violet-700 dark:text-violet-300",
    bgIcon: "bg-violet-100 dark:bg-violet-500/20",
    iconColor: "text-violet-600 dark:text-violet-300",
    label: "Murid",
    formTitle: "Pendaftaran Murid",
    features: [
      "Belajar Bahasa Indonesia dengan Jalur Cerdas",
      "Latihan soal UKBI & TKA",
      "Ikuti permainan & raih prestasi",
      "Tulis karya dan bangun portofolio",
    ],
  },
  UMUM: {
    // Sentuhan warna merek BahasaCerdas (token tema, aman terang & gelap).
    borderActive: "border-bc-info",
    bgLight: "bg-bc-info-soft",
    textActive: "text-bc-info",
    bgIcon: "bg-bc-brand shadow-bc-glow",
    iconColor: "text-bc-on-brand",
    label: "Umum",
    formTitle: "Pendaftaran Umum",
    features: [
      "Ngobrol dan belajar bersama NARA",
      "Main gim kata dan kumpulkan XP",
      "Belajar bertahap lewat Jalur Cerdas",
      "Baca artikel dan beli karya di Toko Karya",
    ],
  },
};

const ROLE_CARDS = [
  // Urutan audiens: Umum, Murid, Guru. UMUM hanya tampil bila ENABLE_ROLE_UMUM aktif.
  { key: "UMUM" as const, icon: Compass, label: "Umum", sub: "Baca artikel dan temukan ide menulis" },
  { key: "MURID" as const, icon: BookOpen, label: "Murid", sub: "Ikuti kelas, kerjakan kuis, dan pantau progres" },
  { key: "GURU" as const, icon: GraduationCap, label: "Guru", sub: "Buat latihan dan pantau nilai kelas" },
];

function RoleIcon({ role, className }: { role: Role; className?: string }) {
  if (role === "GURU") return <GraduationCap className={className} />;
  if (role === "UMUM") return <Compass className={className} />;
  return <BookOpen className={className} />;
}

function StepBadge({ current, student }: { current: number; student: boolean }) {
  const labels = student ? STEPS.filter((_, index) => index !== 2) : STEPS;
  const visibleStep = student && current === 4 ? 3 : current;
  return (
    <div className="mb-6 flex items-center justify-center gap-2" role="navigation" aria-label="Langkah pendaftaran">
      {labels.map((s, i) => {
        const num = i + 1;
        const isActive = num === visibleStep;
        const isDone = num < visibleStep;
        return (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                isDone
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                  : isActive
                  ? "bg-violet-600 text-white dark:bg-violet-500"
                  : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
              }`}
              aria-label={`${num}. ${s}`}
              aria-current={isActive ? "step" : undefined}
            >
              {isDone ? <Check className="h-4 w-4" /> : num}
            </div>
            {i < labels.length - 1 && (
              <div
                className={`h-px w-6 md:w-10 ${
                  isDone ? "bg-emerald-300 dark:bg-emerald-600" : "bg-slate-200 dark:bg-slate-700"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [school, setSchool] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  const umumAvailable = useRoleUmumAvailable();
  const roleCards = ROLE_CARDS.filter((r) => r.key !== "UMUM" || umumAvailable);
  const isUmumRole = role === "UMUM";
  const isStudentRole = role === "MURID";
  const roleReady = !!role;
  // Tujuan setelah daftar (mis. tautan undangan JUMPA). Divalidasi isSafeNext.
  const [next, setNext] = useState("");
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n !== "/" && isSafeNext(n)) setNext(n);
    const authError = authErrorMessage(new URLSearchParams(window.location.search).get("error"));
    if (authError) setError(authError);
  }, []);
  // Preselect the role card from ?role= (UI only; user can still change it).
  useEffect(() => {
    const pre = parseRegisterRoleParam(new URLSearchParams(window.location.search).get("role"));
    if (!pre) return;
    if (pre === "UMUM" && !umumAvailable) return;
    setRole(pre);
  }, [umumAvailable]);
  const nextQuery = next ? `?next=${encodeURIComponent(next)}` : "";
  const backToLoginQuery = `${nextQuery}${nextQuery ? "&" : "?"}bc_app=1`;
  const [isMobileApp, setIsMobileApp] = useState(false);
  useEffect(() => {
    setIsMobileApp(
      new URLSearchParams(window.location.search).get("bc_app") === "1" ||
      "BahasaCerdasMobile" in window
    );
  }, []);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [invalidField, setInvalidField] = useState<"fullName" | "email" | "password" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const submissionInProgress = useRef(false);
  useEffect(() => {
    if (confirmationRequired) heading.current?.focus();
  }, [confirmationRequired]);

  const config = role ? ROLE_CONFIG[role] : null;

  const handleRoleSelect = (r: Role) => {
    setRole(r);
  };

  const goToStep2 = () => {
    if (!roleReady) return;
    setStep(2);
  };

  const goToStep3 = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roleReady || googleLoading) return;
    const invalid = validateRegistrationFields({ fullName, email, password });
    setInvalidField(invalid?.field ?? null);
    setError(invalid?.message ?? "");
    if (invalid) {
      const input = event.currentTarget.elements.namedItem(invalid.field);
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }
    setStep(isStudentRole ? 4 : 3);
  };

  const goToStep4 = () => {
    setStep(4);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role || !roleReady || submissionInProgress.current || googleLoading) return;
    const invalid = validateRegistrationFields({ fullName, email, password });
    if (invalid) {
      setInvalidField(invalid.field);
      setError(invalid.message);
      setStep(2);
      return;
    }

    submissionInProgress.current = true;
    setLoading(true);
    setError("");

    try {
      const normalizedEmail = email.trim().toLowerCase();

      const createRes = await fetch("/api/auth/create-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          fullName: fullName.trim(),
          role,
          bukuNext: tujuanBukuDariNext(next) ?? undefined,
        }),
      });

      const createData = await createRes.json().catch(() => null);
      if (createRes.status === 202 && createData?.code === "EMAIL_CONFIRMATION_REQUIRED") {
        setConfirmationRequired(true);
        return;
      }
      if (!createRes.ok || !createData) {
        const hint = createRes.status === 429
          ? "Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi."
          : "Pendaftaran belum dapat diproses. Coba lagi sebentar.";
        setError(createRes.status < 500 && typeof createData?.error === "string" ? createData.error : hint);
        setLoading(false);
        return;
      }

      // Sign in first: registerUser derives the account identity from the
      // verified server session (never from form data), so the session must
      // exist before the optional profile fields are saved.
      const loginResult = await loginWithBrowserPassword({
        email: normalizedEmail,
        password,
      });
      if (!loginResult.ok) {
        if (loginResult.requiresFounderMfa) {
          window.location.replace("/auth/verifikasi-founder");
          return;
        }
        setError(loginResult.error || "Akun berhasil dibuat. Silakan masuk.");
        setLoading(false);
        return;
      }

      // Akun Umum tidak punya data sekolah — langkah profil sekolah dilewati.
      if (role !== "UMUM") {
        const formData = new FormData();
        formData.set("role", role);
        if (school) formData.set("school", school);
        if (city) formData.set("city", city);
        if (province) formData.set("province", province);

        const result = await registerUser(formData);
        if (result?.error) {
          // The account and session already exist; profile fields are
          // supplementary and can be completed later in Pengaturan.
          console.warn("[register] profil sekolah belum tersimpan:", result.error);
        }
      }

      const redirectUrl =
        next || (role === "MURID" ? "/arena" : role === "UMUM" ? "/umum" : "/guru/beranda");
      window.location.href = redirectUrl;
    } catch {
      setError("Pendaftaran belum dapat diproses. Periksa koneksi internet kamu, lalu coba lagi.");
    } finally {
      submissionInProgress.current = false;
      setLoading(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-violet-500 focus:ring-2 focus:ring-violet-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-violet-500 dark:focus:ring-violet-500/25";

  // GOOGLE ROLE SELECTION (pre-OAuth intent): the user already confirmed an
  // explicit role in this wizard. Seal it server-side into a short-lived intent
  // cookie, then start Google OAuth — the callback consumes the intent exactly
  // once to provision the matching role. Existing accounts ignore the intent.
  const handleGoogleRegister = async () => {
    if (!role || !roleReady || googleLoading || submissionInProgress.current) return;
    setGoogleLoading(true);
    setError("");
    try {
      const intentRes = await fetch("/api/auth/role-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!intentRes.ok) {
        const data = await intentRes.json().catch(() => ({}));
        setError(data.error || "Gagal menyiapkan pendaftaran Google.");
        setGoogleLoading(false);
        return;
      }
      const baseUrl = isMobileApp
        ? window.location.origin
        : (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin || "https://www.bahasacerdas.com");
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", baseUrl);
      if (next) callbackUrl.searchParams.set("next", next);
      if (isMobileApp) callbackUrl.searchParams.set("bc_app", "1");
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          skipBrowserRedirect: isMobileApp,
        },
      });
      if (oauthError) {
        setError("Pendaftaran dengan Google belum berhasil. Coba lagi atau daftar dengan email.");
        setGoogleLoading(false);
      } else if (isMobileApp) {
        const bridge = (window as Window & {
          BahasaCerdasMobile?: { postMessage: (url: string) => void };
        }).BahasaCerdasMobile;
        if (bridge && data.url) {
          bridge.postMessage(data.url);
          // Browser sistem mengambil alih; bila ditutup tanpa selesai, tombol harus bisa dipakai lagi.
          setGoogleLoading(false);
        } else {
          setError("Pendaftaran Google harus dibuka melalui aplikasi BahasaCerdas.");
          setGoogleLoading(false);
        }
      }
    } catch {
      setError("Pendaftaran dengan Google belum berhasil. Periksa koneksi atau daftar dengan email.");
      setGoogleLoading(false);
    }
  };

  const googleRegisterButton = (student = false) => (
    <Button type="button" variant="secondary" size="lg" block onClick={handleGoogleRegister}
      loading={googleLoading} disabled={loading}>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>{/* warna-izin: identitas resmi Google */}
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>{/* warna-izin: identitas resmi Google */}
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>{/* warna-izin: identitas resmi Google */}
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>{/* warna-izin: identitas resmi Google */}
      </svg>
      {googleLoading ? "Menyiapkan Google…" : student ? "Daftar dengan Google" : `Daftar dengan Google sebagai ${config?.label}`}
    </Button>
  );

  const valueCards = [
    { icon: GraduationCap, tint: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300", title: "Untuk Guru", copy: "Mengajar, membuat materi, kelola kelas, dan pantau perkembangan siswa." },
    { icon: BookOpen, tint: "bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300", title: "Untuk Murid", copy: "Belajar, berlatih, selesaikan tantangan, dan raih prestasi." },
    { icon: ShieldCheck, tint: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300", title: "Aman & Terpercaya", copy: "Data Anda terlindungi dengan standar keamanan terbaik." },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-white via-indigo-50/60 to-violet-50 px-4 py-8 dark:from-slate-950 dark:via-[#0b1220] dark:to-[#1e1b4b]">
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-violet-200/40 blur-3xl dark:bg-violet-900/20" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-teal-100/50 blur-3xl dark:bg-teal-900/10" />
      <BatikAccent />

      <div className="relative mx-auto mb-6 flex w-full max-w-6xl">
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
      </div>

      <div className="relative mx-auto grid grid-cols-1 w-full max-w-6xl items-start gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="order-2 lg:order-1 lg:sticky lg:top-8">
          <Link href="/" className="inline-flex items-center gap-4" aria-label="Beranda BahasaCerdas">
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
            Bergabung dengan ekosistem yang menghubungkan guru, murid, pembelajaran, dan komunitas Bahasa Indonesia.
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
        </div>

        <div className="order-1 lg:order-2">
          <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 md:p-8">
            {confirmationRequired ? (
              <div className="space-y-4 text-center">
                <h2 ref={heading} tabIndex={-1} className="text-xl font-bold text-bc-text">Periksa email</h2>
                <p className="break-all text-sm text-bc-text-2">{email.trim().toLowerCase()}</p>
                {role === "MURID" && (
                  <p className="text-sm text-bc-text-2">Nggak perlu menunggu email untuk mencoba latihan.</p>
                )}
                <Alert tone="info" className="text-left">
                  Buka tautan konfirmasi di email. Jika belum terlihat, cek folder Spam.
                  {role === "MURID" && " Setelah email dikonfirmasi, pilih Murid dan ikuti petunjuk pemeriksaan akun bersama orang tua atau wali."}
                </Alert>
                {role === "MURID" && (
                  <Link href={guestLearningHref(next, isMobileApp, true)} className={buttonClass({ block: true })}>
                    Mulai belajar dulu
                  </Link>
                )}
                <Link href={`/login${isMobileApp ? backToLoginQuery : nextQuery}`} className={buttonClass({ block: true, variant: role === "MURID" ? "secondary" : "primary" })}>
                  Buka halaman masuk
                </Link>
                <Button type="button" variant="quiet" onClick={() => {
                  setConfirmationRequired(false);
                  setPassword("");
                  setShowPassword(false);
                  setStep(2);
                }}>
                  Perbaiki alamat email
                </Button>
              </div>
            ) : (
              <>
                <div className="mb-2 text-center">
                  <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Mulai Perjalanan Anda</h2>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                    {step === 1 ? "Pendaftaran gratis. Pilih peran sesuai kebutuhanmu." : "Buat akun BahasaCerdas untuk mulai belajar atau mengajar."}
                  </p>
                </div>

                <StepBadge current={step} student={isStudentRole} />

                {error && (
                  <Alert tone="danger" className="mb-4">{error}</Alert>
                )}

                {step === 1 && (
                  <div className="mb-5 space-y-2 rounded-2xl border border-bc-line bg-bc-field p-3">
                    <p className="text-sm font-bold text-bc-text">Murid? Langsung belajar dulu.</p>
                    <p className="text-xs text-bc-text-2">Coba 3 soal tanpa akun. Nilai latihan tamu tidak disimpan.</p>
                    <Link href={guestLearningHref(next, isMobileApp)} prefetch={false}
                      className={buttonClass({ block: true, variant: "murid" })}>
                      Mulai belajar tanpa akun
                    </Link>
                  </div>
                )}

                {/* Step 1: Pilih Peran */}
                {step === 1 && (
                  <div className="space-y-6">
                    <div className="text-center">
                      <span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-4 py-2 text-sm font-medium text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                        Pilih jenis akun kamu
                      </span>
                    </div>

                    <div
                      className={`grid gap-3 md:gap-4 ${roleCards.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}
                      role="radiogroup"
                      aria-label="Pilih jenis akun"
                    >
                      {roleCards.map((r) => {
                        const c = ROLE_CONFIG[r.key];
                        const active = role === r.key;
                        return (
                          <button
                            key={r.key}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            data-role={r.key}
                            onClick={() => handleRoleSelect(r.key)}
                            className={`relative flex flex-col items-center gap-3 rounded-2xl border-2 p-4 transition-all active:scale-[0.98] md:p-6 ${
                              active
                                ? `${c.borderActive} ${c.bgLight} shadow-lg`
                                : "border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600"
                            }`}
                          >
                            {active && (
                              <div className="absolute right-2 top-2">
                                <div className={`flex h-6 w-6 items-center justify-center rounded-full ${c.bgIcon}`}>
                                  <Check className={`h-4 w-4 ${c.iconColor}`} />
                                </div>
                              </div>
                            )}
                            <div className={`flex h-14 w-14 items-center justify-center rounded-2xl md:h-16 md:w-16 ${active ? c.bgIcon : "bg-slate-100 dark:bg-slate-700/50"}`}>
                              <r.icon className={`h-7 w-7 md:h-8 md:w-8 ${active ? c.iconColor : "text-slate-400 dark:text-slate-500"}`} />
                            </div>
                            <span className={`text-base font-bold md:text-lg ${active ? c.textActive : "text-slate-700 dark:text-slate-200"}`}>
                              {r.label}
                            </span>
                            <span className="text-center text-[11px] text-slate-500 dark:text-slate-400 md:text-xs">{r.sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={goToStep2}
                      disabled={!role}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-700 text-base font-bold text-white shadow-lg shadow-violet-600/25 transition-all hover:from-violet-700 hover:to-violet-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:from-violet-500 dark:to-violet-600 dark:hover:from-violet-600 dark:hover:to-violet-700"
                    >
                      Lanjut
                      <ArrowRight className="h-5 w-5" />
                    </button>
                  </div>
                )}



                {/* Step 2: Formulir */}
                {step === 2 && config && (
                  <form method="post" onSubmit={goToStep3} noValidate className="space-y-4">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setStep(1)} className="text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300" aria-label="Kembali ke pilihan peran">
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${config.bgLight} ${config.textActive}`}>
                        {role && <RoleIcon role={role} className="h-4 w-4" />}
                        {config.formTitle}
                      </span>
                    </div>

                    {isStudentRole && (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-bc-field p-3 text-sm text-bc-text-2">
                          <p className="font-semibold text-bc-text">Belum bersama orang tua? Tidak apa-apa.</p>
                          <p className="mt-1">Coba 3 soal sekarang tanpa akun. Untuk mengaktifkan akun, membuka kelas dan menyimpan nilai, pemeriksaan usia dan persetujuan wali tetap diperlukan.</p>
                          <Link href={guestLearningHref(next, isMobileApp)} className={buttonClass({ block: true, variant: "murid", className: "mt-3" })}>Mulai belajar tanpa akun</Link>
                        </div>
                        {googleRegisterButton(true)}
                        <p className="text-center text-sm text-bc-text-2">atau daftar dengan email</p>
                      </div>
                    )}

                    <div>
                      <label htmlFor="fullName" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Nama Lengkap
                      </label>
                      <Input
                        id="fullName"
                        name="fullName"
                        variant="bc"
                        aria-invalid={invalidField === "fullName" || undefined}
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        maxLength={100}
                        placeholder={role === "GURU" ? "Drs. Siti Rahayu, M.Pd." : "Ahmad Rizki"}
                        autoComplete="name"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Email
                      </label>
                      <Input
                        id="email"
                        name="email"
                        variant="bc"
                        aria-invalid={invalidField === "email" || undefined}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@contoh.com"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={255}
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <Input
                          id="password"
                          name="password"
                          variant="bc"
                          aria-invalid={invalidField === "password" || undefined}
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="pr-12"
                          placeholder="Minimal 8 karakter"
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          aria-describedby="password-help"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300"
                          aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                      <p id="password-help" className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        Gunakan minimal 8 karakter dan jangan bagikan kata sandimu.
                      </p>
                    </div>

                    {/* Akun Umum tidak terkait sekolah: kolom sekolah disembunyikan. */}
                    {!isUmumRole && (
                    <details open={isStudentRole ? undefined : true} className="space-y-3">
                    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-bc-text">
                      Informasi sekolah (opsional)
                    </summary>

                    <div>
                      <label htmlFor="school" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Asal Sekolah
                      </label>
                      <input
                        id="school"
                        type="text"
                        value={school}
                        onChange={(e) => setSchool(e.target.value)}
                        className={inputCls}
                        placeholder={role === "GURU" ? "SMA Negeri 1 Jakarta" : "SMP Negeri 2 Bandung"}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="city" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                          Kota/Kabupaten
                        </label>
                        <input
                          id="city"
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className={inputCls}
                          placeholder="Jakarta"
                        />
                      </div>
                      <div>
                        <label htmlFor="province" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                          Provinsi
                        </label>
                        <input
                          id="province"
                          type="text"
                          value={province}
                          onChange={(e) => setProvince(e.target.value)}
                          className={inputCls}
                          placeholder="DKI Jakarta"
                        />
                      </div>
                    </div>
                    </details>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="h-12 flex-1 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Kembali
                      </button>
                      <Button type="submit" variant={isStudentRole ? "murid" : "primary"} size="lg"
                        className="flex-1" disabled={googleLoading}>
                        Tinjau data <ArrowRight className="h-5 w-5" aria-hidden />
                      </Button>
                    </div>
                  </form>
                )}

                {/* Step 3: Konfirmasi Peran */}
                {step === 3 && config && role && (
                  <div className="space-y-5">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setStep(2)} className="text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300" aria-label="Kembali ke formulir">
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Konfirmasi Peran</span>
                    </div>

                    <div className={`rounded-2xl border-2 p-5 ${config.borderActive} ${config.bgLight}`}>
                      <div className="flex items-center gap-3">
                        <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${config.bgIcon}`}>
                          <RoleIcon role={role} className={`h-6 w-6 ${config.iconColor}`} />
                        </div>
                        <div>
                          <p className="text-lg font-bold text-slate-900 dark:text-white">
                            Akun {config.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Peran ini menentukan pengalaman kamu di BahasaCerdas</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dengan akun ini, kamu bisa:</p>
                      {config.features.map((f) => (
                        <div key={f} className="flex items-start gap-2.5">
                          <div className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${config.bgIcon}`}>
                            <Check className={`h-3 w-3 ${config.iconColor}`} />
                          </div>
                          <span className="text-sm text-slate-600 dark:text-slate-300">{f}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        Pilihan peran ini menentukan pengalaman kamu. Kamu bisa menghubungi dukungan untuk mengubah peran nanti.
                      </p>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="h-12 flex-1 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Kembali
                      </button>
                      <button
                        type="button"
                        onClick={goToStep4}
                        className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-700 font-bold text-white shadow-lg shadow-violet-600/25 transition-all hover:from-violet-700 hover:to-violet-800 active:scale-[0.99] dark:from-violet-500 dark:to-violet-600 dark:hover:from-violet-600 dark:hover:to-violet-700"
                      >
                        Konfirmasi Peran
                        <ArrowRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 4: Konfirmasi Data */}
                {step === 4 && config && role && (
                  <form method="post" onSubmit={handleRegister} className="space-y-5">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setStep(isStudentRole ? 2 : 3)} className="text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300" aria-label={isStudentRole ? "Kembali ke formulir" : "Kembali ke konfirmasi peran"}>
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Konfirmasi Data</span>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Pastikan data kamu sudah benar sebelum membuat akun.
                    </p>

                    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Peran</span>
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${config.bgLight} ${config.textActive}`}>
                          <RoleIcon role={role} className="h-3 w-3" />
                          {config.label}
                        </span>
                      </div>
                      <div className="h-px bg-slate-200 dark:bg-slate-700" />
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Nama</span>
                        <span className="min-w-0 break-words text-right text-sm font-semibold text-bc-text">{fullName.trim() || "-"}</span>
                      </div>
                      <div className="h-px bg-slate-200 dark:bg-slate-700" />
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Email</span>
                        <span className="min-w-0 break-all text-right text-sm font-semibold text-bc-text">{email.trim() || "-"}</span>
                      </div>
                      {!isUmumRole && school && (
                        <>
                          <div className="h-px bg-slate-200 dark:bg-slate-700" />
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Sekolah</span>
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">{school}</span>
                          </div>
                        </>
                      )}
                      {!isUmumRole && (city || province) && (
                        <>
                          <div className="h-px bg-slate-200 dark:bg-slate-700" />
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Lokasi</span>
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {[city, province].filter(Boolean).join(", ")}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(isStudentRole ? 2 : 3)}
                        className="h-12 flex-1 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Kembali
                      </button>
                      <Button type="submit" variant={isStudentRole ? "murid" : "primary"} size="lg"
                        loading={loading} disabled={googleLoading} className="flex-1">
                        {loading ? "Memproses…" : "Buat akun"}
                      </Button>
                    </div>

                    {!isStudentRole && (
                      <div className="space-y-3">
                        <p className="text-center text-sm text-bc-text-2">atau</p>
                        {googleRegisterButton()}
                      </div>
                    )}
                  </form>
                )}

                <div className="mt-6 border-t border-slate-100 pt-5 text-center dark:border-slate-800">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Sudah punya akun?{" "}
                    <Link
                      href={`/login${isMobileApp ? backToLoginQuery : nextQuery}`}
                      className="font-semibold text-violet-600 hover:text-violet-700 hover:underline dark:text-violet-400"
                    >
                      Masuk
                    </Link>
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="mt-5 grid gap-2 lg:hidden">
            {valueCards.map((v) => (
              <div key={v.title} className="flex items-center gap-3 rounded-xl border border-slate-200/70 bg-white/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${v.tint}`}>
                  <v.icon size={15} />
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{v.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{v.copy}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="relative mt-8 text-center text-xs text-slate-400 dark:text-slate-600">
        BahasaCerdas — {BRAND_TAGLINE}
      </p>
    </div>
  );
}
