"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export default function EvaluasiForm({ slug }: { slug: string }) {
  const [email, setEmail] = useState("");
  const [kode, setKode] = useState("");
  const [berguna, setBerguna] = useState("");
  const [rencana, setRencana] = useState("");
  const [saran, setSaran] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch(`/api/webinar/${slug}/evaluasi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, kode, berguna, rencana, saran }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Evaluasi belum tersimpan.");
        return;
      }
      setMessage(typeof data.message === "string" ? data.message : "Evaluasi tersimpan.");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <Field label="Email pendaftaran">
        {(p) => <Input variant="bc" {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
      </Field>
      <Field label="Kode kehadiran" hint="Diumumkan saat webinar.">
        {(p) => <Input variant="bc" {...p} value={kode} onChange={(e) => setKode(e.target.value)} required />}
      </Field>
      <Field label="Hal yang paling berguna">
        {(p) => <textarea {...p} className="ui-input min-h-24" value={berguna} onChange={(e) => setBerguna(e.target.value)} required />}
      </Field>
      <Field label="Rencana penerapan">
        {(p) => <textarea {...p} className="ui-input min-h-24" value={rencana} onChange={(e) => setRencana(e.target.value)} required />}
      </Field>
      <Field label="Saran">
        {(p) => <textarea {...p} className="ui-input min-h-24" value={saran} onChange={(e) => setSaran(e.target.value)} required />}
      </Field>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <Button type="submit" variant="primary" size="lg" block loading={loading} disabled={loading}>Kirim evaluasi</Button>
    </form>
  );
}
