import Link from "next/link";
import { BookOpen, ScanLine, Search, Filter, ChevronRight, ArrowLeft, ArrowRight, CheckCircle2, Info, Layers3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { kontenBukuInteraktif, LABEL_STATUS_BUKU } from "@/lib/buku/status-sd";
import { redirect } from "next/navigation";
import { wajibAnggotaBuku } from "@/lib/buku/akses-server";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, cardClass } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { BukuIcon } from "./buku-ui";
import { normalisasiKodeBuku } from "@/lib/buku/audio";
import { daftarKodeBukuSD, KATEGORI_SD, labelBagian, labelEdisi } from "@/lib/buku/indeks-sd";

import { daftarKodeBukuMenengah, labelBagianMenengah } from "@/lib/buku/indeks-menengah";
import { kontenBukuMenengah } from "@/lib/buku/status-menengah";
import { cariVideoBuku } from "@/lib/buku/video-menengah";
import { cariNaskahBuku } from "@/lib/buku/audio-naskah";
import { punyaAktivitasMenengah, cariAktivitasSD, cariJudulCetakSD } from "@/lib/buku/aktivitas-menengah";

const PER_HALAMAN = 24;

export default async function CariAudio({ searchParams }: {
  searchParams: Promise<{ kode?: string | string[]; kelas?: string; kategori?: string; halaman?: string }>;
}) {
  const { kode: input, kelas, kategori, halaman } = await searchParams;
  const kode = normalisasiKodeBuku(input);
  await wajibAnggotaBuku(kode);
  if (kode) redirect(`/b/${kode}`);
  const kelasDipilih = typeof kelas === "string" && /^(?:[1-9]|1[0-2])$/.test(kelas) ? Number(kelas) : undefined;
  const kategoriDipilih = typeof kategori === "string" && Object.hasOwn(KATEGORI_SD, kategori) ? kategori : "";
  const hasil = [
    ...daftarKodeBukuSD(kelasDipilih, kategoriDipilih).map(e => {
      const konten = kontenBukuInteraktif(e);
      const tambahan = konten.status !== "siap" ? cariAktivitasSD(e.kode) : undefined;
      return { e, konten: {...konten, judul: konten.judul ?? cariJudulCetakSD(e.kode)}, tersedia: konten.status === "siap" || Boolean(tambahan && tambahan.jenis !== "panduan") || Boolean(cariVideoBuku(e.kode)) || Boolean(cariNaskahBuku(e.kode)), bagian: labelBagian(e.bagian), label: konten.contohFelix ? "Contoh teks tersedia" : cariVideoBuku(e.kode) ? "Video pendamping visual" : cariNaskahBuku(e.kode) ? "Simakan mandiri · rekaman menyusul" : tambahan && tambahan.jenis !== "panduan" ? "Latihan mandiri · fitur khusus menyusul" : LABEL_STATUS_BUKU[konten.status] };
    }),
    ...daftarKodeBukuMenengah(kelasDipilih, kategoriDipilih).map(e => {
      const konten = kontenBukuMenengah(e);
      const interaktif = punyaAktivitasMenengah(e);
      const label = cariVideoBuku(e.kode) ? "Video pendamping visual" : cariNaskahBuku(e.kode) ? "Simakan mandiri · rekaman menyusul" : interaktif ? (konten.status === "siap" ? "Latihan mandiri tersedia" : "Latihan mandiri · fitur khusus menyusul")
        : konten.status === "siap" ? "Panduan tersedia" : konten.materi ? "Panduan teks · fitur belum tersedia" : LABEL_STATUS_BUKU[konten.status];
      return { e, konten, tersedia: konten.status === "siap" || interaktif || Boolean(cariVideoBuku(e.kode)) || Boolean(cariNaskahBuku(e.kode)), bagian: e.kategori === "tka" ? "Pendamping TKA" : labelBagianMenengah(e.bagian), label };
    }),
  ];
  // Siap digunakan lebih dulu, tetapi kode yang belum terhubung tetap bisa dicari.
  const siap = hasil.filter(x => x.tersedia);
  const daftar = [...siap, ...hasil.filter(x => !x.tersedia)];
  const total = Math.max(1, Math.ceil(daftar.length / PER_HALAMAN));
  const halamanIni = Math.min(total, typeof halaman === "string" && /^\d{1,3}$/.test(halaman) ? Math.max(1, Number(halaman)) : 1);
  const mulai = (halamanIni - 1) * PER_HALAMAN;
  const hrefHalaman = (n: number) => {
    const q = new URLSearchParams({ halaman: String(n) });
    if (kelasDipilih) q.set("kelas", String(kelasDipilih));
    if (kategoriDipilih) q.set("kategori", kategoriDipilih);
    return `/b?${q}#indeks`;
  };
  return (
    <div className="bb-index">
      <section className="bb-hero" aria-labelledby="judul-buku">
        <div className="bb-hero-copy">
          <span className="bb-eyebrow"><ScanLine size={16} aria-hidden="true"/> Dari halaman ke pengalaman</span>
          <h1 id="judul-buku">Buku Interaktif <span>SD–SMA</span></h1>
          <p>Pindai QR atau ketik kode di dekat aktivitas pada buku Bahasa Cerdas Indonesia.</p>
          <form action="/b" method="get" className="bb-code-form">
            <label htmlFor="kode">Kode dari buku</label>
            <Input variant="bc" id="kode" name="kode" autoComplete="off" maxLength={48} required
              placeholder="BC-K4-B1-03" defaultValue={typeof input === "string" ? input : ""} aria-invalid={input !== undefined}
              aria-describedby={input === undefined ? "kode-hint" : "kode-error"} />
            <Button type="submit" variant="primary" size="lg"><Search size={17} aria-hidden="true"/> Cari kode</Button>
            {input !== undefined ? <p id="kode-error" role="alert" className="bb-error">Periksa penulisan kode di buku.</p>
              : <p id="kode-hint" className="bb-code-hint">Contoh: BC-K4-B1-03 · kode dicetak di dekat aktivitas.</p>}
          </form>
        </div>
        <div className="bb-hero-art" aria-hidden="true">
          <div className="bb-art-sheet bb-art-sheet--rear"><Layers3 size={28}/><i className="bb-art-sheet-line"/><i className="bb-art-sheet-line"/></div>
          <div className="bb-art-sheet bb-art-sheet--front"><span className="bb-art-icon"><BookOpen size={27}/></span><i className="bb-art-sheet-line"/><i className="bb-art-sheet-line"/></div>
          <span className="bb-art-stamp"><ScanLine size={30}/> QR buku</span>
          <span className="bb-art-series">SD · SMP · SMA</span>
        </div>
      </section>
      <div className="bb-note"><Info size={17} aria-hidden="true"/><p>Ini kegiatan pendamping buku. Hasil latihan atau gim di sini tidak otomatis menjadi nilai guru. Jika guru memberi tugas resmi, ikuti petunjuk pengumpulan kelas.</p></div>
      <section id="indeks" className="bb-results" aria-labelledby="judul-indeks">
        <div className="bb-section-head">
          <div className="space-y-1"><span className="bb-eyebrow">Jelajahi aktivitas</span><h2 id="judul-indeks">Indeks kelas I–XII</h2>
          <p>Materi siap pakai tampil lebih dulu. Panduan teks tidak menggantikan fitur khusus yang belum tersedia.</p></div>
        </div>
        <Card variant="surface" className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold"><Filter size={16} aria-hidden="true"/> Saring menurut kelas dan jenis</div>
          <form action="/b#indeks" method="get" className="bb-filter">
            <div className="bb-field">
              <label htmlFor="filter-kelas">Kelas</label>
              <Select id="filter-kelas" name="kelas" defaultValue={kelasDipilih ?? ""}>
                <option value="">Semua kelas</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => <option key={n} value={n}>Kelas {n}</option>)}
              </Select>
            </div>
            <div className="bb-field">
              <label htmlFor="filter-kategori">Jenis aktivitas</label>
              <Select id="filter-kategori" name="kategori" defaultValue={kategoriDipilih}>
                <option value="">Semua jenis</option>
                {Object.entries(KATEGORI_SD).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </Select>
            </div>
            <div className="bb-filter-actions">
              <Button type="submit" variant="secondary">Saring daftar</Button>
              {(kelasDipilih || kategoriDipilih) && <Link prefetch={false} href="/b#indeks" className={buttonClass({variant:"quiet"})}>Atur ulang</Link>}
            </div>
          </form>
        </Card>
        <div className="bb-stats">
          <div className="bb-stat"><strong>{daftar.length}</strong><span>Kode terdaftar</span></div>
          <div className="bb-stat bb-stat--ready"><strong>{siap.length}</strong><span>Memiliki aktivitas/media pendamping</span></div>
        </div>
        <div className="bb-results-summary"><span>Materi siap pakai didahulukan</span><strong>Halaman {halamanIni} dari {total}</strong></div>
        {daftar.length === 0 ? <Card variant="flat" className="bb-empty"><BukuIcon kategori="lainnya"/><h3 className="font-bold">Tidak ada kode untuk pilihan ini.</h3><p>Ubah kelas atau jenis aktivitas untuk mencoba lagi.</p><Link href="/b#indeks" className={buttonClass({variant:"secondary"})}>Lihat semua kode</Link></Card> : (
          <ul className="bb-grid" aria-label="Daftar kode buku">
            {daftar.slice(mulai, mulai + PER_HALAMAN).map(({ e, konten, bagian, label, tersedia }) => (
              <li key={e.kode}>
                <Link prefetch={false} href={`/b/${e.kode}`} className={cardClass({variant:"surface",interactive:true,className:"bb-code-card"})}>
                  <span className="bb-card-top"><BukuIcon kategori={e.kategori}/><span>Kelas {e.kelas} · {KATEGORI_SD[e.kategori]}</span><ChevronRight size={17} aria-hidden="true"/></span>
                  <span className="bb-card-body"><span className="bb-card-title">{konten.judul ?? KATEGORI_SD[e.kategori]}</span><small>{bagian} · {labelEdisi(e.edisi)}</small></span>
                  <span className="bb-card-foot"><code className="bb-code">{e.kode}</code><Badge tone={tersedia ? "success" : "neutral"} className="bb-badge-wrap" icon={tersedia ? <CheckCircle2 size={13} aria-hidden="true"/> : undefined}>{label}</Badge></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {total > 1 && <nav aria-label="Halaman indeks kegiatan" className="bb-pagination">
          {halamanIni > 1 && <Link prefetch={false} href={hrefHalaman(halamanIni - 1)} className={buttonClass({variant:"secondary"})}><ArrowLeft size={15} aria-hidden="true"/> Sebelumnya</Link>}
          <span>{halamanIni} / {total}</span>
          {halamanIni < total && <Link prefetch={false} href={hrefHalaman(halamanIni + 1)} className={buttonClass({variant:"secondary"})}>Berikutnya <ArrowRight size={15} aria-hidden="true"/></Link>}
        </nav>}
      </section>
    </div>
  );
}
