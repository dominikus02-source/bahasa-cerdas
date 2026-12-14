"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { slidePptFounderSrc } from "@/lib/buku/founder-catalog";

function Slide({ src, alt }: { src: string; alt: string }) {
  const [status, setStatus] = useState<"memuat" | "tampil" | "gagal">("memuat");
  const [percobaan, setPercobaan] = useState(0);
  return <div className="overflow-hidden rounded-xl border border-bc-border bg-bc-surface">
    {status === "memuat" && <p role="status" className="px-4 py-3 text-sm">Memuat slide…</p>}
    {status === "gagal" && <div className="space-y-2 p-4">
      <p role="alert">Slide belum bisa dimuat. Coba lagi atau masuk kembali jika sesi berakhir.</p>
      <button className={buttonClass({ variant: "secondary" })} type="button"
        onClick={() => { setStatus("memuat"); setPercobaan(value => value + 1); }}>Coba lagi</button>
    </div>}
    {/* Keep the request same-origin and session-bound. Do not use the image optimization cache. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img key={percobaan} src={percobaan ? `${src}?ulang=${percobaan}` : src} alt={alt}
      draggable={false} decoding="async" onLoad={() => setStatus("tampil")} onError={() => setStatus("gagal")}
      className={status === "gagal" ? "hidden" : "block h-auto w-full"} />
  </div>;
}

type SumberPpt = { kode: string; nomor: string; idPilot?: never } | { kode?: never; nomor?: never; idPilot: string };

export function PembacaPptFounder({ kode, nomor, idPilot, judul, jumlah }: SumberPpt & { judul: string; jumlah: number }) {
  const [halaman, setHalaman] = useState(1);
  const pindah = (delta: number) => setHalaman(n => Math.max(1, Math.min(jumlah, n + delta)));
  return <section aria-label="Pembaca PPT" className="space-y-3" onKeyDown={event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      pindah(event.key === "ArrowLeft" ? -1 : 1);
    }
  }}>
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 sm:gap-3">
      <button aria-label="Slide sebelumnya" className={buttonClass({ variant: "secondary" })} type="button"
        disabled={halaman === 1} onClick={() => pindah(-1)}>Balik</button>
      <span role="status" className="whitespace-nowrap px-1 text-center text-sm tabular-nums">{halaman} / {jumlah}</span>
      <button aria-label="Slide berikutnya" className={buttonClass({ variant: "secondary" })} type="button"
        disabled={halaman === jumlah} onClick={() => pindah(1)}>Lanjut</button>
    </div>
    <Slide key={halaman} src={idPilot === undefined ? slidePptFounderSrc(kode, nomor, halaman) : `/api/buku-saya/ppt/${encodeURIComponent(idPilot)}?slide=${halaman}`} alt={`${judul}, slide ${halaman} dari ${jumlah}`} />
  </section>;
}
