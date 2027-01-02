"use client";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { loginWithBrowserPassword } from "@/lib/auth/browser-password-login";
import { BC_ORIGIN, JUNIOR_ACCESS, JUNIOR_REGISTER } from "@/lib/arena-junior/domain";
import Link from "next/link";
import { LandingArt } from "../art";
import { JuniorBrand } from "../brand";
import styles from "../landing.module.css";

export function JuniorPasswordForm({periksa=false,artRoot}: {periksa?:boolean;artRoot?:string}) {
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [ready,setReady] = useState(false);
  useEffect(()=>setReady(true),[]);
  async function masuk(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || !ready) return;
    setBusy(true);setError("");
    try {
      if (process.env.NEXT_PUBLIC_E2E_LOCAL_AUTH === "1") {
        const result = await loginWithBrowserPassword({email,password});
        if (!result.ok) {setError("Akun belum dapat diverifikasi."); return;}
      } else {
        const { error } = await createClient().auth.signInWithPassword({ email: email.trim().toLowerCase(),password });
        if (error) {setError("Akun belum dapat diverifikasi. Periksa email dan kata sandi, lalu coba lagi."); return;}
      }
      // Same host, fixed destination. No user-controlled redirect, raw tokens,
      // new account, role inference, or cross-domain session handoff.
      window.location.replace(JUNIOR_ACCESS);
    } catch {setError("Belum bisa masuk. Silakan coba lagi.");}
    finally {setBusy(false);}
  }
  return <main className={styles.center} id="main-content"><div className={styles.signHero}><aside className={styles.signArt}>{artRoot?<LandingArt root={artRoot} name="cerdas" alt="Cerdas menyambutmu" priority/>:<JuniorBrand/>}<p>Selamat datang, Sahabat Kata!</p></aside><Card variant="surface" className={styles.signCard}>
    <JuniorBrand />
    <h1>Masuk ke Junior</h1>
    <p>Gunakan akun BahasaCerdas yang sudah dimiliki. Junior memakai sesi masuk terpisah pada perangkat ini.</p>
    {periksa && <p className={styles.error} role="status">Akses belum dapat diverifikasi. Masuk atau minta bantuan guru dan pendamping.</p>}
    <form method="post" onSubmit={masuk} className={styles.form}>
      <label>Email<Input variant="bc" autoComplete="username" type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
      <label>Kata sandi<Input variant="bc" autoComplete="current-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <Button variant="primary" block size="lg" disabled={!ready} loading={busy}>Masuk</Button>
    </form>
    <p className="mt-5 text-sm">Akun Google atau bantuan masuk: buka <a href={BC_ORIGIN} className="underline font-semibold">BahasaCerdas</a>. Masuk lintas situs belum diaktifkan.</p>
  <p className="mt-3 text-sm">Belum memiliki akun? <Link href={JUNIOR_REGISTER} prefetch={false} className="underline font-semibold">Daftar</Link></p>
  </Card></div></main>;
}
