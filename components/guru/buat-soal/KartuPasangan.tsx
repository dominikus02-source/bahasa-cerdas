"use client";

import { Input } from "@/components/ui/input";

export default function KartuPasangan({
  nomor,
  kiri,
  kanan,
  onKiri,
  onKanan,
  onHapus,
}: {
  nomor: number;
  kiri: string;
  kanan: string;
  onKiri: (nilai: string) => void;
  onKanan: (nilai: string) => void;
  onHapus: () => void;
}) {
  const utuh = kiri.trim().length > 0 && kanan.trim().length > 0;
  return (
    <div className="rounded-bc-card border border-bc-line bg-bc-surface-2 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-bc-text">Pasangan {nomor}</p>
        <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold text-bc-danger" onClick={onHapus}>
          Hapus
        </button>
      </div>
      <div className="flex flex-col gap-2">
        <Input variant="bc" value={kiri} placeholder="Kiri" aria-label={`Kiri pasangan ${nomor}`} onChange={(event) => onKiri(event.target.value)} />
        <span className="text-center text-sm font-semibold text-bc-text-2" aria-hidden="true">↔</span>
        <Input variant="bc" value={kanan} placeholder="Kanan" aria-label={`Kanan pasangan ${nomor}`} onChange={(event) => onKanan(event.target.value)} />
      </div>
      <p className={`mt-2 break-words text-sm font-semibold ${utuh ? "text-bc-text" : "text-bc-danger"}`}>
        {utuh ? `${kiri.trim()} → ${kanan.trim()}` : "Pasangan belum lengkap"}
      </p>
    </div>
  );
}
