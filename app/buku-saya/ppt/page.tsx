import Link from "next/link";
import { notFound } from "next/navigation";
import { aksesPilot } from "@/lib/buku/pilot-access";
import { kodeBukuPilotAktif } from "@/lib/buku/pilot-store";
import { PPT_BUKU_PILOT, statusPptPilot } from "@/lib/buku/pilot-ppt";
import { filePptPilot } from "@/lib/buku/pilot-ppt-files";

export const dynamic = "force-dynamic";

export default async function PptGuru() {
  const guru = await aksesPilot();
  if (!guru || guru.role !== "GURU") notFound();
  const kodeAktif = await kodeBukuPilotAktif(guru.id);
  return <main className="mx-auto max-w-2xl space-y-4 p-5 text-bc-text">
    <Link href="/buku-saya" className="underline">Kembali ke Buku Saya</Link>
    <h1 className="text-2xl font-bold">PPT Guru</h1>
    <p>Pilih edisi yang kamu gunakan. Nomor PPT mengikuti urutan bab dalam buku.</p>
    <ul className="space-y-3">
      {await Promise.all(Object.entries(PPT_BUKU_PILOT).map(async ([id, ppt]) => {
        const aktif = statusPptPilot(guru.role, kodeAktif, ppt.kodeBuku) === "aktif";
        const siap = aktif && !!(await filePptPilot(id));
        return <li key={id} className="space-y-2 rounded-lg border border-bc-line p-4">
          <h2 className="font-semibold">{ppt.nomor} · {ppt.judul}</h2>
          <p>Terang Kata · Kelas IV · {ppt.edisi}</p>
          {!aktif ? <>
            <p>Masukkan kode buku edisi ini untuk membuka PPT.</p>
            <Link className="inline-flex min-h-11 items-center underline" href="/buku-saya?lanjut=ppt#kode-buku">Masukkan kode buku</Link>
          </> : siap ? <Link className="inline-flex min-h-11 items-center underline" href={`/api/buku-saya/ppt/${id}`} prefetch={false}>Buka pratinjau PPT</Link>
            : <p role="status">Buku sudah aktif. Pratinjau PPT belum tersedia.</p>}
        </li>;
      }))}
    </ul>
  </main>;
}
