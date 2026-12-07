import { cariAudioBuku } from "./audio";
import { cariMateriSD } from "./materi-sd";
import { cariPanduanKaryaSD } from "./karya-sd";
import { cariLatihanTkaSD } from "./tka-sd";
import { cariGimBukuSD } from "./gim-sd";
import type { KodeBukuSD } from "./indeks-sd";

export function kontenBukuInteraktif(entry: KodeBukuSD) {
  const { kode, kategori, edisi } = entry;
  const contohFelix = kode === "BC-K4-B1-10" && kategori === "video" && edisi === "UK" && entry.kelas === 4 && entry.bagian === "B1";
  const kamusTumbuhBesar = kode === "BC-K4-B1-07" && kategori === "panduan" && edisi === "UK";
  const audio = kategori === "audio" && edisi === "UK" ? cariAudioBuku(kode) : null;
  const kandidat = cariMateriSD(kode);
  const materi = kandidat?.edisi === edisi && kandidat.jenis === kategori ? kandidat : undefined;
  const panduan = kategori === "karya" && edisi === "UK" ? cariPanduanKaryaSD(kode) : undefined;
  const latihanTka = kategori === "tka" && edisi === "UK" ? cariLatihanTkaSD(kode) : undefined;
  const gim = kategori === "gim" && edisi === "UK" ? cariGimBukuSD(kode) : undefined;
  const status = contohFelix || kamusTumbuhBesar || materi || panduan || latihanTka || gim ? "siap" : audio ? "rekaman" : "belum";
  const judul = contohFelix ? "Contoh presentasi Felix" : kamusTumbuhBesar ? "Kamus Tumbuh Besar" : materi?.judul ?? panduan?.judul ?? gim?.judul ?? audio?.judul;
  return { status, judul, contohFelix, kamusTumbuhBesar, audio, materi, panduan, latihanTka, gim } as const;
}

export const LABEL_STATUS_BUKU = {
  siap: "Bisa dibuka",
  rekaman: "Menunggu rekaman",
  belum: "Belum tersedia",
} as const;
