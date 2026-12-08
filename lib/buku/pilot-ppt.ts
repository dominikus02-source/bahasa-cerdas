export const PPT_BUKU_PILOT = {
  "kelas-4-umum-bab-01": { kodeBuku: "TERANG-KATA-4-UMUM", edisi: "Umum", nomor: "01", judul: "Tumbuh Besar" },
  "kelas-4-kk-bab-01": { kodeBuku: "TERANG-KATA-4-KK", edisi: "Khusus (KK)", nomor: "01", judul: "Tumbuh Besar" },
} as const;

export type PptPilotId = keyof typeof PPT_BUKU_PILOT;

export function cariPptPilot(id: string) {
  return Object.prototype.hasOwnProperty.call(PPT_BUKU_PILOT, id) ? PPT_BUKU_PILOT[id as PptPilotId] : null;
}

export function statusPptPilot(role: string, kodeBukuAktif: readonly string[], kodeBuku: string) {
  if (role !== "GURU") return "khusus-guru";
  return kodeBukuAktif.includes(kodeBuku) ? "aktif" : "butuh-kode";
}
