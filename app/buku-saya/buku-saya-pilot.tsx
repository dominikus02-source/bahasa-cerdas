"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type Book = { id: string; label: number; judul: string; edisi: string; bonusFrom: string | null; bonusUntil: string | null };
const endpoint = "/api/buku-saya/pilot";
const tanggal = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long", timeStyle: "short" });

export function BukuSayaPilot({ tampilPpt, tujuan }: { tampilPpt: boolean; tujuan: { id: string; edisi: string } | null }) {
  const [items, setItems] = useState<Book[]>([]);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [siap, setSiap] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(endpoint, { cache: "no-store" }).then(async res => {
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (live) { setItems(data.buku); setSiap(true); }
    }).catch(() => { if (live) setPesan("Daftar buku uji belum dapat dibuka."); });
    return () => { live = false; };
  }, []);
  async function aktifkan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sibuk) return;
    const form = e.currentTarget;
    const kode = new FormData(form).get("kode");
    setSibuk(true); setPesan("");
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", "x-bc-serial-action": "konfirmasi" }, body: JSON.stringify({ kode, ...(tujuan ? { ppt: tujuan.id } : {}) }) });
      const data = await r.json();
      if (!r.ok) { setPesan(data.error); return; }
      const buku: Book = data.buku;
      setItems(prev => [buku, ...prev.filter(p => p.id !== buku.id || p.label !== buku.label)]);
      setPesan("Buku dummy tercatat. Premium akun tidak berubah."); form.reset();
      if (tujuan) window.location.assign(`/buku-saya/ppt#${tujuan.id}`);
    } catch { setPesan("Koneksi terputus. Coba lagi."); }
    finally { setSibuk(false); }
  }
  return <main className="mx-auto max-w-xl space-y-5 p-5 text-bc-text">
    <h1 className="text-2xl font-bold">Buku Saya</h1>
    <p>Lingkungan uji. Gunakan nomor dari label dummy, bukan nomor buku yang dijual.</p>
    {tampilPpt && <Link href="/buku-saya/ppt" className="inline-flex min-h-11 items-center rounded-lg border border-bc-line px-4 font-semibold">PPT Guru</Link>}
    {tujuan && <p id="tujuan-ppt" className="rounded-lg bg-bc-surface-2 p-3">Buka PPT Terang Kata Kelas IV · <strong>{tujuan.edisi}</strong>. Masukkan nomor seri, bukan QR di halaman buku.</p>}
    <form onSubmit={aktifkan} className="space-y-3 rounded-bc-card border border-bc-line bg-bc-surface p-4">
      <label htmlFor="kode-buku" className="block font-medium">Nomor seri buku</label>
      <input id="kode-buku" name="kode" aria-describedby={tujuan ? "tujuan-ppt" : undefined} className="min-h-11 w-full rounded-lg border border-bc-line bg-bc-surface p-2 font-mono uppercase" placeholder="XXXX-XXXX-XXXX-XXXX" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={23} />
      <button type="submit" disabled={sibuk || !siap} className="min-h-11 rounded-lg border border-bc-line px-4 font-semibold disabled:opacity-50">{sibuk ? "Memeriksa kode…" : tujuan ? "Aktifkan dan lihat PPT" : "Aktifkan Buku"}</button>
    </form>
    {pesan && <p role="status">{pesan}</p>}
    <h2 className="font-semibold">Buku uji terdaftar</h2>
    {siap && items.length === 0 && <p>Belum ada buku uji di akun ini.</p>}
    <ul className="space-y-2">
      {items.map(b => <li className="rounded-lg border border-bc-line p-4" key={`${b.id}:${b.label}`}>
        <strong>{b.judul} · {b.edisi}</strong>
        <p>{b.bonusFrom && b.bonusUntil ? `Simulasi Premium: ${tanggal.format(new Date(b.bonusFrom))} hingga ${tanggal.format(new Date(b.bonusUntil))} WIB.` : "Aktivasi buku saja."}</p>
      </li>)}
    </ul>
  </main>;
}
