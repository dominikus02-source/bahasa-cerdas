import Image from "next/image";
import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { pemirsaBukuPilot } from "@/lib/buku/guru-rak-access";
import { bukuGuruHref, halamanBukuGuruSrc, rakBisaDibacaPilot } from "@/lib/buku/guru-rak";
import { jumlahHalamanBuku } from "@/lib/buku/guru-rak-files";

export async function RakBukuGuru() {
  const pemirsa = await pemirsaBukuPilot();
  if (!pemirsa) return null;
  let rak: ReturnType<typeof rakBisaDibacaPilot>;
  try { rak = rakBisaDibacaPilot(pemirsa.aktor, await pemirsa.kodeAktif()); }
  catch {
    return <Card as="section" variant="surface" className="mb-6">
      <h2 className="font-semibold">Rak Buku Saya</h2>
      <p className="text-sm text-bc-text-2">Rak belum bisa dibuka. Muat ulang halaman untuk mencoba lagi.</p>
    </Card>;
  }
  const sampul = new Set((await Promise.all(rak.flatMap(({ buku }) => buku).map(async b =>
    await jumlahHalamanBuku(b.kodeBuku) ? b.kodeBuku : null))).filter(Boolean));
  return <section id="rak-buku-guru" aria-labelledby="judul-rak-buku" className="mb-8 scroll-mt-4 space-y-4 text-bc-text">
    <Card variant="surface" accent className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-bc-text-2">Materi Ajar</p>
          <h2 id="judul-rak-buku" className="text-xl font-bold">Rak Buku Saya</h2>
          <p className="text-sm text-bc-text-2">{pemirsa.aktor.isFounder ? "Akses Founder · baca buku dan buka PPT yang tersedia tanpa kode." : "Ketuk buku aktif untuk mulai membaca. PPT Guru tetap tersedia dari buku."}</p>
        </div>
        {!pemirsa.aktor.isFounder && <Link href="/buku-saya#kode-buku" className={buttonClass({ variant: "secondary" })}>Aktifkan buku</Link>}
      </div>
      {!rak.length && <p className="rounded-bc-sm bg-bc-surface-2 p-4 text-sm">Rak masih kosong. Masukkan nomor seri untuk menambahkan buku pertama.</p>}
      {rak.map(({ jenjang, buku }) => <div key={jenjang} className="space-y-2">
        <h3 className="text-sm font-semibold text-bc-text-2">{jenjang} · {buku.length} buku</h3>
        <ul className="grid grid-cols-2 gap-3 border-b-4 border-bc-line pb-3 sm:grid-cols-3 lg:grid-cols-5">
          {buku.map(b => <li key={b.kodeBuku} className="min-w-0">
            <Link href={sampul.has(b.kodeBuku) ? `${bukuGuruHref(b.kodeBuku)}/baca` : bukuGuruHref(b.kodeBuku)} prefetch={false} className="group block h-full rounded-bc-sm border border-bc-line bg-bc-surface p-2 focus-visible:outline-2 focus-visible:outline-bc-focus sm:p-3">
              <div className="mx-auto flex aspect-[7/10] w-full max-w-32 items-center justify-center overflow-hidden rounded-bc-xs bg-bc-aud-soft shadow-bc-1">
                {sampul.has(b.kodeBuku)
                  ? <Image unoptimized src={halamanBukuGuruSrc(b.kodeBuku, 1)} alt="" width={128} height={183} className="h-full w-full object-contain" />
                  : <div className="flex flex-col items-center gap-2 p-2 text-center text-bc-aud"><BookOpen size={24} aria-hidden="true" /><span className="break-words text-sm font-semibold">Kelas {b.kelas}</span></div>}
              </div>
              <div className="mt-2 space-y-1">
                <p className="flex items-start gap-1 break-words text-sm font-semibold"><span className="min-w-0 flex-1">{b.judul}</span><ChevronRight size={15} className="mt-0.5 shrink-0" aria-hidden="true" /></p>
                <p className="text-xs text-bc-text-2">{b.edisi}</p>
                <Badge tone="success">{pemirsa.aktor.isFounder ? (sampul.has(b.kodeBuku) ? "Bisa dibaca" : "Buku Digital belum tersedia") : "Aktif"}</Badge>
              </div>
            </Link>
          </li>)}
        </ul>
      </div>)}
    </Card>
  </section>;
}
