import { LABEL_JENIS, periksaKunci, sajianMurid, type JenisSoal } from "@/lib/soal/jenis";

export type { JenisSoal };

export type DrafSoal = {
  clientId: string;
  id?: string;
  text: string;
  type: JenisSoal;
  options: string[];
  correctAnswer: string;
  explanation: string;
};

export type TinjauItem = {
  valid: boolean;
  alasan: string | null;
};

export function tinjauSoal(soal: Pick<DrafSoal, "options" | "correctAnswer" | "text" | "type">): TinjauItem {
  const hasil = periksaKunci(soal);
  if (!hasil.ok) return { valid: false, alasan: hasil.alasan };
  return { valid: true, alasan: null };
}

export function tinjauSiap(soal: readonly DrafSoal[]): boolean {
  return soal.length > 0 && soal.every((item) => tinjauSoal(item).valid);
}

const RINGKAS: Record<JenisSoal, string> = {
  PILIHAN_GANDA: "pilihan ganda",
  BENAR_SALAH: "benar-salah",
  MENJODOHKAN: "menjodohkan",
  ISIAN_SINGKAT: "isian singkat",
};

/** Contoh: "12 soal · 10 pilihan ganda, 2 benar-salah · 1 tanpa kunci" */
export function ringkasSoal(soal: readonly DrafSoal[]): string {
  if (soal.length === 0) return "Belum ada soal";
  const jenis = (Object.keys(RINGKAS) as JenisSoal[])
    .map((type) => {
      const jumlah = soal.filter((item) => item.type === type).length;
      return jumlah > 0 ? `${jumlah} ${RINGKAS[type]}` : "";
    })
    .filter((baris) => baris.length > 0);
  const tanpaKunci = soal.filter((item) => !tinjauSoal(item).valid).length;
  const bagian = [`${soal.length} soal`];
  if (jenis.length > 0) bagian.push(jenis.join(", "));
  if (tanpaKunci > 0) bagian.push(`${tanpaKunci} tanpa kunci`);
  return bagian.join(" · ");
}

/** Pratinjau murid: tanpa kunci dan tanpa pembahasan. Kanan menjodohkan diacak. */
export function tampilanMurid(soal: DrafSoal): { text: string; type: JenisSoal; options: string[]; kanan: string[] } {
  return sajianMurid({ id: soal.clientId, ...soal });
}

export { LABEL_JENIS };
