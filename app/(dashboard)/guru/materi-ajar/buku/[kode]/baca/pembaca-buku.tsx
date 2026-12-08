"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { halamanBukuGuruSrc } from "@/lib/buku/guru-rak";
import { bentangBuku, sasaranBalik } from "@/lib/buku/balik-halaman";
import styles from "./pembaca.module.css";

type Props = { kode: string; judul: string; edisi: string; jumlah: number; awal: number };

export function PembacaBuku({ kode, judul, edisi, jumlah, awal }: Props) {
  const [halaman, setHalaman] = useState(awal);
  const [dua, setDua] = useState(false);
  const [gerak, setGerak] = useState<"maju" | "mundur">("maju");
  const [animasi, setAnimasi] = useState(0);
  const sentuh = useRef<{ x: number; y: number } | null>(null);
  const isian = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const media = matchMedia("(min-width: 900px)");
    const cek = () => setDua(media.matches);
    cek();
    media.addEventListener("change", cek);
    return () => media.removeEventListener("change", cek);
  }, []);
  const bentang = bentangBuku(halaman, jumlah, dua);
  const pertama = bentang[0];
  const terakhir = bentang[bentang.length - 1];
  const ubah = (target: number) => {
    if (target === halaman || target < 1 || target > jumlah) return;
    setGerak(target > halaman ? "maju" : "mundur");
    setAnimasi(n => n + 1);
    setHalaman(target);
    if (isian.current) isian.current.value = String(target);
    const url = new URL(window.location.href);
    url.searchParams.set("halaman", String(target));
    window.history.replaceState(window.history.state, "", url.toString());
  };
  const balik = (arah: -1 | 1) => {
    const target = sasaranBalik(halaman, jumlah, dua, arah);
    if (target !== null) ubah(target);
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
        <span role="status" className="px-1 text-sm tabular-nums">Halaman {pertama}{terakhir !== pertama ? `–${terakhir}` : ""} / {jumlah}</span>
        <Button type="button" size="icon" variant="secondary" aria-label="Halaman berikutnya" onClick={() => balik(1)} disabled={terakhir >= jumlah}><ChevronRight size={20} aria-hidden="true" /></Button>
      </div>
      <form onSubmit={lompat} className="flex flex-wrap items-center gap-2">
        <label htmlFor="nomor-halaman" className="text-sm">Ke halaman</label>
        <input ref={isian} id="nomor-halaman" name="halaman" type="number" inputMode="numeric" min={1} max={jumlah} step={1}
          required defaultValue={awal} className="min-h-11 w-20 rounded-lg border border-bc-line bg-bc-surface px-2" />
        <Button type="submit" variant="secondary">Buka</Button>
      </form>
    </div>
    <div tabIndex={0} aria-label="Halaman buku. Gunakan panah kiri atau kanan untuk membalik."
      className={`${styles.panggung} rounded-bc-card border border-bc-line bg-bc-surface-2 p-2 focus-visible:outline-2 focus-visible:outline-bc-focus sm:p-4`}
      onTouchStart={e => {
        sentuh.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      }} onTouchEnd={lepas} onTouchCancel={() => { sentuh.current = null; }}>
      <div key={`${pertama}:${terakhir}:${animasi}`}
        className={`${styles.bentang} ${bentang.length === 2 ? styles.dua : ""} ${animasi ? (gerak === "maju" ? styles.maju : styles.mundur) : ""}`}>
        {bentang.map(n => <Image key={n} unoptimized src={halamanBukuGuruSrc(kode, n)}
          width={850} height={1200} alt={`Halaman ${n} dari ${judul}, edisi ${edisi}`}
          className={styles.halaman} draggable={false} />)}
      </div>
    </div>
  </section>;
}
