import smp from "./materi-smp.json";
import sma from "./materi-sma.json";
import type { KodeBukuMenengah, EdisiMenengah } from "./indeks-menengah";

export interface MateriBukuMenengah {
  judul?: string;
  status?: "panduan" | "menunggu-media" | "menunggu-fitur";
  pengantar?: string;
  langkah?: readonly string[];
  soal?: readonly { tanya: string; pilihan: readonly string[]; benar: number; alasan: string }[];
  catatan?: string;
  varian?: Partial<Record<EdisiMenengah, { pengantar?: string; langkah?: readonly string[] }>>;
}
const materi = { ...smp, ...sma } as unknown as Readonly<Record<string, MateriBukuMenengah>>;

/** An index entry is not evidence of a playable recording or assessment. */
export function kontenBukuMenengah(entry: KodeBukuMenengah) {
  const kandidat = Object.hasOwn(materi, entry.kode) ? materi[entry.kode] : undefined;
  // Never imply audio/video is playable from a text-only guide.
  const media = entry.kategori === "audio" || entry.kategori === "video";
  const siap = !media && kandidat?.status !== "menunggu-media" && kandidat?.status !== "menunggu-fitur" && Boolean(
    kandidat?.langkah?.length || kandidat?.soal?.length ||
    kandidat?.varian?.U?.langkah?.length || kandidat?.varian?.K?.langkah?.length
  );
  return {
    status: siap ? "siap" : entry.kategori === "audio" ? "rekaman" : "belum",
    judul: entry.judul,
    materi: kandidat,
    contohFelix: false,
  } as const;
}
