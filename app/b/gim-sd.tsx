"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import type { GimBukuSD } from "@/lib/buku/gim-sd";

type Ronde = {
  tahap: "awal" | "main" | "selesai";
  indeks: number;
  poin: number;
  pilihan: number | null;
};

const baru: Ronde = { tahap: "awal", indeks: 0, poin: 0, pilihan: null };

// The server can render the start button before React can handle its events.
const subscribeReadiness = () => () => {};
const readyOnClient = () => true;
const notReadyOnServer = () => false;

export function RondeGimBukuSD({ gim }: { gim: GimBukuSD }) {
  const [ronde, setRonde] = useState(baru);
  const siap = useSyncExternalStore(subscribeReadiness, readyOnClient, notReadyOnServer);
  const judulLangkah = useRef<HTMLHeadingElement>(null);
  const { tahap, indeks, poin, pilihan } = ronde;
  const soal = gim.soal[indeks];
  const akhir = indeks + 1 === gim.soal.length;

  useEffect(() => {
    if (tahap !== "awal") judulLangkah.current?.focus();
  }, [tahap, indeks]);

  function mulai() {
    setRonde({ ...baru, tahap: "main" });
  }

  function jawab(jawaban: number) {
    setRonde(r => {
      if (r.tahap !== "main" || r.indeks !== indeks || r.pilihan !== null) return r;
      return { ...r, pilihan: jawaban, poin: r.poin + Number(jawaban === soal.benar) };
    });
  }

  function lanjut() {
    setRonde(r => {
      if (r.tahap !== "main" || r.indeks !== indeks || r.pilihan === null) return r;
      return akhir ? { ...r, tahap: "selesai" } : { ...r, indeks: r.indeks + 1, pilihan: null };
    });
  }

  return (
    <section aria-label="Ronde gim" className="space-y-4 rounded-lg border border-bc-line bg-bc-surface-2 p-4">
      {tahap === "awal" ? (
        <>
          <p>{gim.petunjuk}</p>
          <p className="text-sm text-bc-text-2">{gim.soal.length} soal · Tanpa batas waktu</p>
          <Button type="button" variant="primary" size="lg" className="w-full sm:w-auto" disabled={!siap} onClick={mulai}>Mulai bermain</Button>
          {!siap && <p className="text-sm text-bc-text-2" role="status">Menyiapkan gim…</p>}
          <noscript><p>Buka halaman dengan JavaScript aktif untuk bermain.</p></noscript>
        </>
      ) : tahap === "selesai" ? (
        <>
          <h2 ref={judulLangkah} tabIndex={-1} className="text-lg font-semibold">Ronde selesai</h2>
          <p>{poin} dari {gim.soal.length} jawaban tepat.</p>
          <Button type="button" variant="primary" size="lg" className="w-full sm:w-auto" onClick={mulai}>Main lagi</Button>
        </>
      ) : (
        <>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-bc-text-2">Soal {indeks + 1} dari {gim.soal.length}</p>
            <div role="progressbar" aria-label="Kemajuan ronde" aria-valuemin={0}
              aria-valuemax={gim.soal.length} aria-valuenow={indeks + Number(pilihan !== null)}
              className="flex gap-1.5">
              {gim.soal.map((step, i) => (
                <span key={step.tanya} aria-hidden="true"
                  className={`h-1.5 flex-1 rounded-full ${i < indeks || (i === indeks && pilihan !== null)
                    ? "bg-bc-accent" : i === indeks ? "bg-bc-violet" : "bg-bc-line-strong"}`} />
              ))}
            </div>
          </div>
          <h2 ref={judulLangkah} tabIndex={-1} className="text-lg font-semibold">{soal.tanya}</h2>
          <div className="grid gap-2">
            {soal.pilihan.map((label, i) => (
              <Button key={label} type="button" variant={pilihan === i ? "soft" : "secondary"}
                aria-pressed={pilihan === i} aria-disabled={pilihan !== null} tabIndex={pilihan !== null && pilihan !== i ? -1 : undefined} onClick={() => jawab(i)}
                className="h-auto min-h-11 w-full justify-start whitespace-normal py-2 text-left">
                {label}
              </Button>
            ))}
          </div>
          <div role="status" aria-atomic="true">
            {pilihan !== null && <p><strong>{pilihan === soal.benar ? "Tepat." : "Belum tepat."}</strong> {soal.alasan}</p>}
          </div>
          {pilihan !== null && (
            <Button type="button" variant="primary" size="lg" className="w-full sm:w-auto" onClick={lanjut}>{akhir ? "Lihat hasil" : "Soal berikutnya"}</Button>
          )}
        </>
      )}
    </section>
  );
}
