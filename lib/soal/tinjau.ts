import { answerKeyErrorMessage, normalizeAnswerKey } from "@/lib/soal/answer-key";

export type JenisSoal = "PILIHAN_GANDA" | "BENAR_SALAH";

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
  index: number | null;
  alasan: string | null;
};

export function tinjauSoal(soal: Pick<DrafSoal, "options" | "correctAnswer" | "text">): TinjauItem {
  if (!soal.text.trim()) {
    return { valid: false, index: null, alasan: "Isi pertanyaan." };
  }
  const resolved = normalizeAnswerKey(soal.options, soal.correctAnswer);
  if (!resolved.ok) {
    return { valid: false, index: null, alasan: answerKeyErrorMessage(resolved.code) };
  }
  return { valid: true, index: resolved.index, alasan: null };
}

export function tinjauSiap(soal: readonly DrafSoal[]): boolean {
  return soal.length > 0 && soal.every((item) => tinjauSoal(item).valid);
}

/** Contoh: "12 soal · 10 pilihan ganda, 2 benar/salah · 1 tanpa kunci" */
export function ringkasSoal(soal: readonly DrafSoal[]): string {
  if (soal.length === 0) return "Belum ada soal";
  const pilihan = soal.filter((item) => item.type === "PILIHAN_GANDA").length;
  const benarSalah = soal.filter((item) => item.type === "BENAR_SALAH").length;
  const tanpaKunci = soal.filter((item) => !tinjauSoal(item).valid).length;
  const jenis: string[] = [];
  if (pilihan > 0) jenis.push(`${pilihan} pilihan ganda`);
  if (benarSalah > 0) jenis.push(`${benarSalah} benar/salah`);
  const bagian = [`${soal.length} soal`];
  if (jenis.length > 0) bagian.push(jenis.join(", "));
  if (tanpaKunci > 0) bagian.push(`${tanpaKunci} tanpa kunci`);
  return bagian.join(" · ");
}

/** Pratinjau murid: tanpa kunci dan tanpa pembahasan. */
export function tampilanMurid(soal: DrafSoal): { text: string; type: JenisSoal; options: string[] } {
  return { text: soal.text, type: soal.type, options: [...soal.options] };
}
