"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { changeRecoveredPassword, establishRecovery, readRecoveryTokens } from "@/lib/auth/recovery-session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff, KeyRound, CheckCircle, AlertCircle, ArrowLeft } from "lucide-react";

// The server sends an implicit recovery link. Keep it in an isolated, in-memory
// auth client rather than the shared PKCE login client/cookies.
export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const router = useRouter();

  const [signoutWarning, setSignoutWarning] = useState(false);
  const recovery = useRef<{
    auth: ReturnType<typeof createClient>["auth"];
    ready: Promise<string | null>;
  } | null>(null);
  const userId = useRef<string | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    // Save the one recovery operation across React's development effect replay.
    // Remove fragment credentials before creating any client or navigating.
    if (!recovery.current) {
      const tokens = readRecoveryTokens(window.location.search, window.location.hash);
      if (window.location.hash) {
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!tokens || !url || !key) { setRecoveryFailed(true); return; }
      try {
        const { auth } = createClient(url, key, {
          auth: {
            flowType: "implicit",
            storageKey: "bc-password-recovery-isolated",
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        });
        recovery.current = { auth, ready: establishRecovery(auth, tokens) };
      } catch { setRecoveryFailed(true); return; }
    }

    let active = true;
    const timeout = window.setTimeout(() => {
      active = false;
      setRecoveryFailed(true);
    }, 15_000);
    void recovery.current.ready.then(id => {
      if (!active) return;
      window.clearTimeout(timeout);
      if (!id) { setRecoveryFailed(true); return; }
      userId.current = id;
      setRecoveryReady(true);
    });
    return () => { active = false; window.clearTimeout(timeout); };
  }, []);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryReady || recoveryFailed || !recovery.current || !userId.current || submitting.current || success) return;
    if (password.length < 8) {
      setError("Kata sandi minimal 8 karakter");
      return;
    }
    if (password !== confirm) {
      setError("Kata sandi tidak cocok");
      return;
    }

    submitting.current = true;
    setLoading(true);
    setError("");
    try {
      const outcome = await changeRecoveredPassword(recovery.current.auth, userId.current, password);
      if (outcome === "invalid") {
        userId.current = null;
        setRecoveryReady(false);
        setRecoveryFailed(true);
      } else if (outcome === "failed") {
        setError("Gagal mengubah kata sandi. Silakan coba lagi atau minta tautan baru.");
      } else {
        userId.current = null;
        setSignoutWarning(outcome === "changed-signout-failed");
        setSuccess(true);
        setPassword("");
        setConfirm("");
      }
    } finally {
      setLoading(false);
      submitting.current = false;
    }
  };

  // ── EXPIRED / INVALID RECOVERY LINK ──
  if (recoveryFailed && !recoveryReady) {
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const isExchangeFailed = params?.get("error") === "exchange_failed";

    return (
      <div className="min-h-screen flex items-center justify-center bg-bc-bg text-bc-text relative overflow-hidden px-4">

        <div className="relative z-10 w-full max-w-md">
          <Card variant="surface" className="p-6 md:p-8">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-bc-danger-soft flex items-center justify-center mx-auto mb-4">
                <AlertCircle size={32} className="text-bc-danger" />
              </div>
              <h1 className="text-2xl font-bold text-bc-text mb-2">Tautan Tidak Valid</h1>
              <p className="text-sm text-bc-text-2 mb-2">
                {isExchangeFailed
                  ? "Gagal memverifikasi link reset. Tautan mungkin sudah kedaluwarsa."
                  : "Tautan reset password sudah tidak valid atau sudah kedaluwarsa."}
              </p>
              <p className="text-xs text-bc-text-3 mb-6">
                Silakan minta tautan pemulihan kata sandi baru dari halaman login.
              </p>
              <div className="space-y-2">
                <Button
                  onClick={() => router.push("/login?reset=request")}
                  variant="primary" className="w-full h-12"
                >
                  Minta Tautan Reset Baru
                </Button>
                <Button
                  onClick={() => router.push("/login")}
                  className="w-full h-10 rounded-xl"
                  variant="legacy-ghost"
                >
                  <ArrowLeft size={16} className="mr-2" />
                  Kembali ke halaman masuk
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // ── LOADING RECOVERY SESSION ──
  if (!recoveryReady && !recoveryFailed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bc-bg text-bc-text relative overflow-hidden px-4">

        <div className="relative z-10 w-full max-w-md">
          <Card variant="surface" className="p-6 md:p-8">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-bc-violet-soft flex items-center justify-center mx-auto mb-4 animate-pulse">
                <KeyRound size={32} className="text-bc-violet" />
              </div>
              <h1 className="text-2xl font-bold text-bc-text mb-2">Memverifikasi Tautan...</h1>
              <p className="text-sm text-bc-text-2">Mohon tunggu sebentar.</p>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // ── SUCCESS STATE ──
  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bc-bg text-bc-text relative overflow-hidden px-4">

        <div className="relative z-10 w-full max-w-md">
          <Card variant="surface" className="p-6 md:p-8">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-bc-success-soft flex items-center justify-center mx-auto mb-4">
                <CheckCircle size={32} className="text-bc-success" />
              </div>
              <h1 className="text-2xl font-bold text-bc-text mb-2">Kata Sandi Berhasil Diubah!</h1>
              <p className="text-sm text-bc-text-2 mb-6">
                Silakan masuk kembali dengan kata sandi baru.
              </p>
              {signoutWarning && <p role="status" className="text-xs text-bc-text-2 mb-4">Jika masih masuk di perangkat lain, keluar dari perangkat tersebut.</p>}
              <Button
                onClick={() => router.replace("/login?reset=success")}
                variant="primary" className="w-full h-12"
              >
                Masuk ke BahasaCerdas
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // ── PASSWORD RESET FORM ──
  return (
    <div className="min-h-screen flex items-center justify-center bg-bc-bg text-bc-text relative overflow-hidden px-4">

      <div className="relative z-10 w-full max-w-md">
        <Card variant="surface" className="p-6 md:p-8">
          <div className="text-center mb-6">
            <div className="w-16 h-16 rounded-full bg-bc-violet-soft flex items-center justify-center mx-auto mb-4">
              <KeyRound size={32} className="text-bc-violet" />
            </div>
            <h1 className="text-2xl font-bold text-bc-text mb-1">Atur Kata Sandi Baru</h1>
            <p className="text-sm text-bc-text-2">Masukkan kata sandi baru untuk akun kamu</p>
          </div>

          <form onSubmit={handleReset} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-xl bg-bc-danger-soft border border-bc-danger p-3 text-sm text-bc-danger flex items-start gap-2">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                {error}
              </div>
            )}

            <div>
              <label htmlFor="recovery-password" className="block text-sm font-semibold text-bc-text mb-1.5">
                Kata Sandi Baru
              </label>
              <div className="relative">
                <Input variant="bc"
                  id="recovery-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-bc-line px-4 py-3 pr-11 text-sm focus:border-bc-focus focus:outline-none transition-colors"
                  placeholder="Minimal 8 karakter"
                  aria-describedby="password-hint"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-bc-text-3 hover:text-bc-text transition-colors"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <p id="password-hint" className="text-sm text-bc-text-2">Gunakan minimal 8 karakter. Gabungkan kata, angka, dan simbol agar lebih kuat.</p>
            <div>
              <label htmlFor="recovery-confirm" className="block text-sm font-semibold text-bc-text mb-1.5">
                Konfirmasi Kata Sandi
              </label>
              <Input variant="bc"
                id="recovery-confirm"
                type={showPassword ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-xl border border-bc-line px-4 py-3 text-sm focus:border-bc-focus focus:outline-none transition-colors"
                placeholder="Ketik ulang password"
                required
                autoComplete="new-password"
              />
              {confirm && password !== confirm && (
                <p className="text-xs text-bc-danger mt-1">Kata Sandi tidak cocok</p>
              )}
            </div>

            <Button
              type="submit"
              disabled={loading || !password || !confirm}
              variant="primary" className="w-full h-12"
            >
              {loading ? "Menyimpan..." : "Ubah Kata Sandi"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
