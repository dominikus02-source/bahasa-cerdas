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
  const daftar = await Promise.all(Object.entries(PPT_BUKU_PILOT).map(async ([id, ppt]) => {
    const aktif = statusPptPilot(guru.role, kodeAktif, ppt.kodeBuku) === "aktif";
    const siap = aktif && !!(await filePptPilot(id));
    return { id, ppt, aktif, siap };
  }));
  daftar.sort((a, b) => Number(b.siap) - Number(a.siap) || Number(b.aktif) - Number(a.aktif));
  return <main className="mx-auto max-w-2xl space-y-4 p-5 text-bc-text">
    <Link href="/buku-saya" className="underline">Kembali ke Buku Saya</Link>
    <h1 className="text-2xl font-bold">PPT Guru</h1>
    <p>Pilih edisi yang kamu gunakan. Nomor PPT mengikuti urutan bab dalam buku.</p>
    <ul className="space-y-3">
      {daftar.map(({ id, ppt, aktif, siap }) => (
        <li id={id} key={id} className="scroll-mt-4 space-y-3 rounded-xl border border-bc-line bg-bc-surface p-4">
          <div className="flex flex-wrap items-start gap-3">
            <span aria-hidden="true" className="rounded-lg bg-bc-surface-2 px-3 py-1 text-xl font-bold">{ppt.nomor}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-bc-text-2">Kelas IV · {ppt.edisi}</p>
              <h2 className="break-words text-lg font-semibold">PPT {ppt.nomor} · {ppt.judul}</h2>
            </div>
          </div>
          <p className="text-sm font-semibold">{siap ? "Bisa dibuka" : aktif ? "Buku aktif · PPT belum tersedia" : "Perlu kode buku"}</p>
          {!aktif ? <Link className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-bc-line px-3 font-semibold focus-visible:outline-2 sm:w-auto" href={`/buku-saya?ppt=${id}#kode-buku`}>Masukkan kode edisi {ppt.edisi}</Link>
            : siap ? <Link className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-bc-line px-3 font-semibold focus-visible:outline-2 sm:w-auto" href={`/api/buku-saya/ppt/${id}`} prefetch={false}>Buka pratinjau PPT</Link>
            : <p className="text-sm text-bc-text-2">Kode kamu sudah tercatat. Tidak perlu memasukkannya lagi.</p>}
        </li>
      ))}
    </ul>
  </main>;
}
