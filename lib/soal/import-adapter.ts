import type { DrafSoal, JenisSoal } from "@/lib/soal/tinjau";

/**
 * Memetakan hasil parser Main Bersama (Word/PDF) ke draf Buat Soal.
 * Parser tidak diubah. Isian singkat di luar cakupan MVP.
 */
type BarisImpor = {
  type?: string;
  prompt?: string;
  options?: string[];
  correctIndex?: number | null;
  explanation?: string;
};

function idBaru(): string {
  return globalThis.crypto.randomUUID();
}

export function dariImporBerkas(payload: unknown): { soal: DrafSoal[]; peringatan: string[] } {
  if (!payload || typeof payload !== "object") {
    return { soal: [], peringatan: ["Berkas belum terbaca."] };
  }
  const badan = payload as { questions?: unknown; warnings?: unknown };
  const questions = Array.isArray(badan.questions) ? badan.questions : null;
  const peringatan = Array.isArray(badan.warnings) ? badan.warnings.map((item) => String(item)) : [];
  if (!questions) return { soal: [], peringatan: peringatan.length ? peringatan : ["Berkas belum terbaca."] };

  const soal: DrafSoal[] = [];
  let dilewati = 0;
  for (const item of questions) {
    if (!item || typeof item !== "object") continue;
    const row = item as BarisImpor;
    if (row.type === "ISIAN_SINGKAT") {
      dilewati += 1;
      continue;
    }
    const type: JenisSoal = row.type === "BENAR_SALAH" ? "BENAR_SALAH" : "PILIHAN_GANDA";
    const text = String(row.prompt ?? "").trim();
    if (!text) continue;
    const options =
      type === "BENAR_SALAH" ? ["Benar", "Salah"] : (row.options ?? []).map((option) => String(option ?? ""));
    soal.push({
      clientId: idBaru(),
      text,
      type,
      options,
      correctAnswer: row.correctIndex === null || row.correctIndex === undefined ? "" : String(row.correctIndex),
      explanation: String(row.explanation ?? "").trim(),
    });
  }
  if (dilewati > 0) {
    peringatan.push(`${dilewati} isian singkat dilewati. Saat ini hanya pilihan ganda dan benar/salah.`);
  }
  if (soal.length === 0 && peringatan.length === 0) {
    peringatan.push("Tidak ada soal pilihan yang terbaca.");
  }
  return { soal, peringatan };
}
