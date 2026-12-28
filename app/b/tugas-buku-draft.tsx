"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export function BuatDrafKuisBuku({ kode, jumlah }: { kode: string; jumlah: number }) {
  // SSR must not offer an action before React has attached the handler.
  const [ready,setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const inFlight = useRef(false);
  const [pending,setPending] = useState(false);
  const [id,setId] = useState<string|null>(null);
  const [error,setError] = useState("");
  async function create() {
    if (!ready || inFlight.current || pending || id) return;
    inFlight.current=true;
    setPending(true);setError("");
    try {
      const res=await fetch("/api/guru/buku/kuis",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kode})});
      const data=await res.json();
      if(!res.ok||!data.quiz?.id)throw new Error(data.error ?? "Draf gagal dibuat.");
      setId(data.quiz.id);
    } catch(e){inFlight.current=false;setError(e instanceof Error?e.message:"Draf gagal dibuat.")}
    finally{setPending(false)}
  }
  return <section className="space-y-2 rounded-xl border border-bc-line p-4">
    <h2 className="font-semibold">Untuk guru: jadikan latihan kelas</h2>
    <p className="text-sm text-bc-text-2">{jumlah} soal pendamping orisinal dapat disalin ke draf kuis. Ini bukan soal atau kunci resmi buku. Guru meninjau, menerbitkan, dan memilih kelas sendiri.</p>
    {!ready && <p role="status" className="text-sm text-bc-text-2">Menyiapkan fitur draf…</p>}
    {!id ? <button type="button" disabled={!ready || pending} onClick={create} className="min-h-12 rounded-lg bg-bc-accent px-4 font-semibold text-white disabled:opacity-60">{pending?"Membuat draf…":"Buat draf kuis"}</button> :
      <div role="status" className="space-y-2">
        <p>Draf tersimpan. Belum dikirim ke kelas.</p>
        <Link className="block font-semibold text-bc-accent-strong" href={`/guru/kuis/${id}/assign?buku=${encodeURIComponent(kode)}`}>Tinjau soal, terbitkan, lalu pilih kelas</Link>
      </div>}
    {error && <p role="alert" className="text-sm text-bc-text">{error}</p>}
  </section>;
}
