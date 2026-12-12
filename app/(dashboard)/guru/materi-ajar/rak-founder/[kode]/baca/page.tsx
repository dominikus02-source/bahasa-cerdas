import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { identitasEdisiBuku } from "@/lib/buku/book-editions";
import { aksesRakFounder, jumlahHalamanFounder } from "@/lib/buku/founder-runtime";
import { nomorHalamanFounder } from "@/lib/buku/founder-policy";
import { rakFounderHref } from "@/lib/buku/founder-catalog";
import { PembacaBuku } from "./pembaca-buku";

export const dynamic = "force-dynamic";
export const metadata = { title:"Buku Digital",robots:{index:false,follow:false} };

export default async function BacaFounder({params,searchParams}: {
  params: Promise<{kode:string}>; searchParams: Promise<{halaman?:string|string[]}>;
}) {
  if (!await aksesRakFounder()) notFound();
  const {kode} = await params;
  const buku = identitasEdisiBuku(kode);
  if (!buku || buku.kodeBuku !== kode) notFound();
  const jumlah = await jumlahHalamanFounder(kode);
  const param = (await searchParams).halaman;
  const awal = param === undefined ? 1 : nomorHalamanFounder(param);
  if (!jumlah || !awal || awal>jumlah) notFound();
  return <section className="mx-auto max-w-6xl space-y-4 text-bc-text">
    <Link className={buttonClass({variant:"quiet"})} href={`${rakFounderHref}/${kode}`}>Kembali ke buku</Link>
    <h1 className="text-xl font-bold">{buku.judul} · {buku.edisi}</h1>
    <PembacaBuku kode={kode} judul={buku.judul} edisi={buku.edisi} jumlah={jumlah} awal={awal}/>
  </section>;
}
