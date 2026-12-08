import { buatIdentitasEdisi } from "./book-editions";

const umum4 = buatIdentitasEdisi(4, "UMUM");
const kk4 = buatIdentitasEdisi(4, "KK");
export const PPT_BUKU_PILOT = {
  "kelas-4-umum-bab-01": { kodeBuku: umum4.kodeBuku, edisi: umum4.edisi, judulBuku: umum4.judul, nomor: "01", judul: "Tumbuh Besar" },
  "kelas-4-kk-bab-01": { kodeBuku: kk4.kodeBuku, edisi: kk4.edisi, judulBuku: kk4.judul, nomor: "01", judul: "Tumbuh Besar" },
} as const;

export type PptPilotId = keyof typeof PPT_BUKU_PILOT;

export function cariPptPilot(id: string) {
  return Object.prototype.hasOwnProperty.call(PPT_BUKU_PILOT, id) ? PPT_BUKU_PILOT[id as PptPilotId] : null;
}

export function statusPptPilot(role: string, kodeBukuAktif: readonly string[], kodeBuku: string) {
  if (role !== "GURU") return "khusus-guru";
  return kodeBukuAktif.includes(kodeBuku) ? "aktif" : "butuh-kode";
}

/** Satu kartu per edisi, bukan per label atau rombongan belajar. */
export function kelompokBukuAktif<B extends { kodeBuku: string; judul: string; edisi: string }>(items: readonly B[]) {
  const rak = new Map<string, { buku: B; aktivasi: B[] }>();
  for (const buku of items) {
    const group = rak.get(buku.kodeBuku);
    if (group) group.aktivasi.push(buku);
    else rak.set(buku.kodeBuku, { buku, aktivasi: [buku] });
  }
  const urutan = new Intl.Collator("id", { numeric: true });
  const kelas = (kode: string) => Number(kode.match(/-(\d+)-(?:UMUM|KK)$/)?.[1] ?? 99);
  return [...rak.values()].sort((a, b) =>
    kelas(a.buku.kodeBuku) - kelas(b.buku.kodeBuku) ||
    urutan.compare(a.buku.judul, b.buku.judul) ||
    urutan.compare(a.buku.edisi, b.buku.edisi) ||
    urutan.compare(a.buku.kodeBuku, b.buku.kodeBuku));
}
