import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, buttonClass } from "@/components/ui/button";
import { aksesEdisiBukuGuru } from "@/lib/buku/guru-rak-access";
import { bukuGuruHref, halamanBukuGuruSrc, nomorHalamanBuku } from "@/lib/buku/guru-rak";
import { jumlahHalamanBuku } from "@/lib/buku/guru-rak-files";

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
  const reader = `${detail}/baca`;
  const nav = buttonClass({ variant: "secondary" });
  return <div className="mx-auto max-w-3xl space-y-4 text-bc-text">
    <Link href={detail} className={buttonClass({ variant: "quiet" })}>Kembali ke buku</Link>
    <header>
      <h1 className="text-xl font-bold">{buku.judul} · {buku.edisi}</h1>
      <p className="text-sm text-bc-text-2">Halaman {halaman} dari {jumlah} · khusus baca</p>
    </header>
    <nav aria-label="Navigasi halaman" className="flex flex-wrap items-center gap-2">
      {halaman > 1 && <Link className={nav} prefetch={false} href={`${reader}?halaman=${halaman - 1}`}>Sebelumnya</Link>}
      {halaman < jumlah && <Link className={nav} prefetch={false} href={`${reader}?halaman=${halaman + 1}`}>Berikutnya</Link>}
      <form action={reader} method="get" className="flex items-center gap-2">
        <label htmlFor="nomor-halaman" className="text-sm">Ke halaman</label>
        <input id="nomor-halaman" name="halaman" type="number" min={1} max={jumlah} step={1}
          required defaultValue={halaman} className="min-h-11 w-20 rounded-lg border border-bc-line bg-bc-surface px-2" />
        <Button type="submit" variant="secondary">Buka</Button>
      </form>
    </nav>
    <Image unoptimized src={halamanBukuGuruSrc(buku.kodeBuku, halaman)} width={850} height={1200}
      alt={`Halaman ${halaman} dari ${buku.judul}, edisi ${buku.edisi}`}
      className="mx-auto h-auto w-full rounded-bc-sm border border-bc-line" />
  </div>;
}
