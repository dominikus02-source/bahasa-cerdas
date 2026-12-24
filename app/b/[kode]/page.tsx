import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { kontenBukuInteraktif } from "@/lib/buku/status-sd";
import { notFound } from "next/navigation";
import { wajibAnggotaBuku } from "@/lib/buku/akses-server";
import { normalisasiKodeBuku } from "@/lib/buku/audio";
import { cariKodeBukuSD, KATEGORI_SD, labelBagian, labelEdisi } from "@/lib/buku/indeks-sd";
import { KamusTumbuhBesar } from "../kamus-tumbuh-besar";
import { MateriBukuSD } from "../materi-sd";
import { PanduanKaryaBukuSD } from "../karya-sd";
import { RondeGimBukuSD } from "../gim-sd";
import { ContohPresentasiFelix } from "../felix-sd";

export default async function HalamanAudio({ params }: { params: Promise<{ kode: string }> }) {
  const kode = normalisasiKodeBuku((await params).kode);
  await wajibAnggotaBuku(kode);
  const indeks = cariKodeBukuSD(kode);
  if (!indeks) notFound();
  const { status, judul, contohFelix, kamusTumbuhBesar, audio: item, materi, panduan, gim } = kontenBukuInteraktif(indeks);
  const kategori = KATEGORI_SD[indeks.kategori];
  const heading = judul ?? kategori;
  const kelas = item?.kelas ?? indeks.kelas;
  const edisi = item?.edisi ?? labelEdisi(indeks.edisi);
  return (
    <>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm text-bc-text-2">
          <span>Terang Kata · Kelas {kelas}</span>
          {heading !== kategori && <Badge tone="info">{kategori}</Badge>}
        </div>
        <h1 className="text-bc-h1 break-words font-semibold">{heading}</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-bc-text-2">
          <span>{contohFelix ? "Bab 1 · Aktivitas 1.11 · Buku hlm. 35" : kamusTumbuhBesar ? "Bab 1 · Berburu kata di kamus · Buku hlm. 28–29"
            : item ? `Bab ${item.bab} · Aktivitas ${item.aktivitas}` : labelBagian(indeks.bagian)}</span>
          <span aria-hidden="true">·</span>
          <span>{edisi}</span>
        </div>
      </header>
      {item && (
        <p className="text-bc-text-2">
          {item.halaman.umum === item.halaman.kk
            ? `Buku hlm. ${item.halaman.umum} (kedua edisi)`
            : `Buku Umum hlm. ${item.halaman.umum} · Buku Khusus (KK) hlm. ${item.halaman.kk}`}
        </p>
      )}
      {status === "siap" && (
        <p className="rounded-lg bg-bc-surface-2 p-3 text-sm">Ini latihan pendamping, bukan penilaian resmi kelas. Hasil di sini tidak otomatis menjadi nilai guru. Ikuti petunjuk guru untuk tugas yang perlu dikumpulkan.</p>
      )}
      {contohFelix ? <ContohPresentasiFelix /> : kamusTumbuhBesar ? <KamusTumbuhBesar /> : materi ? <MateriBukuSD materi={materi} /> : panduan ? <PanduanKaryaBukuSD panduan={panduan} /> : gim ? <RondeGimBukuSD key={kode} gim={gim} /> : (
        <p role="status" className="rounded-lg bg-bc-surface-2 p-4">
          {item ? "Rekaman belum tersedia. Kembali ke halaman buku di atas untuk melihat petunjuk kegiatan."
            : "Kode ini tercatat. Materi digitalnya belum tersedia. Ikuti aktivitas yang tercetak di buku terlebih dahulu."}
        </p>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-bc-line pt-3">
        <Link href="/b" prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-bc-accent-strong focus-visible:outline-2">
          <ArrowLeft size={16} aria-hidden="true" /> Cari kode lain
        </Link>
        <p className="break-all text-xs text-bc-text-2">Kode: <code>{kode}</code></p>
      </footer>
    </>
  );
}
