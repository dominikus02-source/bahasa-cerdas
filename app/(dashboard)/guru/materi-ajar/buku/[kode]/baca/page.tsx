import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { aksesEdisiBukuGuru } from "@/lib/buku/guru-rak-access";
import { bukuGuruHref, nomorHalamanBuku, rakGuruHref } from "@/lib/buku/guru-rak";
import { jumlahHalamanBuku } from "@/lib/buku/guru-rak-files";

import { PembacaBuku } from "./pembaca-buku";

export const dynamic = "force-dynamic";

export default async function BacaBukuGuru({ params, searchParams }: {
  params: Promise<{ kode: string }>;
  searchParams: Promise<{ halaman?: string | string[] }>;
}) {
  const buku = await aksesEdisiBukuGuru((await params).kode);
  if (!buku) notFound();
  const jumlah = await jumlahHalamanBuku(buku.kodeBuku);
  const raw = (await searchParams).halaman;
  const halaman = raw === undefined ? 1 : nomorHalamanBuku(raw);
  if (!jumlah || !halaman || halaman > jumlah) notFound();
  const detail = bukuGuruHref(buku.kodeBuku);
  return <div className="mx-auto max-w-6xl space-y-4 text-bc-text">
    <nav aria-label="Aksi buku" className="flex flex-wrap gap-2">
      <Link href={rakGuruHref} className={buttonClass({ variant: "quiet" })}>Rak Buku Saya</Link>
      <Link href={`${detail}#ppt-guru`} className={buttonClass({ variant: "secondary" })}>PPT Guru</Link>
    </nav>
    <header>
      <h1 className="text-xl font-bold">{buku.judul} · {buku.edisi}</h1>
      <p className="text-sm text-bc-text-2">Buku Digital · khusus baca</p>
    </header>
    <PembacaBuku kode={buku.kodeBuku} judul={buku.judul} edisi={buku.edisi} jumlah={jumlah} awal={halaman} />
  </div>;
}
