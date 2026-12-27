"use client";
import { useState, useSyncExternalStore } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TkaDummy } from "./tka-dummy";
import type { TkaPaket } from "@/lib/buku/tka-dummy";

const subscribeReady=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
export function PilihanTkaSD({paket}:{paket:readonly TkaPaket[]}) {
  const siap=useSyncExternalStore(subscribeReady,clientReady,serverReady);
  const [pilihan,setPilihan] = useState<string|null>(null);
  const current = paket.find(p=>p.kode===pilihan);
  return <section className="space-y-3" aria-label="Pilihan latihan TKA kelas VI">
    <Card as="section" variant="surface" className="bb-panel">
      <h2 className="font-semibold">Latihan TKA Kelas VI</h2>
      <p className="text-sm text-bc-text-2">Kode Semester 1 dan 2 menyediakan kedua paket pendamping. Latihan 30 soal selama 75 menit ini terpisah dari asesmen semester 90 menit dalam buku. Soal latihan baru BCI, bukan soal resmi TKA atau salinan soal cetak.</p>
      {current ? <Button variant="secondary" className="w-fit max-w-full" onClick={()=>{if(window.confirm("Kembali ke pilihan paket? Jawaban latihan saat ini akan terhapus."))setPilihan(null)}}>Pilih paket lain</Button> :
        <div className="flex flex-wrap gap-2">
          {paket.map((p,i)=><Button key={p.kode} variant="primary" disabled={!siap} className="w-fit max-w-full" onClick={()=>setPilihan(p.kode)}>Pilih Paket {i===0?"A":"B"}</Button>)}
        </div>}
    </Card>
    {current&&<TkaDummy key={current.kode} paket={current}/>}
  </section>
}
