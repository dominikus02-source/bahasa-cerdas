import type { PublishedMedia } from "@/lib/buku/original-media-catalog";
import { CheckCircle2, Film, Headphones, LockKeyhole } from "lucide-react";
export function MediaAsliBuku({media}:{media:PublishedMedia[]}){
  if(!media.length)return null;
  return <section className="min-w-0 space-y-4 rounded-2xl border border-bc-line bg-bc-surface p-4 sm:p-5" aria-label="Media asli buku">
    <header className="flex items-start gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bc-violet-soft text-bc-violet"><Film size={21} aria-hidden="true"/></span>
      <div className="min-w-0"><p className="flex items-center gap-1 text-xs font-semibold text-bc-success"><CheckCircle2 size={14} aria-hidden="true"/>Sudah ditinjau</p>
        <h2 className="mt-1 text-bc-h2 font-bold">Media asli buku</h2>
        <p className="mt-1 text-sm leading-relaxed text-bc-text-2">Pilih edisi sesuai buku cetakmu, lalu tekan putar.</p>
      </div>
    </header>
    {media.map(m=>{
      const edition=m.edisi==="U"?"Umum":"Khusus (KK)";
      return <div key={m.edisi} className="min-w-0 space-y-3 rounded-xl border border-bc-line bg-bc-surface-2 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold">{m.jenis==="video"?<Film size={17} aria-hidden="true"/>:<Headphones size={17} aria-hidden="true"/>}{m.jenis==="video"?"Video":"Audio"} · Edisi {edition}</p>
        {m.jenis==="video"?<video aria-label={"Video asli edisi "+edition} className="aspect-video w-full rounded-lg bg-black" controls controlsList="nodownload" playsInline preload="none"><source src={m.href} type={m.mime}/></video>
          :<audio aria-label={"Audio asli edisi "+edition} className="w-full min-w-0" controls controlsList="nodownload" preload="none"><source src={m.href} type={m.mime}/></audio>}
      </div>
    })}
    <p className="flex items-start gap-2 text-xs leading-relaxed text-bc-text-2"><LockKeyhole size={15} aria-hidden="true" className="mt-0.5 shrink-0"/>Media privat untuk pengguna yang berhak. Pendamping visual atau latihan tetap tersedia di bawah jika ada.</p>
  </section>
}
