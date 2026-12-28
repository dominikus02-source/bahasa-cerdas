"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const endpoint = "/api/auth/guardian-consent";
const labels = { PENDING: "Menunggu keputusan", GRANTED: "Disetujui", DECLINED: "Ditolak", REVOKED: "Dicabut" };
type Decision = "grant" | "decline" | "revoke";
type Consent = {
  studentAuthId: string;
  studentLabel: string;
  verifiedUntil: string;
  status: keyof typeof labels;
};
type ConsentList = { noticeVersion: string; notice: string; privacyUrl: string; guardianReference?: string | null; students: Consent[] };
type LinkRequest = { id: string; status: "PENDING" | "LINKED" | "REJECTED"; createdAt: string; expiresAt: string };
const linkLabels = { PENDING: "Menunggu pemeriksaan", LINKED: "Sudah ditautkan, berikan keputusan", REJECTED: "Permintaan ditolak" };
const linkEndpoint = "/api/auth/guardian-link-requests";

async function loadConsent() {
  const response = await fetch(endpoint, { cache: "no-store" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Persetujuan belum dapat dimuat.");
  return (await response.json()) as ConsentList;
}

export default function GuardianConsentPage() {
  const [list, setList] = useState<ConsentList | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [requests, setRequests] = useState<LinkRequest[] | null>(null);
  const [linkError, setLinkError] = useState("");
  const [reference, setReference] = useState("");
  const [accessMessage, setAccessMessage] = useState("");
  const [decisionRefreshNeeded, setDecisionRefreshNeeded] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "guardian_link") {
      setAccessMessage("Tautan tidak dapat diverifikasi. Minta tautan baru dan buka di browser yang sama.");
      window.history.replaceState(null, "", "/auth/guardian-consent");
    }
  }, []);

  async function requestAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setAccessMessage("");
    const email = new FormData(event.currentTarget).get("guardianEmail");
    try {
      const response = await fetch("/api/auth/guardian-access", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Tautan belum dapat dikirim.");
      setAccessMessage(result.message);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Tautan belum dapat dikirim. Coba lagi.");
    } finally { setBusy(false); }
  }

  async function refreshDecision() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const updated = await loadConsent();
      setList(updated);
      setDecisionRefreshNeeded(false);
      if (!updated) setMessage("Masuk kembali untuk melihat status persetujuan.");
    } catch {
      setError("Status terbaru belum dapat dimuat. Pilih Periksa status, tidak perlu mengirim keputusan lagi.");
    } finally { setBusy(false); }
  }


  async function readRequests() {
    const response = await fetch(linkEndpoint, { cache: "no-store" });
    if (response.status === 401 || response.status === 403) throw new Error("Gunakan akun wali sendiri yang emailnya sudah dikonfirmasi.");
    if (!response.ok) throw new Error("Status penautan belum dapat dimuat. Pilih Periksa penautan.");
    return (await response.json()).requests as LinkRequest[];
  }
  useEffect(() => {
    let active = true;
    setRequests(null); setLinkError("");
    if (list?.guardianReference) {
      void readRequests().then(items => { if (active) setRequests(items); })
        .catch(() => { if (active) setLinkError("Penautan belum tersedia untuk akun ini. Periksa akun wali atau muat ulang."); });
    }
    return () => { active = false; };
  }, [list?.guardianReference]);

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !requests) return;
    setBusy(true); setLinkError(""); setMessage("");
    try {
      const response = await fetch(linkEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentReference: reference.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Permintaan belum berhasil.");
      // A confirmed POST is independent of refreshing the list. Never imply
      // the request must be resent (or the email reverified) when only GET fails.
      setReference("");
      setMessage(result.message);
      try {
        setRequests(await readRequests());
      } catch {
        setRequests(null);
        setLinkError("Status terbaru belum dapat dimuat. Pilih Periksa penautan, tidak perlu mengajukan kembali.");
      }
    } catch (failure) {
      setLinkError(failure instanceof Error ? failure.message : "Permintaan belum berhasil.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    let active = true;
    loadConsent().then((result) => {
      if (active) setList(result);
    }).catch(() => {
      if (active) setError("Persetujuan belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.");
    });
    return () => { active = false; };
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      if (!response.ok) throw new Error((await response.json()).error || "Gagal masuk.");
      form.reset();
      setList(await loadConsent());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Gagal masuk. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function decide(student: Consent, decision: Decision) {
    if (!list || busy || decisionRefreshNeeded) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentAuthId: student.studentAuthId, decision, noticeVersion: list.noticeVersion }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Keputusan belum tersimpan.");
      // Confirmed receipt must survive an unrelated status GET failure.
      setMessage("Keputusan tersimpan.");
      try {
        const updated = await loadConsent();
        setList(updated);
        if (!updated) setMessage("Keputusan tersimpan. Masuk kembali untuk melihat status.");
      } catch {
        setDecisionRefreshNeeded(true);
        setError("Status terbaru belum dapat dimuat. Pilih Periksa status, tidak perlu mengirim keputusan lagi.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Keputusan belum tersimpan. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-bc-bg px-4 py-10 text-bc-text">
      <div className="mx-auto max-w-xl space-y-5">
        <h1 className="text-bc-h1 font-semibold">Persetujuan orang tua atau wali</h1>
        <p className="text-sm text-bc-text-2">Khusus orang tua atau wali. Murid bisa mencoba latihan tamu tanpa menunggu. Setelah pemeriksaan usia dan hubungan wali, Anda dapat menyetujui atau menolak akses akun murid.</p>
        {error && <p role="alert" className="text-bc-danger">{error}</p>}
        <p role="status">{message || (list === undefined && !error ? "Memuat persetujuan…" : "")}</p>
        {accessMessage && <p role="status" className="text-sm">{accessMessage}</p>}
        {list === null && (
          <Card variant="surface" className="p-5">
            <form onSubmit={requestAccess} className="space-y-4">
              <h2 className="text-lg font-semibold">Lanjut tanpa akun</h2>
              <p className="text-sm text-bc-text-2">Masukkan email wali sendiri. Kami mengirim tautan verifikasi sekali pakai; tidak perlu membuat akun pengguna atau kata sandi.</p>
              <Field label="Email orang tua atau wali">
                {(props) => <Input {...props} variant="bc" name="guardianEmail" type="email" autoComplete="email" required />}
              </Field>
              <Button type="submit" variant="primary" disabled={busy}>Kirim tautan verifikasi</Button>
              <p className="text-xs text-bc-text-2">Gunakan email pribadi Anda. Baca <Link href="/kebijakan-privasi" className="font-semibold">Pemberitahuan Privasi</Link>.</p>
            </form>
            <details className="mt-4 border-t border-bc-line pt-3">
              <summary className="cursor-pointer font-semibold text-sm">Sudah punya akun? Masuk dengan kata sandi</summary>
            <form onSubmit={signIn} className="space-y-4 pt-3">
              <Field label="Alamat email">
                {(props) => <Input {...props} variant="bc" name="email" type="email" autoComplete="username" required />}
              </Field>
              <Field label="Kata sandi">
                {(props) => <Input {...props} variant="bc" name="password" type="password" autoComplete="current-password" required />}
              </Field>
              <Button type="submit" variant="primary" disabled={busy}>Masuk sebagai wali</Button>
            </form>
            </details>
          </Card>
        )}
        {list && (
          <>
            {decisionRefreshNeeded && <Button type="button" variant="secondary" disabled={busy} onClick={refreshDecision}>Periksa status</Button>}
            <Card variant="surface" className="space-y-3 p-5">
              <h2 className="text-lg font-semibold">Identitas wali</h2>
              <p className="text-sm text-bc-text-2">Jika ini akun murid, pilih Ganti akun. Ajukan kode murid di bawah; tim memeriksa usia, hubungan dan kewenangan wali sebelum akun ditautkan. Berikan keputusan sendiri; jangan bagikan kata sandi.</p>
              {list.guardianReference ? <details className="rounded-xl bg-bc-field p-3">
                <summary className="cursor-pointer text-xs font-semibold">Kode akun wali (bila diperlukan)</summary>
                <p className="mt-1 break-all select-all font-mono text-xs">{list.guardianReference}</p>
              </details> : <p className="text-sm">Konfirmasi email akun wali sebelum meminta penautan.</p>}
              <Button type="button" variant="secondary" disabled={busy} onClick={async () => {
                setBusy(true);
                setError("");
                setMessage("");
                try {
                  const res = await fetch("/api/auth/logout", { method: "POST" });
                  if (!res.ok) throw new Error("Gagal keluar. Coba lagi.");
                  window.location.reload();
                } catch {
                  setError("Gagal keluar. Coba lagi.");
                  setBusy(false);
                }
              }}>Ganti akun</Button>
            </Card>
            <p className="text-bc-text-2">{list.notice}</p>
            <Link className="inline-block underline" href={list.privacyUrl}>Pemberitahuan Privasi</Link>
            {list.students.length === 0 && <p className="text-sm text-bc-text-2">Belum ada murid yang ditautkan. Ajukan kode murid di bawah.</p>}
            {list.students.map((student) => {
              const expired = Date.parse(student.verifiedUntil) <= Date.now();
              return (
                <Card key={student.studentAuthId} variant="surface" className="space-y-3 p-5">
                  <h2 className="text-bc-h2 font-semibold">{student.studentLabel}</h2>
                  <p>{labels[student.status]}{expired && " · Verifikasi kedaluwarsa"}</p>
                  <div className="flex flex-wrap gap-2">
                    {student.status === "PENDING" && (
                      <>
                        <Button type="button" variant="primary" disabled={busy || expired || decisionRefreshNeeded} onClick={() => decide(student, "grant")}>Berikan persetujuan</Button>
                        <Button type="button" variant="secondary" disabled={busy || decisionRefreshNeeded} onClick={() => decide(student, "decline")}>Tolak</Button>
                      </>
                    )}
                    {student.status === "GRANTED" && (
                      <Button type="button" variant="danger" disabled={busy || decisionRefreshNeeded} onClick={() => decide(student, "revoke")}>Cabut persetujuan</Button>
                    )}
                  </div>
                </Card>
              );
            })}
            {list.guardianReference && (
              <Card variant="surface" className="space-y-3 p-5">
                <h2 className="text-lg font-semibold">Ajukan penautan murid</h2>
                <p className="text-sm text-bc-text-2">Masukkan kode dari halaman murid. Tidak perlu mengirim email atau dokumen identitas lewat formulir ini. Permintaan masuk antrean pemeriksaan, belum membuka akun. Permintaan kedaluwarsa setelah 14 hari.</p>
                {requests && (
                  <form className="space-y-3" onSubmit={requestLink}>
                    <Field label="Kode akun murid">
                      {(props) => <Input {...props} variant="bc" value={reference} onChange={event => setReference(event.target.value)} autoComplete="off" minLength={36} maxLength={36} required />}
                    </Field>
                    <Button type="submit" variant="primary" block loading={busy}>Ajukan penautan</Button>
                  </form>
                )}
                {linkError && <p role="alert" className="text-sm text-bc-danger">{linkError}</p>}
                {requests?.map(item => <div key={item.id} className="rounded-xl border border-bc-line p-3 text-sm">
                  <p className="font-semibold">{linkLabels[item.status]}</p>
                  <p className="text-xs text-bc-text-2">{new Date(item.createdAt).toLocaleDateString("id-ID")}</p>
                </div>)}
                <Button type="button" variant="secondary" block disabled={busy} onClick={() => window.location.reload()}>Periksa penautan</Button>
              </Card>
            )}
          </>
        )}
      </div>
    </main>
  );
}
