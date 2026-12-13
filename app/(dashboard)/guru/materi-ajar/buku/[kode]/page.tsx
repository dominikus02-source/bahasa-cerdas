import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { aksesEdisiBukuGuru } from "@/lib/buku/guru-rak-access";
import { bukuGuruHref, rakGuruHref } from "@/lib/buku/guru-rak";
import { jumlahHalamanBuku } from "@/lib/buku/guru-rak-files";
import { PPT_BUKU_PILOT } from "@/lib/buku/pilot-ppt";
import { jumlahSlidePptPilot } from "@/lib/buku/pilot-ppt-files";

export const dynamic = "force-dynamic";

export default async function BukuGuru({ params }: { params: Promise<{ kode: string }> }) {
  const buku = await aksesEdisiBukuGuru((await params).kode);
  if (!buku) notFound();
  const [jumlah, ppt] = await Promise.all([
    jumlahHalamanBuku(buku.kodeBuku),
    Promise.all(Object.entries(PPT_BUKU_PILOT).filter(([, item]) => item.kodeBuku === buku.kodeBuku)
      .map(async ([id, item]) => ({ id, ...item, siap: !!await jumlahSlidePptPilot(id) }))),
  ]);
  ppt.sort((a, b) => Number(a.nomor) - Number(b.nomor));

  const siapPpt = ppt.filter(item => item.siap).length;
  return <div className="mx-auto max-w-4xl space-y-4 text-bc-text">
    <Link href={rakGuruHref} className={buttonClass({ variant: "quiet" })}>Kembali ke Rak Buku Saya</Link>
    <header className="space-y-2 rounded-bc-card border border-bc-line bg-bc-aud-soft p-4 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-bc-aud">Buku Hibrida</p>
      <h1 className="text-2xl font-bold sm:text-3xl">{buku.judul}</h1>
      <p className="text-bc-text-2">Edisi {buku.edisi}</p>
      <div className="flex flex-wrap gap-2">
        {jumlah && <Link href={`${bukuGuruHref(buku.kodeBuku)}/baca`} prefetch={false} className={buttonClass({ variant: "primary" })}>Baca Buku Digital</Link>}
        {siapPpt > 0 && <Link href="#ppt-guru" className={buttonClass({ variant: "secondary" })}>Pilih PPT Guru ({siapPpt})</Link>}
      </div>
    </header>
    <Card as="section" variant="surface" className="space-y-3">
      <h2 className="text-lg font-bold">Buku Digital</h2>
      {jumlah
        ? <p className="text-sm text-bc-text-2">{jumlah} halaman · khusus baca di BahasaCerdas.</p>
        : <p className="text-sm text-bc-text-2">Buku digital belum tersedia untuk edisi ini.</p>}
    </Card>
    <Card id="ppt-guru" as="section" variant="surface" className="scroll-mt-4 space-y-3">
      <h2 className="text-lg font-bold">PPT Guru</h2>
      {ppt.length > 0 ? <ul className="space-y-3">
        {ppt.map(({ id, nomor, judul, siap }) => <li key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-bc-sm border border-bc-line p-3">
          <span className="break-words font-semibold">PPT {nomor} · {judul}</span>
          {siap ? <Link href={`/buku-saya/ppt/${id}`} prefetch={false} className={buttonClass({ variant: "secondary" })}>Lihat PPT {nomor}</Link>
            : <span className="text-sm text-bc-text-2">Pratinjau belum tersedia</span>}
        </li>)}
      </ul> : <p className="text-sm text-bc-text-2">PPT belum tersedia untuk edisi ini.</p>}
    </Card>
  </div>;
}
