"use client";
import Link from "next/link";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import styles from "./aktivasi.module.css";
import { PPT_BUKU_PILOT, kelompokBukuAktif } from "@/lib/buku/pilot-ppt";
import { useEffect, useState, type FormEvent } from "react";

type Book = { id: string; label: number; kodeBuku: string; judul: string; edisi: string; bonusFrom: string | null; bonusUntil: string | null };
const endpoint = "/api/buku-saya/pilot";
const tanggal = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long", timeStyle: "short" });

export function BukuSayaPilot({ tampilPpt, tujuan }: { tampilPpt: boolean; tujuan: { id: string; edisi: string; judulBuku: string } | null }) {
  const [items, setItems] = useState<Book[]>([]);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [siap, setSiap] = useState(false);
  const [bukuBaru, setBukuBaru] = useState<string | null>(null);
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
    setSibuk(true); setPesan(""); setBukuBaru(null);
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", "x-bc-serial-action": "konfirmasi" }, body: JSON.stringify({ kode, ...(tujuan ? { ppt: tujuan.id } : {}) }) });
      const data = await r.json();
      if (!r.ok) { setPesan(data.error); return; }
      const buku: Book = data.buku;
      setItems(prev => [buku, ...prev.filter(p => p.id !== buku.id || p.label !== buku.label)]);
      setBukuBaru(buku.kodeBuku);
      setPesan("Buku sudah tercatat di rak. Premium akun tidak berubah."); form.reset();
      if (tujuan) window.location.assign(`/buku-saya/ppt#${tujuan.id}`);
    } catch { setPesan("Koneksi terputus. Coba lagi."); }
    finally { setSibuk(false); }
  }
  const rak = kelompokBukuAktif(items);
  return <main className="mx-auto max-w-xl space-y-5 px-4 py-5 text-bc-text sm:px-6">
    <header className="space-y-2 rounded-bc-card border border-bc-line bg-bc-surface p-4 sm:p-5">
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-bc-text-2"><BookOpen size={18} aria-hidden="true" /> Uji coba BahasaCerdas</span>
      <h1 className="text-2xl font-bold">Rak Buku Saya</h1>
      <p className="text-sm text-bc-text-2">Masukkan nomor seri dari label uji. Jangan gunakan kode dari buku yang dijual.</p>
      {tampilPpt && <Link href="/buku-saya/ppt" className={buttonClass({ variant: "secondary" })}>PPT Guru</Link>}
    </header>
    {tujuan && <p id="tujuan-ppt" className="rounded-lg bg-bc-surface-2 p-3">Buka PPT {tujuan.judulBuku} · <strong>{tujuan.edisi}</strong>. Masukkan nomor seri, bukan QR di halaman buku.</p>}
    <form onSubmit={aktifkan} className="space-y-3 rounded-bc-card border border-bc-line bg-bc-surface p-4">
      <label htmlFor="kode-buku" className="block font-medium">Nomor seri buku</label>
      <input id="kode-buku" name="kode" aria-describedby={tujuan ? "tujuan-ppt" : undefined} className="min-h-11 w-full rounded-lg border border-bc-line bg-bc-surface p-2 font-mono uppercase" placeholder="XXXX-XXXX-XXXX-XXXX" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={23} />
      <button type="submit" disabled={sibuk || !siap} className={`${buttonClass({ variant: "primary" })} min-h-11 w-full sm:w-auto`}>{sibuk ? "Memeriksa kode…" : tujuan ? "Aktifkan dan lihat PPT" : "Aktifkan Buku"}</button>
    </form>
    <p role="status" className={pesan ? "flex items-start gap-2 rounded-lg bg-bc-surface-2 p-3 text-sm" : "sr-only"}>
      {bukuBaru && <CheckCircle2 className="mt-0.5 shrink-0" size={18} aria-hidden="true" />}{pesan}
    </p>
    <h2 className="font-semibold">Buku aktif{siap ? ` (${rak.length})` : ""}</h2>
    {siap && items.length === 0 && <p>Belum ada buku uji di akun ini.</p>}
    <ul className="space-y-2">
      {rak.map(({ buku, aktivasi }) => {
        const ppt = Object.entries(PPT_BUKU_PILOT).find(([, item]) => item.kodeBuku === buku.kodeBuku);
        return <li className={`space-y-2 rounded-bc-card border border-bc-line bg-bc-surface p-4 ${bukuBaru === buku.kodeBuku ? styles.bukuMasuk : ""}`} key={buku.kodeBuku}>
          <h3 className="break-words font-semibold">{buku.judul} · {buku.edisi}</h3>
          {tampilPpt && (ppt
            ? <Link className="inline-flex min-h-11 items-center rounded-lg border border-bc-line px-3 font-semibold" href={`/buku-saya/ppt#${ppt[0]}`}>Pilih PPT buku ini</Link>
            : <p className="text-sm text-bc-text-2">PPT untuk buku ini belum tersedia di uji coba.</p>)}
          {aktivasi.some(b => b.bonusFrom && b.bonusUntil) && <details className="text-sm">
            <summary className="cursor-pointer">Riwayat simulasi Premium</summary>
            <ul className="mt-2 space-y-1">
              {aktivasi.map(b => b.bonusFrom && b.bonusUntil && <li key={`${b.id}:${b.label}`}>
                {tanggal.format(new Date(b.bonusFrom))} hingga {tanggal.format(new Date(b.bonusUntil))} WIB.
              </li>)}
            </ul>
          </details>}
        </li>;
      })}
    </ul>
  </main>;
}
