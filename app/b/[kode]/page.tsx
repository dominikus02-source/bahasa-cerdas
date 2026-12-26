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
import { cariKodeBukuMenengah, labelBagianMenengah, seriBukuMenengah, halamanBukuMenengah } from "@/lib/buku/indeks-menengah";
import { kontenBukuMenengah } from "@/lib/buku/status-menengah";
import { MateriMenengah } from "../materi-menengah";
import { cariAktivitasMenengah, cariAktivitasSD, cariJudulCetakSD } from "@/lib/buku/aktivitas-menengah";
import { AktivitasBukuMenengah } from "../aktivitas-menengah";
import { handoffBuku } from "@/lib/buku/handoff-menengah";
import { cariVideoBuku } from "@/lib/buku/video-menengah";
import { VideoPendamping } from "../video-menengah";
import { AudioPerangkat } from "../audio-perangkat";
import { cariNaskahBuku } from "@/lib/buku/audio-naskah";
import { cariTkaDummy } from "@/lib/buku/tka-dummy";
import { TkaDummy } from "../tka-dummy";
import { TugasBuku } from "../tugas-buku";
import { publishedOriginalMedia } from "@/lib/buku/original-media-catalog";
import { MediaAsliBuku } from "../media-asli";

export default async function HalamanAudio({ params }: { params: Promise<{ kode: string }> }) {
  const kode = normalisasiKodeBuku((await params).kode);
  const user = await wajibAnggotaBuku(kode);
  const original = await publishedOriginalMedia(kode);
  const menengah = cariKodeBukuMenengah(kode);
  if (menengah) {
    const konten = kontenBukuMenengah(menengah);
    const aktivitas = cariAktivitasMenengah(menengah.kode);
    const handoff = handoffBuku(menengah,user);
    const video = cariVideoBuku(menengah.kode);
    const naskah = cariNaskahBuku(menengah.kode);
    const tka = cariTkaDummy(menengah.kode);
    return (
      <>
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-bc-text-2">
            <span>{seriBukuMenengah(menengah.kelas)} · Kelas {menengah.kelas}</span>
            <Badge tone="info">{KATEGORI_SD[menengah.kategori]}</Badge>
          </div>
          <h1 className="text-bc-h1 break-words font-semibold">{menengah.judul}</h1>
          <p className="text-sm text-bc-text-2">{menengah.kategori === "tka" ? "Pendamping TKA" : labelBagianMenengah(menengah.bagian)} · {labelEdisi(menengah.edisi)}</p>
          {(["U", "K"] as const).filter(edisi => menengah.edisi === "UK" || menengah.edisi === edisi).map(edisi => {
            const lokasi = halamanBukuMenengah(menengah, edisi);
            return lokasi ? <p key={edisi} className="text-xs text-bc-text-2">Buku {labelEdisi(edisi)} · hlm. {lokasi}</p> : null;
          })}
          {(["U", "K"] as const).map(edisi => {
            const v = menengah.varian?.[edisi];
            return v?.judul && v.judul !== menengah.judul ? <p key={edisi} className="text-sm text-bc-text-2">{labelEdisi(edisi)}: {v.judul}</p> : null;
          })}
        </header>
        <p className="rounded-lg bg-bc-surface-2 p-3 text-sm">Ini pendamping buku, bukan penilaian resmi kelas. Hasil di sini tidak otomatis menjadi nilai guru. Ikuti petunjuk guru untuk tugas yang perlu dikumpulkan.</p>
        {original.length > 0 && <MediaAsliBuku media={original} />}
        {video && <VideoPendamping video={video} />}
        {naskah && <AudioPerangkat key={menengah.kode} naskah={naskah} />}
        {konten.status !== "siap" && <p role="status" className="rounded-lg border border-bc-line p-4">
          {(menengah.kategori === "audio" || menengah.kategori === "video") && original.length ? "Media asli tersedia untuk edisi yang tercantum di atas. Pendamping tetap tersedia jika ada." : menengah.kategori === "audio" ? "Rekaman belum tersedia." : menengah.kategori === "video" ? (video ? "Video asli yang disebut pada buku belum terverifikasi; video pendamping tersedia di atas." : "Video belum tersedia.") : "Fitur interaktif sesuai aktivitas buku belum tersedia."} Kode buku ini sudah dikenali. Ikuti petunjuk pendamping di bawah (jika tersedia) atau aktivitas di buku.
        </p>}
        {tka ? <TkaDummy key={menengah.kode} paket={tka} /> : aktivitas && aktivitas.jenis !== "panduan" ? <AktivitasBukuMenengah key={menengah.kode} aktivitas={aktivitas} /> : null}
        {konten.materi && <MateriMenengah materi={konten.materi} />}
        {<TugasBuku kode={menengah.kode} actor={user} />}
        {handoff && !["EVALUASI","UJI","SUMATIF"].includes(menengah.aksi ?? "") && <section className="space-y-2 rounded-xl border border-bc-line p-4">
          <h2 className="font-semibold">Lanjutkan di BahasaCerdas</h2>
          <p className="text-sm text-bc-text-2">{handoff.note}</p>
          <Link href={handoff.href} prefetch={false} className="inline-flex min-h-12 items-center rounded-lg bg-bc-accent px-4 font-semibold text-white focus-visible:outline-2">{handoff.label}</Link>
        </section>}
        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-bc-line pt-3">
          <Link href={`/b?kelas=${menengah.kelas}#indeks`} prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-bc-accent-strong focus-visible:outline-2">
            <ArrowLeft size={16} aria-hidden="true" /> Cari kode kelas {menengah.kelas}
          </Link>
          <p className="break-all text-xs text-bc-text-2">Kode: <code>{kode}</code></p>
        </footer>
      </>
    );
  }
  const indeks = cariKodeBukuSD(kode);
  if (!indeks) notFound();
  const { status, judul, contohFelix, kamusTumbuhBesar, audio: item, materi, panduan, gim } = kontenBukuInteraktif(indeks);
  const kategori = KATEGORI_SD[indeks.kategori];
  const videoSD = status !== "siap" ? cariVideoBuku(indeks.kode) : null;
  const naskahSD = status !== "siap" ? cariNaskahBuku(indeks.kode) : null;
  const tambahanSD = status !== "siap" ? cariAktivitasSD(indeks.kode) : undefined;
  const heading = judul ?? cariJudulCetakSD(indeks.kode) ?? kategori;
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
      {original.length > 0 && <MediaAsliBuku media={original} />}
      {videoSD && <VideoPendamping video={videoSD} />}
      {naskahSD && <AudioPerangkat key={indeks.kode} naskah={naskahSD} />}
      {tambahanSD && tambahanSD.jenis !== "panduan" && <AktivitasBukuMenengah key={indeks.kode} aktivitas={tambahanSD} />}
      {contohFelix ? <ContohPresentasiFelix /> : kamusTumbuhBesar ? <KamusTumbuhBesar /> : materi ? <MateriBukuSD materi={materi} /> : panduan ? <PanduanKaryaBukuSD panduan={panduan} /> : gim ? <RondeGimBukuSD key={kode} gim={gim} /> : (
        <p role="status" className="rounded-lg bg-bc-surface-2 p-4">
          {original.length ? "Media asli tersedia untuk edisi yang tercantum di atas." : item ? "Rekaman belum tersedia. Kembali ke halaman buku di atas untuk melihat petunjuk kegiatan."
            : tambahanSD && tambahanSD.jenis !== "panduan" ? "Pendamping mandiri tersedia di atas. Fitur digital khusus pada buku masih menyusul." : "Kode ini tercatat. Materi digitalnya belum tersedia. Ikuti aktivitas yang tercetak di buku terlebih dahulu."}
        </p>
      )}
      <TugasBuku kode={indeks.kode} actor={user} />
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-bc-line pt-3">
        <Link href="/b" prefetch={false} className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-bc-accent-strong focus-visible:outline-2">
          <ArrowLeft size={16} aria-hidden="true" /> Cari kode lain
        </Link>
        <p className="break-all text-xs text-bc-text-2">Kode: <code>{kode}</code></p>
      </footer>
    </>
  );
}
