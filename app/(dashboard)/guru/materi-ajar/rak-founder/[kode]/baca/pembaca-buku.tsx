"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { halamanBukuFounderSrc } from "@/lib/buku/founder-catalog";
import { bentangBuku, sasaranBalik } from "@/lib/buku/balik-halaman";
import styles from "./pembaca.module.css";

type LembarBerbalik = { nomor: number; arah: "maju" | "mundur"; lebarGanda: boolean };

type Props = { kode: string; judul: string; edisi: string; jumlah: number; awal: number };

function HalamanFlip({ kode, judul, edisi, n }: Pick<Props, "kode" | "judul" | "edisi"> & { n: number }) {
  const [coba, setCoba] = useState(0);
  const [gagal, setGagal] = useState(false);
  const src = halamanBukuFounderSrc(kode, n) + (coba ? `?coba=${coba}` : "");
  if (gagal) {
    return <div className={`${styles.halaman} flex min-h-40 flex-col items-center justify-center gap-3 p-4 text-center`}>
      <p role="status" className="text-sm">Posisi digital {n} belum bisa dimuat.</p>
      <Button type="button" variant="secondary" onClick={() => { setGagal(false); setCoba(c => c + 1); }}>Muat ulang halaman ini</Button>
    </div>;
  }
  return <Image unoptimized src={src} width={850} height={1200}
    alt={`Posisi digital ${n} dari ${judul}, edisi ${edisi}`}
    className={styles.halaman} draggable={false} onError={() => setGagal(true)} />;
}

export function PembacaBuku({ kode, judul, edisi, jumlah, awal }: Props) {
  const [halaman, setHalaman] = useState(awal);
  const [dua, setDua] = useState(false);
  const [lipatan, setLipatan] = useState<LembarBerbalik | null>(null);
  const sentuh = useRef<{ x: number; y: number } | null>(null);
  const isian = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const media = matchMedia("(min-width: 900px)");
    const cek = () => setDua(media.matches);
    cek();
    media.addEventListener("change", cek);
    return () => media.removeEventListener("change", cek);
  }, []);
  useEffect(() => {
    if (!lipatan) return;
    const timer = window.setTimeout(() => setLipatan(s => s === lipatan ? null : s), 560);
    return () => window.clearTimeout(timer);
  }, [lipatan]);
  const bentang = bentangBuku(halaman, jumlah, dua);
  const pertama = bentang[0];
  const terakhir = bentang[bentang.length - 1];
  const ubah = (target: number, animasikan = false) => {
    if (target === halaman || target < 1 || target > jumlah) return;
    const maju = target > halaman;
    const nomorLama = maju ? terakhir : pertama;
    const targetBentang = bentangBuku(target, jumlah, dua);
    const kurangiGerak = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setLipatan(animasikan && !kurangiGerak && !targetBentang.includes(nomorLama)
      ? { nomor: nomorLama, arah: maju ? "maju" : "mundur", lebarGanda: bentang.length === 2 }
      : null);
    setHalaman(target);
    if (isian.current) isian.current.value = String(target);
    const url = new URL(window.location.href);
    url.searchParams.set("halaman", String(target));
    window.history.replaceState(window.history.state, "", url.toString());
  };
  const balik = (arah: -1 | 1) => {
    const target = sasaranBalik(halaman, jumlah, dua, arah);
    if (target !== null) ubah(target, true);
  };
  function tombol(e: KeyboardEvent<HTMLElement>) {
    if (e.target instanceof HTMLInputElement || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      balik(e.key === "ArrowLeft" ? -1 : 1);
    }
  }
  function lepas(e: TouchEvent<HTMLDivElement>) {
    const asal = sentuh.current;
    sentuh.current = null;
    const akhir = e.changedTouches[0];
    if (!asal || !akhir) return;
    const dx = akhir.clientX - asal.x;
    const dy = akhir.clientY - asal.y;
    if (Math.abs(dx) >= 55 && Math.abs(dx) > 1.6 * Math.abs(dy)) balik(dx < 0 ? 1 : -1);
  }
  function lompat(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = isian.current?.valueAsNumber;
    if (n !== undefined && Number.isInteger(n)) ubah(n);
  }
  return <section aria-label="Pembaca buku digital" className="space-y-3" onKeyDown={tombol}>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-bc-sm border border-bc-line bg-bc-surface p-2">
      <div className="flex items-center gap-1">
        <Button type="button" size="icon" variant="secondary" aria-label="Halaman sebelumnya" onClick={() => balik(-1)} disabled={pertama <= 1}><ChevronLeft size={20} aria-hidden="true" /></Button>
        <span role="status" className="px-1 text-sm tabular-nums">Posisi digital {pertama}{terakhir !== pertama ? `–${terakhir}` : ""} / {jumlah}</span>
        <Button type="button" size="icon" variant="secondary" aria-label="Halaman berikutnya" onClick={() => balik(1)} disabled={terakhir >= jumlah}><ChevronRight size={20} aria-hidden="true" /></Button>
      </div>
      <form onSubmit={lompat} className="flex flex-wrap items-center gap-2">
        <label htmlFor="nomor-halaman" className="text-sm">Ke posisi digital</label>
        <input ref={isian} id="nomor-halaman" name="halaman" aria-describedby="posisi-buku-hint" type="number" inputMode="numeric" min={1} max={jumlah} step={1}
          required defaultValue={awal} className="min-h-11 w-20 rounded-lg border border-bc-line bg-bc-surface px-2" />
        <Button type="submit" variant="secondary">Buka</Button>
      </form>
      <p id="posisi-buku-hint" className="w-full px-1 text-xs text-bc-text-2">Hitungan dimulai dari sampul dan bisa berbeda dari nomor halaman cetak.</p>
    </div>
    <div tabIndex={0} aria-label="Halaman buku. Gunakan panah kiri atau kanan untuk membalik."
      className={`${styles.panggung} rounded-bc-card border border-bc-line bg-bc-surface-2 p-2 focus-visible:outline-2 focus-visible:outline-bc-focus sm:p-4`}
      onTouchStart={e => {
        sentuh.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      }} onTouchEnd={lepas} onTouchCancel={() => { sentuh.current = null; }}>
      <div className={`${styles.bentang} ${bentang.length === 2 ? styles.dua : ""}`}>
        {[...bentang, ...(lipatan ? [lipatan.nomor] : [])].map(n => {
          const kertas = lipatan?.nomor === n ? lipatan : null;
          return <div key={n} className={styles.lembar} data-lipat={kertas?.arah}
            data-rentang={kertas ? (kertas.lebarGanda ? "dua" : "satu") : undefined}
            aria-hidden={kertas ? true : undefined}
            inert={kertas ? true : undefined}
            onAnimationEnd={e => {
              if (e.target === e.currentTarget && kertas) setLipatan(s => s === kertas ? null : s);
            }}>
            <div className={styles.muka}><HalamanFlip kode={kode} judul={judul} edisi={edisi} n={n} /></div>
          </div>;
        })}
      </div>
    </div>
  </section>;
}
