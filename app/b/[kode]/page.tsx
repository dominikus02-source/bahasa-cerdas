import Link from "next/link";
import { notFound } from "next/navigation";
import { cariAudioBuku, normalisasiKodeBuku, urlAudioBuku } from "@/lib/buku/audio";
import { cariKodeBukuSD, KATEGORI_SD, labelBagian, labelEdisi } from "@/lib/buku/indeks-sd";
import { PemutarAudioBuku } from "../pemutar";
import { KamusTumbuhBesar } from "../kamus-tumbuh-besar";
import { cariMateriSD } from "@/lib/buku/materi-sd";
import { MateriBukuSD } from "../materi-sd";
import { cariPanduanKaryaSD } from "@/lib/buku/karya-sd";
import { PanduanKaryaBukuSD } from "../karya-sd";
import { cariLatihanTkaSD } from "@/lib/buku/tka-sd";
import { PratinjauTkaSD } from "../tka-sd";
import { cariGimBukuSD } from "@/lib/buku/gim-sd";
import { RondeGimBukuSD } from "../gim-sd";
import { HalamanJenjangAtas } from "../jenjang-atas";

export default async function HalamanKodeBuku({ params }: { params: Promise<{ kode: string }> }) {
  const mentah = (await params).kode;
  const kode = normalisasiKodeBuku(mentah);
  if (!kode) return <HalamanJenjangAtas mentah={mentah} />;
  return <HalamanAudio kode={kode} />;
}

async function HalamanAudio({ kode }: { kode: string }) {
  const kamusTumbuhBesar = kode === "BC-K4-B1-07";
  const item = cariAudioBuku(kode);
  const indeks = cariKodeBukuSD(kode);
  const kandidat = cariMateriSD(kode);
  const materi = kandidat && indeks?.edisi === kandidat.edisi && indeks.kategori === kandidat.jenis ? kandidat : undefined;
  const panduan = indeks?.kategori === "karya" && indeks.edisi === "UK" ? cariPanduanKaryaSD(kode) : undefined;
  const latihanTka = indeks?.kategori === "tka" && indeks.edisi === "UK" ? cariLatihanTkaSD(kode) : undefined;
  const gim = indeks?.kategori === "gim" && indeks.edisi === "UK" ? cariGimBukuSD(kode) : undefined;
  if (!item && !indeks) notFound();
  const src = item ? urlAudioBuku(item.berkas) : null;
  const kelas = item?.kelas ?? indeks?.kelas;
  const edisi = item?.edisi ?? (indeks ? labelEdisi(indeks.edisi) : "");
  return (
    <>
      <p className="text-bc-text-2">Terang Kata · Kelas {kelas} · {edisi}</p>
      <h1 className="text-bc-h1 break-words font-semibold">{kamusTumbuhBesar ? "Kamus Tumbuh Besar" : materi?.judul ?? panduan?.judul ?? gim?.judul ?? item?.judul ?? (indeks ? KATEGORI_SD[indeks.kategori] : "")}</h1>
      <p className="text-bc-text-2">{kamusTumbuhBesar ? "Bab 1 · Berburu kata di kamus · Buku hlm. 28–29"
          : item ? `Bab ${item.bab} · Aktivitas ${item.aktivitas}` : indeks && labelBagian(indeks.bagian)}</p>
      {item && (
        <p className="text-bc-text-2">
          {item.halaman.umum === item.halaman.kk
            ? `Buku hlm. ${item.halaman.umum} (kedua edisi)`
            : `Buku Umum hlm. ${item.halaman.umum} · Buku Khusus (KK) hlm. ${item.halaman.kk}`}
        </p>
      )}
      {kamusTumbuhBesar ? <KamusTumbuhBesar /> : materi ? <MateriBukuSD materi={materi} /> : panduan ? <PanduanKaryaBukuSD panduan={panduan} /> : latihanTka ? <PratinjauTkaSD latihan={latihanTka} /> : gim ? <RondeGimBukuSD key={kode} gim={gim} /> : src ? <PemutarAudioBuku src={src} /> : (
        <p role="status" className="rounded-lg bg-bc-surface-2 p-4">
          {item ? "Rekaman belum tersedia. Kembali ke halaman buku di atas untuk melihat petunjuk kegiatan."
            : "Kode ini tercatat. Materi digitalnya belum tersedia. Ikuti aktivitas yang tercetak di buku terlebih dahulu."}
        </p>
      )}
      <p className="break-all text-sm">Kode: <code>{kode}</code></p>
      <Link href="/b" className="underline">Cari kode lain atau lihat indeks SD</Link>
    </>
  );
}
