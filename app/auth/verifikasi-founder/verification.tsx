"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

export function FounderVerification() {
  const [factor, setFactor] = useState("");
  const [secret, setSecret] = useState("");
  const [choices, setChoices] = useState<{ id: string; friendly_name?: string }[]>([]);
  const [qr, setQr] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const { mfa } = createClient().auth;
      if (factor) {
        const result = await mfa.challengeAndVerify({ factorId: factor, code });
        if (result.error) throw result.error;
        window.location.replace("/admin");
        return;
      }
      const factors = await mfa.listFactors();
      if (factors.error) throw factors.error;
      const existing = factors.data.totp[0];
      if (existing) {
        setChoices(factors.data.totp);
        setFactor(existing.id);
        return;
      }
      const enrolled = await mfa.enroll({ factorType: "totp", issuer: "Bahasa Cerdas" });
      if (enrolled.error) throw enrolled.error;
      setSecret(enrolled.data.totp.secret);
      try {
        const { default: QRCode } = await import("qrcode");
        setQr(await QRCode.toDataURL(enrolled.data.totp.uri, { scale: 6, margin: 4 }));
      } catch {
        setError("Gambar QR belum tersedia. Pilih Masukkan kunci secara manual.");
      }
      setFactor(enrolled.data.id);
    } catch {
      setCode("");
      setError(factor ? "Kode belum terverifikasi. Coba kode terbaru dari aplikasi." : "Aplikasi autentikator belum dapat disiapkan. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-md p-4">
    <Card variant="surface" pad>
      <h1 className="text-xl font-bold">Verifikasi dua langkah founder</h1>
      <p className="my-3">{choices.length
        ? "Autentikator sudah terpasang. Masukkan kode terbaru dari entri Bahasa Cerdas pada aplikasi yang Anda gunakan saat pemasangan."
        : qr ? "Pindai kode QR ini dengan Google Authenticator atau Microsoft Authenticator." : "Gunakan Google Authenticator atau Microsoft Authenticator untuk membuka akses founder."}</p>
      {qr && <img src={qr} alt="Kode QR untuk memasangkan autentikator" className="my-3 h-auto max-w-full" width={288} height={288} />}
      {secret && <details className="mb-3">
        <summary>Masukkan kunci secara manual</summary>
        <code className="break-all">{secret}</code>
      </details>}
      {choices.length > 0 && <details className="mb-3">
        <summary>Tidak dapat mengakses autentikator?</summary>
        <p>Jika entri Bahasa Cerdas masih ada, periksa waktu otomatis pada perangkat dan coba satu kode baru.
          Jika perangkat atau entri tersebut hilang, hubungi administrator PT Bahasa Cerdas Indonesia melalui kanal internal untuk verifikasi identitas dan penanganan akses.</p>
      </details>}
      {choices.length > 1 && <label>Pilih autentikator
        <Select value={factor} onChange={event => { setCode(""); setFactor(event.target.value); }}>
          {choices.map((choice, index) => <option key={choice.id} value={choice.id}>{choice.friendly_name || `Autentikator ${index + 1}`}</option>)}
        </Select>
      </label>}
      <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void submit(); }}>
        {factor && <label>Kode enam digit
          <Input variant="bc" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} />
        </label>}
        {error && <p role="alert">{error}</p>}
        <Button variant="primary" disabled={busy}>{busy ? "Memproses…" : factor ? "Verifikasi kode" : "Lanjutkan"}</Button>
      </form>
    </Card>
  </main>;
}
