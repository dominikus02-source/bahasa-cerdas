import type { PublishedMedia } from "@/lib/buku/original-media-catalog";
export function MediaAsliBuku({media}:{media:PublishedMedia[]}){
  if(!media.length)return null;
  return <section className="space-y-3 rounded-xl border border-bc-line bg-bc-surface p-4" aria-label="Media asli buku">
    <h2 className="font-semibold">Media asli buku</h2>
    <p className="text-sm text-bc-text-2">Versi yang telah ditinjau. Pilih edisi sesuai buku cetakmu. Pendamping visual atau latihan tetap tersedia di bawah jika ada.</p>
    {media.map(m=><div key={m.edisi} className="space-y-1">
      <p className="text-sm font-semibold">Edisi {m.edisi==="U"?"Umum":"Khusus (KK)"}</p>
      {m.jenis==="video"?<video aria-label={"Video asli edisi "+m.edisi} className="w-full rounded-lg" controls controlsList="nodownload" playsInline preload="none"><source src={m.href} type={m.mime}/></video>
        :<audio aria-label={"Audio asli edisi "+m.edisi} className="w-full" controls controlsList="nodownload" preload="none"><source src={m.href} type={m.mime}/></audio>}
    </div>)}
  </section>
}
