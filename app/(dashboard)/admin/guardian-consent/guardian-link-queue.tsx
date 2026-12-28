"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const endpoint = "/api/admin/guardian-link-requests";
type RequestRow = { id: string; studentAuthId: string; guardianAuthId: string; createdAt: string; expiresAt: string };

export default function GuardianLinkQueue() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [selected, setSelected] = useState<RequestRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [expiryLocal, setExpiryLocal] = useState("");

  async function reload() {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error("Antrean belum dapat dimuat.");
    return (await response.json()).requests as RequestRow[];
  }
  useEffect(() => {
    let active = true;
    void reload().then(result => { if (active) setRows(result); })
      .catch(() => { if (active) setError("Antrean belum dapat dimuat. Muat ulang untuk mencoba."); });
    return () => { active = false; };
  }, []);
  async function submit(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Tinjauan belum berhasil.");
      setMessage(result.status === "LINKED" ? "Ditautkan. Wali masih harus memberi persetujuan sendiri." : "Permintaan ditolak.");
      setSelected(null);
      setRows(await reload());
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Tinjauan belum berhasil."); }
    finally { setBusy(false); }
  }
  async function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const fields = new FormData(event.currentTarget);
    const until = new Date(String(fields.get("verifiedUntil")));
    if (!Number.isFinite(until.getTime()) || until <= new Date()) { setError("Masa berlaku verifikasi harus berada di masa mendatang."); return; }
    await submit({ requestId: selected.id, decision: "link", studentAuthLabel: fields.get("studentLabel"), reviewReference: fields.get("reviewReference"), verifiedUntil: until.toISOString(),
      ageChecked: fields.has("ageChecked"), guardianRelationshipChecked: fields.has("guardianRelationshipChecked"), guardianAuthorityChecked: fields.has("guardianAuthorityChecked") });
  }

  return <Card variant="surface" className="space-y-3 p-5">
    <h2 className="text-bc-h2 font-semibold">Permintaan penautan dari wali</h2>
    <p className="text-sm text-bc-text-2">Ini antrean pemeriksaan, bukan persetujuan. Periksa identitas, usia, hubungan dan kewenangan melalui prosedur resmi sebelum menautkan. Kode saja tidak membuktikan hubungan wali. Jangan masukkan dokumen atau nomor identitas ke catatan.</p>
    {error && <p role="alert" className="text-sm text-bc-danger">{error}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {rows.length === 0 && !error && <p className="text-sm">Tidak ada permintaan menunggu.</p>}
    {rows.map(row => <div key={row.id} className="rounded-xl border border-bc-line p-3 text-sm space-y-1">
      <p className="font-semibold">{new Date(row.createdAt).toLocaleString("id-ID")}</p>
      <p className="break-all">Kode murid: {row.studentAuthId}</p>
      <p className="break-all">Kode wali: {row.guardianAuthId}</p>
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => { setSelected(row); setExpiryLocal(""); setError(""); setMessage(""); }}>Tinjau permintaan</Button>
    </div>)}
    {selected && <form onSubmit={approve} key={selected.id} className="space-y-3 rounded-xl border border-bc-line p-3">
      <h3 className="font-semibold">Pemeriksaan permintaan</h3>
      <Field label="Nama murid yang telah ditinjau">{props => <Input {...props} name="studentLabel" variant="bc" maxLength={100} required />}</Field>
      <Field label="Referensi peninjauan" hint="Kode catatan resmi, bukan nomor dokumen.">{props => <Input {...props} name="reviewReference" variant="bc" minLength={6} maxLength={64} required />}</Field>
      <Field label="Verifikasi berlaku hingga (waktu perangkat)" hint="Pastikan zona waktu perangkat sesuai waktu yang disepakati.">{props => <Input {...props} name="verifiedUntil" variant="bc" type="datetime-local" value={expiryLocal} onChange={event => setExpiryLocal(event.target.value)} required />}</Field>
      {expiryLocal && Number.isFinite(new Date(expiryLocal).getTime()) && <p className="text-xs text-bc-text-2">
        Batas waktu: {new Date(expiryLocal).toLocaleString("id-ID", { timeZoneName: "short" })} ({new Date(expiryLocal).toISOString().replace("T", " ").slice(0, 16)} UTC)
      </p>}
      <label className="flex items-start gap-2"><input type="checkbox" name="ageChecked" required />Usia murid sudah diperiksa.</label>
      <label className="flex items-start gap-2"><input type="checkbox" name="guardianRelationshipChecked" required />Hubungan wali telah diverifikasi.</label>
      <label className="flex items-start gap-2"><input type="checkbox" name="guardianAuthorityChecked" required />Kewenangan wali telah diverifikasi.</label>
      <Button type="submit" variant="primary" disabled={busy}>Tautkan, tunggu persetujuan</Button>
      <Button type="button" variant="secondary" disabled={busy} onClick={() => submit({ requestId: selected.id, decision: "reject" })}>Tolak permintaan</Button>
    </form>}
  </Card>;
}
