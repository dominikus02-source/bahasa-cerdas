import { notFound } from "next/navigation";
import Link from "next/link";
import { DAFTAR_EDISI_BUKU } from "@/lib/buku/book-editions";
import { aksesRakFounder } from "@/lib/buku/founder-runtime";
import { rakFounderHref } from "@/lib/buku/founder-catalog";

export const dynamic = "force-dynamic";
export const metadata = { title:"Rak Buku Saya", robots:{index:false,follow:false} };

export default async function RakFounder() {
  if (!await aksesRakFounder()) notFound();
  return <main className="mx-auto max-w-6xl space-y-6 text-bc-text">
    <header><p className="font-semibold text-bc-text-2">Akses founder</p><h1 className="text-2xl font-bold">Rak Buku Saya</h1>
    <p className="text-bc-text-2">Pilih kelas dan edisi untuk meninjau buku siswa dan PPT pendamping. Tidak perlu kode buku.</p></header>
    {([[1,6,"SD"],[7,9,"SMP"],[10,12,"SMA"]] as const).map(([a,b,label]) =>
      <section className="space-y-3" key={label} aria-label={label}><h2 className="text-xl font-bold">{label}</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {DAFTAR_EDISI_BUKU.filter(x=>x.kelas>=a&&x.kelas<=b).map(x=>
        <li className="rounded-xl border border-bc-border bg-bc-surface p-4" key={x.kodeBuku}>
          <Link href={`${rakFounderHref}/${x.kodeBuku}`} prefetch={false} className="block font-semibold">{x.judul} · {x.edisi}</Link>
          <p className="text-sm text-bc-text-2">Buku digital dan PPT pendamping</p>
        </li>)}</ul></section>)}
  </main>;
}
