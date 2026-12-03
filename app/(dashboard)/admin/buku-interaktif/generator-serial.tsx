"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PublicSerialBatch, SerialBatchInput } from "@/lib/buku/serial-batch";

const API = "/api/admin/buku-interaktif/batch";
const HEADERS = { "x-bc-serial-action": "konfirmasi" };
const label = (value: string) => value === "PREMIUM_1_BULAN" ? "Buku + Premium 1 bulan" : "Aktivasi buku saja";
const ttl = "text-sm text-bc-text-2";
const field = "min-h-11 w-full rounded-lg border border-bc-line bg-bc-surface p-3 text-bc-text";
const button = "min-h-11 rounded-lg border border-bc-line px-4 py-2 font-semibold text-bc-text disabled:opacity-50";
const number = new Intl.NumberFormat("id-ID");

export function GeneratorSerial() {
  const [draft, setDraft] = useState<SerialBatchInput | null>(null);
  const [batches, setBatches] = useState<PublicSerialBatch[]>([]);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(API, { cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error("Generator belum siap di lingkungan ini.");
      const data = await response.json();
      if (live) { setBatches(data.batch); setReady(true); }
    }).catch(() => { if (live) setError("Generator belum siap di lingkungan ini."); });
    return () => { live = false; };
  }, []);

  function preview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const judul = String(f.get("judul")).trim();
    const edisi = String(f.get("edisi")).trim();
    if (!judul || !edisi) { setError("Judul dan edisi tidak boleh kosong."); return; }
    setError(""); setStatus("");
    setDraft({ requestId: crypto.randomUUID(), kodeBuku: String(f.get("kodeBuku")).trim().toUpperCase(),
      judul, edisi, jumlah: Number(f.get("jumlah")),
      manfaat: f.get("manfaat") === "PREMIUM_1_BULAN" ? "PREMIUM_1_BULAN" : "BUKU_SAJA" });
  }

  async function create() {
    if (!draft || lock.current) return;
    lock.current = true; setBusy(true); setError(""); setStatus("");
    try {
      const r = await fetch(API, { method: "POST", headers: { ...HEADERS, "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const data = await r.json();
      if (!r.ok) { setError(data.error || "Batch belum berhasil dibuat."); return; }
      const row: PublicSerialBatch = data.batch;
      setBatches(rows => [row, ...rows.filter(x => x.id !== row.id)].slice(0, 30));
      setDraft(null);
      setStatus(`Batch dibuat. ${number.format(row.jumlah)} nomor siap diunduh. Belum bisa diklaim pembeli.`);
    } catch {
      setError("Koneksi terputus. Coba tombol Buat nomor seri lagi dari pratinjau ini.");
    } finally { lock.current = false; setBusy(false); }
  }

  async function download(batch: PublicSerialBatch) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setStatus("");
    try {
      const r = await fetch(`${API}/${batch.id}/unduh`, { method: "POST", headers: HEADERS });
      if (!r.ok || !r.headers.get("content-type")?.startsWith("text/csv")) {
        setError("Unduhan belum tersedia. Coba lagi."); return;
      }
      const href = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = href; a.download = `batch-${batch.id}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      setStatus("Unduhan CSV dimulai. Amankan file sebelum dikirim ke percetakan.");
    } catch {
      setError("Unduhan terputus. Coba lagi.");
    } finally { lock.current = false; setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <p className={ttl}>Buku Interaktif</p>
        <h1 className="text-2xl font-bold text-bc-text">Batch Cetak</h1>
        <p className={ttl}>Buat satu nomor seri per eksemplar. QR materi buku tidak ikut berubah.</p>
      </header>
      {status && <p role="status" className={ttl}>{status}</p>}
      {error && <p role="alert" className="font-semibold text-bc-text">{error}</p>}
      <section className="space-y-4 rounded-bc-card border border-bc-line bg-bc-surface p-4 sm:p-6">
        <h2 className="font-bold text-bc-text">1. Data buku dan manfaat</h2>
        <form onSubmit={preview}>
          <fieldset disabled={!ready || !!draft || busy} className="grid gap-4 sm:grid-cols-2">
            <label className={ttl}>Kode produk buku
              <input className={field} name="kodeBuku" required maxLength={50} pattern="[A-Za-z0-9][A-Za-z0-9\-]{2,49}" placeholder="Contoh: TERANG-K04-UMUM" />
            </label>
            <label className={ttl}>Judul / kelas
              <input className={field} name="judul" required maxLength={120} placeholder="Terang Kata Kelas IV" />
            </label>
            <label className={ttl}>Edisi
              <input className={field} name="edisi" required maxLength={50} placeholder="Umum / Khusus (KK)" />
            </label>
            <label className={ttl}>Jumlah eksemplar
              <input className={field} name="jumlah" type="number" min={1} max={10000} step={1} defaultValue={10} required />
            </label>
            <label className={ttl}>Manfaat aktivasi
              <select className={field} name="manfaat" defaultValue="BUKU_SAJA">
                <option value="BUKU_SAJA">Aktivasi buku saja</option>
                <option value="PREMIUM_1_BULAN">Aktivasi buku + Premium 1 bulan</option>
              </select>
            </label>
            <div className="flex items-end"><button className={button} type="submit">Pratinjau batch</button></div>
          </fieldset>
        </form>
      </section>
      {draft && (
        <section className="space-y-3 rounded-bc-card border border-bc-line bg-bc-surface p-4 sm:p-6">
          <h2 className="font-bold text-bc-text">2. Pratinjau sebelum membuat kode</h2>
          <p className="break-words text-bc-text">{draft.judul} · {draft.edisi} · {draft.kodeBuku}</p>
          <p className={ttl}>{number.format(draft.jumlah)} eksemplar · {label(draft.manfaat)}</p>
          <p className={ttl}>Format nomor: XXXX-XXXX-XXXX-XXXX. Belum ada kode yang dibuat.</p>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={busy} onClick={() => void create()}>Buat nomor seri</button>
            <button className={button} disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Kembali mengubah</button>
          </div>
        </section>
      )}
      <section className="space-y-3 rounded-bc-card border border-bc-line bg-bc-surface p-4 sm:p-6">
        <h2 className="font-bold text-bc-text">3. Unduh CSV untuk cetak</h2>
        <p className={ttl}>Kode lengkap hanya ada di CSV. Bungkus dalam arsip terenkripsi sebelum mengirim ke PIC cetak. Batch di tahap ini belum dapat diklaim.</p>
        {ready && batches.length === 0 && <p className={ttl}>Belum ada batch.</p>}
        <ul className="divide-y divide-bc-line">
          {batches.map(b => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 break-words">
                <p className="font-semibold text-bc-text">{b.judul} · {b.edisi}</p>
                <p className={ttl}>{b.kodeBuku} · {number.format(b.jumlah)} kode · {label(b.manfaat)}</p>
                <p className={ttl}>Batch {b.id}</p>
              </div>
              <button className={button} disabled={busy} onClick={() => void download(b)}>Unduh CSV</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
