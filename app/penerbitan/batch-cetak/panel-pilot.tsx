"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { BUKU_PILOT } from "@/lib/buku/pilot-data";

const base = "/api/penerbitan/pilot";
const post = { "x-bc-serial-action": "konfirmasi", "Content-Type": "application/json" };
const btn = "min-h-11 rounded-lg border border-bc-line px-4 py-2 font-semibold disabled:opacity-50";
const value = (m: string) => m === "PREMIUM_1_BULAN" ? "Buku + Premium 1 bulan" : "Aktivasi buku saja";
type Batch = { id: string; manfaat: string; releasedAt: string | null };
type Draft = { requestId: string; manfaat: string };

export function PanelPilot() {
  const [draft, setDraft] = useState<Draft>();
  const [manfaat, setManfaat] = useState("PREMIUM_1_BULAN");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let live = true;
    fetch(base, { cache: "no-store" }).then(async res => {
      if (!res.ok) throw new Error();
      const d = await res.json();
      if (live) { setBatches(d.batch); setReady(true); }
    }).catch(() => { if (live) setNotice("Daftar batch belum bisa dibuka."); });
    return () => { live = false; };
  }, []);

  async function action(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNotice("");
    try { await fn(); } catch { setNotice("Koneksi terputus. Muat ulang untuk melihat status terakhir."); }
    finally { lock.current = false; setBusy(false); }
  }

  async function create() {
    if (!draft) return;
    const res = await fetch(base, { method: "POST", headers: post, body: JSON.stringify(draft) });
    const d = await res.json();
    if (!res.ok) { setNotice(d.error); return; }
    const b: Batch = { ...d.batch, releasedAt: null };
    setBatches(rows => [b, ...rows.filter(r => r.id !== b.id)]);
    setDraft(undefined); setNotice("Batch berisi 10 label dummy berhasil dibuat.");
  }

  async function download(id: string) {
    const res = await fetch(`${base}/${id}/cetak`, { method: "POST", headers: post });
    if (!res.ok) { setNotice((await res.json()).error); return; }
    if (!res.headers.get("Content-Type")?.startsWith("text/csv")) { setNotice("Format unduhan tidak dikenal."); return; }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url; link.download = `DUMMY-UJI-${id}.csv`; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setNotice("CSV dummy diunduh. Jangan kirim ke percetakan atau tempel pada buku jual.");
  }

  async function publish(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const raw = String(f.get("rusak") ?? "").trim();
    if (raw && !/^\d{1,2}(?:\s*,\s*\d{1,2})*$/.test(raw)) { setNotice("Pisahkan nomor label dengan koma."); return; }
    const labelRusak = raw ? raw.split(",").map(Number) : [];
    const res = await fetch(`${base}/${id}/rilis`, { method: "POST", headers: post, body: JSON.stringify({
      jumlahBaik: Number(f.get("baik")), labelRusak, dikonfirmasi: f.has("cek"),
    }) });
    const d = await res.json();
    if (!res.ok) { setNotice(d.error); return; }
    setBatches(rows => rows.map(row => row.id === id ? { ...row, releasedAt: new Date().toISOString() } : row));
    setNotice("Batch dummy dirilis. Hanya akun uji yang bisa klaim.");
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 p-5 text-bc-text">
      <p className="text-sm font-semibold text-bc-text-2">Pilot Publikasi · Hanya untuk akun uji</p>
      <h1 className="text-2xl font-bold">Batch Cetak Buku</h1>
      <p><a className="underline" href={BUKU_PILOT.katalog}>{BUKU_PILOT.judul} · Edisi {BUKU_PILOT.edisi}</a></p>
      <p>10 label dummy. Tidak berlaku untuk penjualan dan tidak mengubah Premium sungguhan.</p>
      {notice && <p role="status" className="rounded-lg border border-bc-line p-3">{notice}</p>}
      <section className="space-y-3 rounded-bc-card border border-bc-line p-4">
        <h2 className="font-semibold">Manfaat batch</h2>
        <label className="block">Pilihan manfaat
          <select value={manfaat} disabled={!!draft || busy} onChange={e=>setManfaat(e.target.value)}
            className="mx-2 min-h-11 rounded-lg border border-bc-line bg-bc-surface p-2">
            <option value="BUKU_SAJA">Aktivasi buku saja</option><option value="PREMIUM_1_BULAN">Buku + Premium 1 bulan</option>
          </select>
        </label>
        {!draft && <button className={btn} disabled={busy || !ready} onClick={() => setDraft({ requestId: crypto.randomUUID(), manfaat })}>Pratinjau batch</button>}
        {draft && <div className="space-y-2">
          <h3 className="font-semibold">Pratinjau sebelum membuat nomor</h3>
          <p>10 eksemplar · {value(draft.manfaat)} · format XXXX-XXXX-XXXX-XXXX</p>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={busy} onClick={() => void action(create)}>Buat nomor seri</button>
            <button className={btn} disabled={busy} onClick={() => setDraft(undefined)}>Ubah pilihan</button>
          </div>
        </div>}
      </section>
      <h2 className="font-semibold">Batch dummy</h2>
      {batches.map(b => <section key={b.id} className="space-y-3 rounded-bc-card border border-bc-line p-4">
        <p className="break-all text-sm">Batch {b.id}</p>
        <p>{value(b.manfaat)} · {b.releasedAt ? "Rilis uji" : "Belum dirilis"}</p>
        <button className={btn} disabled={busy} onClick={() => void action(() => download(b.id))}>Unduh CSV dummy</button>
        {!b.releasedAt && <form onSubmit={e => { e.preventDefault(); void action(() => publish(e, b.id)); }} className="space-y-3">
          <label className="block">Jumlah label baik <input className="mx-2 w-20 border border-bc-line bg-bc-surface p-2" name="baik" type="number" min={1} max={10} defaultValue={10} required /></label>
          <label className="block">Nomor label rusak <input className="mx-2 border border-bc-line bg-bc-surface p-2" name="rusak" placeholder="Contoh: 2, 5" maxLength={28} /></label>
          <label className="flex gap-2"><input name="cek" type="checkbox" required /> Saya sudah mencocokkan 10 label dummy.</label>
          <button className={btn} disabled={busy}>Rilis untuk uji klaim</button>
        </form>}
      </section>)}
      <a className="underline" href="/buku-saya">Buka Buku Saya</a>
    </main>
  );
}
