import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { identitasEdisiBuku } from "@/lib/buku/book-editions";
import { aksesRakFounder, daftarPptFounder, jumlahHalamanFounder, jumlahSlideFounder } from "@/lib/buku/founder-runtime";
import { pptFounderHref, rakFounderHref } from "@/lib/buku/founder-catalog";

export const dynamic = "force-dynamic";
export const metadata = { title:"Tinjau buku",robots:{index:false,follow:false} };

export default async function DetailRakFounder({params}: {params: Promise<{kode:string}>}) {
  if (!await aksesRakFounder()) notFound();
  const {kode} = await params;
  const buku = identitasEdisiBuku(kode);
  if (!buku || buku.kodeBuku !== kode) notFound();
  const decks = await daftarPptFounder(kode);
  const [halaman, siap] = await Promise.all([jumlahHalamanFounder(kode),Promise.all(decks.map(x=>jumlahSlideFounder(kode,x.nomor)))]);
  return <main className="mx-auto max-w-4xl space-y-5 text-bc-text">
    <Link href={rakFounderHref} className={buttonClass({variant:"quiet"})}>Rak Buku Saya</Link>
    <h1 className="text-2xl font-bold">{buku.judul} · {buku.edisi}</h1>
    {halaman ? <Link className={buttonClass({variant:"primary"})} href={`${rakFounderHref}/${kode}/baca`}>Baca buku digital</Link> :
      <p className="text-bc-text-2">Buku digital untuk edisi ini belum siap ditinjau.</p>}
    <section aria-label="PPT pendamping" className="space-y-3">
      <h2 className="text-xl font-bold">PPT pendamping</h2>
      <p className="text-sm text-bc-text-2">{decks.length ? `${siap.filter(Boolean).length} dari ${decks.length} siap dibuka.` : "PPT untuk edisi ini belum siap ditinjau."}</p>
      <ol className="space-y-2">{decks.map((x,i)=><li key={x.nomor} className="rounded-xl border border-bc-border bg-bc-surface p-4">
        <div className="font-semibold">PPT {x.nomor} · {x.judul}</div>
        {siap[i] ? <Link className={buttonClass({variant:"quiet"})} href={pptFounderHref(kode,x.nomor)} prefetch={false}>Buka PPT</Link> : <p className="text-sm text-bc-text-2">Belum siap ditinjau</p>}
      </li>)}</ol>
    </section>
  </main>;
}
