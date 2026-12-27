import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Info, Clock3 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { BukuIcon } from "../buku-ui";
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
import { cariPaketTkaSD } from "@/lib/buku/tka-sd";
import { PilihanTkaSD } from "../tka-sd-pilihan";
import { TkaExitBoundary,TkaIndexLink } from "../tka-exit";
import { TugasBuku } from "../tugas-buku";
import { publishedOriginalMedia } from "@/lib/buku/original-media-catalog";
import { MediaAsliBuku } from "../media-asli";

export default async function HalamanAudio({ params }: { params: Promise<{ kode: string }> }) {
  const kode = normalisasiKodeBuku((await params).kode);
  const user = await wajibAnggotaBuku(kode);
  const original = await publishedOriginalMedia(kode);
  const originalTersedia = original.length > 0;
  const menengah = cariKodeBukuMenengah(kode);
  if (menengah) {
    const konten = kontenBukuMenengah(menengah);
    const aktivitas = cariAktivitasMenengah(menengah.kode);
    const handoff = handoffBuku(menengah,user);
    const video = cariVideoBuku(menengah.kode);
    const naskah = cariNaskahBuku(menengah.kode);
    const tka = cariTkaDummy(menengah.kode);
    const pendampingTersedia = Boolean(video || naskah || tka || (aktivitas && aktivitas.jenis !== "panduan"));
    const IndexLink=tka?TkaIndexLink:Link;
    const detail=(
      <article className="bb-detail">
        <IndexLink href={`/b?kelas=${menengah.kelas}#indeks`} prefetch={false} className="bb-return"><ArrowLeft size={16} aria-hidden="true"/> Kembali ke indeks</IndexLink>
        <header className="bb-detail-head">
          <div className="bb-detail-meta">
            <BukuIcon kategori={menengah.kategori}/><span>{seriBukuMenengah(menengah.kelas)} · Kelas {menengah.kelas}</span>
            <Badge tone="info" className="bb-badge-wrap">{KATEGORI_SD[menengah.kategori]}</Badge>
          </div>
          <h1>{menengah.judul}</h1>
          {originalTersedia && <Badge tone="success" className="bb-badge-wrap" icon={<CheckCircle2 size={13} aria-hidden="true"/>}>Media asli tersedia</Badge>}
          {pendampingTersedia || konten.status === "siap" ? <Badge tone="success" className="bb-badge-wrap" icon={<CheckCircle2 size={13} aria-hidden="true"/>}>Pendamping tersedia</Badge> : !originalTersedia && <Badge tone="neutral" className="bb-badge-wrap">Kode terdaftar</Badge>}
          <p className="text-sm text-bc-text-2">{menengah.kategori === "tka" ? "Pendamping TKA" : labelBagianMenengah(menengah.bagian)} · {labelEdisi(menengah.edisi)}</p>
          <div className="bb-detail-locations">{(["U", "K"] as const).filter(edisi => menengah.edisi === "UK" || menengah.edisi === edisi).map(edisi => {
            const lokasi = halamanBukuMenengah(menengah, edisi);
            return lokasi ? <p key={edisi} className="bb-location"><BookOpen size={15} aria-hidden="true"/> Buku {labelEdisi(edisi)} · hlm. {lokasi}</p> : null;
          })}</div>
          {(["U", "K"] as const).map(edisi => {
            const v = menengah.varian?.[edisi];
            return v?.judul && v.judul !== menengah.judul ? <p key={edisi} className="text-sm text-bc-text-2">{labelEdisi(edisi)}: {v.judul}</p> : null;
          })}
        </header>
        <div className="bb-note"><Info size={17} aria-hidden="true"/><p>Hasil latihan mandiri tidak otomatis menjadi nilai guru. Untuk tugas resmi, ikuti petunjuk guru.</p></div>
        {originalTersedia && <MediaAsliBuku media={original} />}
        {video && <VideoPendamping video={video} />}
        {naskah && <AudioPerangkat key={menengah.kode} naskah={naskah} />}
        {konten.status !== "siap" && <div role="status" className={`bb-status${pendampingTersedia || originalTersedia ? "" : " bb-status--pending"}`}>
          {pendampingTersedia || originalTersedia ? <Info size={18} aria-hidden="true"/> : <Clock3 size={18} aria-hidden="true"/>}
          <div className="min-w-0 space-y-1">
            {pendampingTersedia && <p className="font-bold">Bisa dicoba sekarang: latihan pendamping.</p>}
            <p>{originalTersedia ? "Media asli tersedia untuk edisi yang tercantum pada pemutar di atas." : menengah.kategori === "audio" ? "Rekaman belum tersedia." : menengah.kategori === "video" ? (video ? "Video asli yang disebut pada buku belum terverifikasi; video pendamping tersedia di atas." : "Video belum tersedia.") : tka ? "Simulasi pendamping baru tersedia; paket CBT yang persis tercetak belum terhubung." : pendampingTersedia ? "Fitur khusus yang disebut di buku masih menyusul." : "Fitur interaktif sesuai aktivitas buku belum tersedia."} {!pendampingTersedia && !originalTersedia && "Kode buku ini sudah dikenali. Ikuti petunjuk pendamping di bawah (jika tersedia) atau aktivitas di buku."}</p>
          </div>
        </div>}
        {tka ? <TkaDummy key={menengah.kode} paket={tka} /> : aktivitas && aktivitas.jenis !== "panduan" ? <AktivitasBukuMenengah key={menengah.kode} aktivitas={aktivitas} /> : null}
        {konten.materi && <MateriMenengah materi={konten.materi} />}
        <TugasBuku kode={menengah.kode} actor={user} />
        {handoff && !["EVALUASI","UJI","SUMATIF"].includes(menengah.aksi ?? "") && <Card as="section" variant="surface" className="bb-panel">
          <div className="bb-panel-head"><BukuIcon kategori="lainnya"/><div><h2>Lanjutkan di BahasaCerdas</h2><p>{handoff.note}</p></div></div>
          <Link href={handoff.href} prefetch={false} className={buttonClass({variant:"secondary",className:"w-fit max-w-full"})}>{handoff.label} <ArrowRight size={16} aria-hidden="true"/></Link>
        </Card>}
        <footer className="bb-detail-footer">
          <IndexLink href={`/b?kelas=${menengah.kelas}#indeks`} prefetch={false} className="bb-return">
            <ArrowLeft size={16} aria-hidden="true" /> Cari kode kelas {menengah.kelas}
          </IndexLink>
          <p className="text-xs text-bc-text-2">Kode: <code className="bb-code">{kode}</code></p>
        </footer>
      </article>
    );
    return tka?<TkaExitBoundary>{detail}</TkaExitBoundary>:detail;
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
  const tkaSD = cariPaketTkaSD(indeks.kode);
  const pendampingSD = Boolean(tkaSD.length || videoSD || naskahSD || (tambahanSD && tambahanSD.jenis !== "panduan"));
  const tersediaSD = status === "siap" || pendampingSD;
  const IndexLink=tkaSD.length?TkaIndexLink:Link;
  const detail=(
    <article className="bb-detail">
      <IndexLink href="/b" prefetch={false} className="bb-return"><ArrowLeft size={16} aria-hidden="true"/> Kembali ke indeks</IndexLink>
      <header className="bb-detail-head">
        <div className="bb-detail-meta">
          <BukuIcon kategori={indeks.kategori}/><span>Terang Kata · Kelas {kelas}</span>
          {heading !== kategori && <Badge tone="info" className="bb-badge-wrap">{kategori}</Badge>}
        </div>
        <h1>{heading}</h1>
        {originalTersedia && <Badge tone="success" className="bb-badge-wrap" icon={<CheckCircle2 size={13} aria-hidden="true"/>}>Media asli tersedia</Badge>}
        {tersediaSD ? <Badge tone="success" className="bb-badge-wrap" icon={<CheckCircle2 size={13} aria-hidden="true"/>}>Pendamping tersedia</Badge> : !originalTersedia && <Badge tone="neutral" className="bb-badge-wrap">Kode terdaftar</Badge>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-bc-text-2">
          <span>{contohFelix ? "Bab 1 · Aktivitas 1.11 · Buku hlm. 35" : kamusTumbuhBesar ? "Bab 1 · Berburu kata di kamus · Buku hlm. 28–29"
            : item ? `Bab ${item.bab} · Aktivitas ${item.aktivitas}` : labelBagian(indeks.bagian)}</span>
          <span aria-hidden="true">·</span>
          <span>{edisi}</span>
        </div>
      {item && (
        <p className="bb-location"><BookOpen size={15} aria-hidden="true"/>
          {item.halaman.umum === item.halaman.kk
            ? `Buku hlm. ${item.halaman.umum} (kedua edisi)`
            : `Buku Umum hlm. ${item.halaman.umum} · Buku Khusus (KK) hlm. ${item.halaman.kk}`}
        </p>
      )}
      </header>
      {(tersediaSD || originalTersedia) && (
        <div className="bb-note"><Info size={17} aria-hidden="true"/><p>Hasil latihan mandiri tidak otomatis menjadi nilai guru. Untuk tugas resmi, ikuti petunjuk guru.</p></div>
      )}
      {originalTersedia && <MediaAsliBuku media={original} />}
      {videoSD && <VideoPendamping video={videoSD} />}
      {naskahSD && <AudioPerangkat key={indeks.kode} naskah={naskahSD} />}
      {tkaSD.length > 0 && <PilihanTkaSD key={indeks.kode} paket={tkaSD} />}
      {tambahanSD && tambahanSD.jenis !== "panduan" && <AktivitasBukuMenengah key={indeks.kode} aktivitas={tambahanSD} />}
      {contohFelix || kamusTumbuhBesar || materi || panduan || gim ? <Card as="section" variant="surface" className="bb-panel">
        {contohFelix ? <ContohPresentasiFelix /> : kamusTumbuhBesar ? <KamusTumbuhBesar /> : materi ? <MateriBukuSD materi={materi} /> : panduan ? <PanduanKaryaBukuSD panduan={panduan} /> : gim ? <RondeGimBukuSD key={kode} gim={gim} /> : null}
      </Card> : (
        <div role="status" className={`bb-status${pendampingSD || originalTersedia ? "" : " bb-status--pending"}`}>
          {pendampingSD || originalTersedia ? <Info size={18} aria-hidden="true"/> : <Clock3 size={18} aria-hidden="true"/>}
          <div className="min-w-0 space-y-1">
            {pendampingSD && <p className="font-bold">Bisa dicoba sekarang: latihan pendamping.</p>}
            <p>{originalTersedia ? "Media asli tersedia untuk edisi yang tercantum pada pemutar di atas." : item ? "Rekaman belum tersedia. Kembali ke halaman buku di atas untuk melihat petunjuk kegiatan."
              : tkaSD.length ? "Latihan TKA pendamping tersedia; paket soal yang persis tercetak belum terhubung." : tambahanSD && tambahanSD.jenis !== "panduan" ? "Pendamping mandiri tersedia di atas. Fitur digital khusus pada buku masih menyusul." : pendampingSD ? "Pendamping mandiri tersedia di atas. Materi asli khusus kode ini belum terverifikasi." : "Kode ini tercatat. Materi digitalnya belum tersedia. Ikuti aktivitas yang tercetak di buku terlebih dahulu."}</p>
          </div>
        </div>
      )}
      <TugasBuku kode={indeks.kode} actor={user} />
      <footer className="bb-detail-footer">
        <IndexLink href="/b" prefetch={false} className="bb-return">
          <ArrowLeft size={16} aria-hidden="true" /> Cari kode lain
        </IndexLink>
        <p className="text-xs text-bc-text-2">Kode: <code className="bb-code">{kode}</code></p>
      </footer>
    </article>
  );
  return tkaSD.length?<TkaExitBoundary>{detail}</TkaExitBoundary>:detail;
}
