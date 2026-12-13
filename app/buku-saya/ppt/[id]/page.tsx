import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { jumlahSlidePptPilot, pptPilotBerizin } from "@/lib/buku/pilot-ppt-files";
import { PembacaPptFounder } from "@/app/(dashboard)/guru/materi-ajar/rak-founder/[kode]/ppt/[nomor]/pembaca-ppt";

export const dynamic = "force-dynamic";
export const metadata = { title: "Baca PPT Guru", robots: { index: false, follow: false } };

export default async function PembacaPptGuru({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ppt = await pptPilotBerizin(id);
  if (!ppt) notFound();
  const jumlah = await jumlahSlidePptPilot(id);
  if (!jumlah) notFound();
  return <main className="mx-auto max-w-5xl space-y-4 p-4 text-bc-text sm:p-5">
    <Link href={`/buku-saya/ppt#${id}`} className={buttonClass({ variant: "secondary" })} prefetch={false}>
      <ArrowLeft size={18} aria-hidden="true" /> Kembali ke daftar PPT
    </Link>
    <header>
      <p className="text-sm text-bc-text-2">{ppt.judulBuku} · Edisi {ppt.edisi}</p>
      <h1 className="text-2xl font-bold">PPT {ppt.nomor} · {ppt.judul}</h1>
    </header>
    <PembacaPptFounder key={id} idPilot={id} judul={ppt.judul} jumlah={jumlah} />
  </main>;
}
