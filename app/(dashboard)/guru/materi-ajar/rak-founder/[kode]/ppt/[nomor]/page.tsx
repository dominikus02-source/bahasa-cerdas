import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { identitasEdisiBuku } from "@/lib/buku/book-editions";
import { rakFounderHref } from "@/lib/buku/founder-catalog";
import { aksesRakFounder, daftarPptFounder, jumlahSlideFounder } from "@/lib/buku/founder-runtime";
import { PembacaPptFounder } from "./pembaca-ppt";

export const dynamic = "force-dynamic";
export const metadata = { title: "Baca PPT", robots: { index: false, follow: false } };

export default async function BacaPptFounder({ params }: { params: Promise<{ kode: string; nomor: string }> }) {
  if (!await aksesRakFounder()) notFound();
  const { kode, nomor } = await params;
  const buku = identitasEdisiBuku(kode);
  if (buku?.kodeBuku !== kode) notFound();
  const [daftar, jumlah] = await Promise.all([daftarPptFounder(kode), jumlahSlideFounder(kode, nomor)]);
  const ppt = daftar.find(item => item.nomor === nomor);
  if (!ppt || !jumlah) notFound();
  return (
    <main className="mx-auto max-w-5xl space-y-4 text-bc-text">
      <Link href={`${rakFounderHref}/${kode}`} className={buttonClass({ variant: "quiet" })}>Kembali ke daftar PPT</Link>
      <header>
        <p className="text-sm text-bc-text-2">{buku.judul} · {buku.edisi}</p>
        <h1 className="text-2xl font-bold">PPT {nomor} · {ppt.judul}</h1>
      </header>
      <PembacaPptFounder key={`${kode}.${nomor}`} kode={kode} nomor={nomor} judul={ppt.judul} jumlah={jumlah} />
    </main>
  );
}
