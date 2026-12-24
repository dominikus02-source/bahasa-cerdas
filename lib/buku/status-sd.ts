import { cariAudioBuku } from "./audio";
import { cariMateriSD } from "./materi-sd";
import { cariPanduanKaryaSD } from "./karya-sd";
import { cariGimBukuSD } from "./gim-sd";
import type { KodeBukuSD } from "./indeks-sd";

// Only the grade-IV membership pilot is enabled; all other printed codes remain discoverable.
export function kontenBukuInteraktif(entry: KodeBukuSD) {
  const { kode, kategori, edisi } = entry;
  const pilot = entry.kelas === 4 && edisi === "UK";
  const contohFelix = pilot && kode === "BC-K4-B1-10" && kategori === "video" && entry.bagian === "B1";
  const kamusTumbuhBesar = pilot && kode === "BC-K4-B1-07" && kategori === "panduan";
  const audio = pilot && kategori === "audio" ? cariAudioBuku(kode) : null;
  const kandidat = pilot ? cariMateriSD(kode) : undefined;
  const materi = kandidat?.edisi === edisi && kandidat.jenis === kategori ? kandidat : undefined;
  const panduan = pilot && kategori === "karya" ? cariPanduanKaryaSD(kode) : undefined;
  const gim = pilot && kategori === "gim" ? cariGimBukuSD(kode) : undefined;
  const status = contohFelix || kamusTumbuhBesar || materi || panduan || gim ? "siap" : audio ? "rekaman" : "belum";
  const judul = contohFelix ? "Contoh presentasi Felix (teks)" : kamusTumbuhBesar ? "Kamus Tumbuh Besar" : materi?.judul ?? panduan?.judul ?? gim?.judul ?? audio?.judul;
  return { status, judul, contohFelix, kamusTumbuhBesar, audio, materi, panduan, gim } as const;
}

export const LABEL_STATUS_BUKU = { siap: "Bisa dibuka", rekaman: "Menunggu rekaman", belum: "Belum tersedia" } as const;
