import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { kontenBukuInteraktif, LABEL_STATUS_BUKU } from "@/lib/buku/status-sd";
import { redirect } from "next/navigation";
import { wajibAnggotaBuku } from "@/lib/buku/akses-server";
import { Button } from "@/components/ui/button";
import { normalisasiKodeBuku } from "@/lib/buku/audio";
import { daftarKodeBukuSD, KATEGORI_SD, labelBagian, labelEdisi } from "@/lib/buku/indeks-sd";

import { daftarKodeBukuMenengah, labelBagianMenengah } from "@/lib/buku/indeks-menengah";
import { kontenBukuMenengah } from "@/lib/buku/status-menengah";
import { cariVideoBuku } from "@/lib/buku/video-menengah";
import { cariNaskahBuku } from "@/lib/buku/audio-naskah";
import { punyaAktivitasMenengah, cariAktivitasSD, cariJudulCetakSD } from "@/lib/buku/aktivitas-menengah";

const FIELD = "min-h-12 w-full rounded-lg border border-bc-line bg-bc-field px-3 text-base focus-visible:ring-2 focus-visible:ring-bc-accent";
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
    <>
      <h1 className="text-bc-h1 font-semibold">Buku Interaktif SD–SMA</h1>
      <p className="text-bc-text-2">Pindai QR atau ketik kode di dekat aktivitas pada buku Bahasa Cerdas Indonesia.</p>
      <p className="rounded-lg bg-bc-surface-2 p-3 text-sm">Ini kegiatan pendamping buku. Hasil latihan atau gim di sini tidak otomatis menjadi nilai guru. Jika guru memberi tugas resmi, ikuti petunjuk pengumpulan kelas.</p>
      <form action="/b" method="get" className="grid gap-3">
        <label htmlFor="kode" className="font-semibold">Kode dari buku</label>
        <input id="kode" name="kode" autoComplete="off" maxLength={48} required
          className={FIELD} placeholder="BC-K4-B1-03" defaultValue={typeof input === "string" ? input : ""} aria-invalid={input !== undefined}
          aria-describedby={input === undefined ? undefined : "kode-error"} />
        {input !== undefined && <p id="kode-error" role="alert">Periksa penulisan kode di buku.</p>}
        <Button type="submit" variant="primary" size="lg">Cari kode</Button>
      </form>
      <section id="indeks" className="space-y-3 border-t border-bc-line pt-5" aria-labelledby="judul-indeks">
        <h2 id="judul-indeks" className="text-bc-h2 font-semibold">Indeks kelas I–XII</h2>
        <p className="text-sm text-bc-text-2">Materi siap pakai tampil lebih dulu. Panduan teks membantu belajar, tetapi tidak menggantikan video, gim, atau latihan khusus yang belum tersedia.</p>
        <details open={Boolean(kelasDipilih || kategoriDipilih)} className="rounded-lg border border-bc-line px-3">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2">Saring menurut kelas dan jenis</summary>
          <form action="/b#indeks" method="get" className="grid gap-3 pb-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <label htmlFor="filter-kelas">Kelas</label>
              <select id="filter-kelas" className={FIELD} name="kelas" defaultValue={kelasDipilih ?? ""}>
                <option value="">Semua kelas</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => <option key={n} value={n}>Kelas {n}</option>)}
              </select>
            </div>
            <div className="grid gap-1">
              <label htmlFor="filter-kategori">Jenis aktivitas</label>
              <select id="filter-kategori" className={FIELD} name="kategori" defaultValue={kategoriDipilih}>
                <option value="">Semua jenis</option>
                {Object.entries(KATEGORI_SD).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </select>
            </div>
            <Button type="submit" variant="secondary">Saring daftar</Button>
          </form>
        </details>
        <p className="text-sm text-bc-text-2">{daftar.length} kode · {siap.length} memiliki aktivitas/media pendamping · Halaman {halamanIni} dari {total}</p>
        {daftar.length === 0 ? <p>Tidak ada kode untuk pilihan ini.</p> : (
          <ul className="divide-y divide-bc-line">
            {daftar.slice(mulai, mulai + PER_HALAMAN).map(({ e, konten, bagian, label, tersedia }) => (
              <li key={e.kode}>
                <Link prefetch={false} href={`/b/${e.kode}`} className="flex items-center gap-2 rounded-lg py-3 focus-visible:outline-2">
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block break-words font-semibold">{konten.judul ?? KATEGORI_SD[e.kategori]}</span>
                    <span className="block text-sm text-bc-text-2">Kelas {e.kelas} · {bagian} · {labelEdisi(e.edisi)}</span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-bc-text-2">
                      <code>{e.kode}</code>
                      <Badge tone={tersedia ? "success" : "neutral"}>{label}</Badge>
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-bc-text-2" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {total > 1 && <nav aria-label="Halaman indeks kegiatan" className="flex gap-4">
          {halamanIni > 1 && <Link prefetch={false} href={hrefHalaman(halamanIni - 1)} className="rounded-md px-2 py-1 font-semibold text-bc-accent-strong hover:bg-bc-surface-2 focus-visible:outline-2">Sebelumnya</Link>}
          {halamanIni < total && <Link prefetch={false} href={hrefHalaman(halamanIni + 1)} className="rounded-md px-2 py-1 font-semibold text-bc-accent-strong hover:bg-bc-surface-2 focus-visible:outline-2">Berikutnya</Link>}
        </nav>}
      </section>
    </>
  );
}
