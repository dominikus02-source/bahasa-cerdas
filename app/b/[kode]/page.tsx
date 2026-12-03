import Link from "next/link";
import { notFound } from "next/navigation";
import { cariAudioBuku, normalisasiKodeBuku, urlAudioBuku } from "@/lib/buku/audio";
import { cariKodeBukuSD, KATEGORI_SD, labelBagian, labelEdisi } from "@/lib/buku/indeks-sd";
import { PemutarAudioBuku } from "../pemutar";
import { KamusTumbuhBesar } from "../kamus-tumbuh-besar";

export default async function HalamanAudio({ params }: { params: Promise<{ kode: string }> }) {
  const kode = normalisasiKodeBuku((await params).kode);
  const kamusTumbuhBesar = kode === "BC-K4-B1-07";
  const item = cariAudioBuku(kode);
  const indeks = cariKodeBukuSD(kode);
  if (!item && !indeks) notFound();
  const src = item ? urlAudioBuku(item.berkas) : null;
  const kelas = item?.kelas ?? indeks?.kelas;
  const edisi = item?.edisi ?? (indeks ? labelEdisi(indeks.edisi) : "");
  return (
    <>
      <p className="text-bc-text-2">Terang Kata · Kelas {kelas} · {edisi}</p>
      <h1 className="text-bc-h1 break-words font-semibold">{kamusTumbuhBesar ? "Kamus Tumbuh Besar" : item?.judul ?? (indeks ? KATEGORI_SD[indeks.kategori] : "")}</h1>
      <p className="text-bc-text-2">{kamusTumbuhBesar ? "Bab 1 · Berburu kata di kamus · Buku hlm. 28–29"
          : item ? `Bab ${item.bab} · Aktivitas ${item.aktivitas}` : indeks && labelBagian(indeks.bagian)}</p>
      {kamusTumbuhBesar ? <KamusTumbuhBesar /> : src ? <PemutarAudioBuku src={src} /> : (
        <p role="status" className="rounded-lg bg-bc-surface-2 p-4">
          {item ? "Rekaman belum tersedia. Untuk mengerjakan kegiatan menyimak ini, tunggu audio resmi dari BahasaCerdas."
            : "Kode ini tercatat. Materi digitalnya belum tersedia. Ikuti aktivitas yang tercetak di buku terlebih dahulu."}
        </p>
      )}
      <p className="break-all text-sm">Kode: <code>{kode}</code></p>
      <Link href="/b" className="underline">Cari kode lain atau lihat indeks SD</Link>
    </>
  );
}

