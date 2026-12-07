import { jawabanDiterima, pasanganDari, simpanIsian } from "@/lib/soal/jenis";
import type { DrafSoal, JenisSoal } from "@/lib/soal/tinjau";
import { normalizeAnswerKey } from "@/lib/soal/answer-key";

/**
 * Adaptor tipis ke pembuat soal yang sudah ada (POST /api/ai/soal).
 * NARA milik tim lain: jangan ubah prompt atau penyimpanan di dalam route itu.
 * `saveToDb: false` supaya draf ditinjau dulu, bukan langsung masuk bank.
 */
export type PermintaanNara = {
  materi: string;
  kelas: string;
  jenis: JenisSoal;
  jumlah: number;
};

export function keBadanAiSoal(input: PermintaanNara) {
  const jumlah = Math.min(30, Math.max(1, Math.round(input.jumlah) || 5));
  if (input.jenis === "ISIAN_SINGKAT") {
    return {
      topic: `${input.materi}. Jawaban singkat, satu sampai tiga kata.`,
      count: jumlah,
      type: "ISIAN" as const,
      difficulty: "MEDIUM",
      kelas: input.kelas,
      saveToDb: false,
    };
  }
  if (input.jenis === "MENJODOHKAN") {
    return {
      topic: `${input.materi}. Buat soal menjodohkan. Setiap opsi persis "kiri | kanan", minimal empat pasangan. correctAnswer "0".`,
      count: jumlah,
      type: "PILIHAN_GANDA" as const,
      difficulty: "MEDIUM",
      kelas: input.kelas,
      saveToDb: false,
    };
  }
  const topik =
    input.jenis === "BENAR_SALAH"
      ? `${input.materi}. Setiap soal benar atau salah. Opsi wajib persis Benar dan Salah, dua saja.`
      : input.materi;
  return {
    topic: topik,
    count: jumlah,
    type: "PILIHAN_GANDA" as const,
    difficulty: "MEDIUM",
    kelas: input.kelas,
    saveToDb: false,
  };
}

function idBaru(): string {
  return globalThis.crypto.randomUUID();
}

function paksaBenarSalah(
  options: string[],
  raw: unknown,
): { options: ["Benar", "Salah"]; correctAnswer: string } | null {
  if (options.length !== 2) return null;
  const benar = options.findIndex((option) => option.toLowerCase() === "benar");
  const salah = options.findIndex((option) => option.toLowerCase() === "salah");
  if (benar < 0 || salah < 0) return null;
  const resolved = normalizeAnswerKey(options, raw);
  if (!resolved.ok) return { options: ["Benar", "Salah"], correctAnswer: "" };
  if (resolved.index === benar) return { options: ["Benar", "Salah"], correctAnswer: "0" };
  if (resolved.index === salah) return { options: ["Benar", "Salah"], correctAnswer: "1" };
  return { options: ["Benar", "Salah"], correctAnswer: "" };
}

export function dariJawabanAiSoal(
  payload: unknown,
  jenis: JenisSoal,
): { soal: DrafSoal[]; peringatan: string | null } {
  const mentah =
    payload && typeof payload === "object" && "soal" in payload
      ? (payload as { soal: unknown }).soal
      : null;
  const daftar = Array.isArray(mentah) ? mentah : [];
  const soal: DrafSoal[] = [];
  for (const item of daftar) {
    if (!item || typeof item !== "object") continue;
    const row = item as { text?: unknown; options?: unknown; correctAnswer?: unknown; explanation?: unknown };
    const text = String(row.text ?? "").trim();
    if (!text) continue;
    const options = Array.isArray(row.options)
      ? row.options.map((option) => String(option ?? "").trim()).filter((option) => option.length > 0)
      : [];
    const penjelasan = String(row.explanation ?? "").trim();
    if (jenis === "ISIAN_SINGKAT") {
      const jawaban = jawabanDiterima(String(row.correctAnswer ?? ""));
      soal.push({
        clientId: idBaru(),
        text,
        type: "ISIAN_SINGKAT",
        options: [],
        correctAnswer: jawaban.length > 0 ? simpanIsian(jawaban) : "",
        explanation: penjelasan,
      });
      continue;
    }
    if (jenis === "MENJODOHKAN") {
      const dariPipa = options
        .map((option) => option.split("|").map((bagian) => bagian.trim()))
        .filter((bagian) => bagian.length === 2 && bagian[0] && bagian[1])
        .map(([kiri, kanan]) => ({ kiri: kiri ?? "", kanan: kanan ?? "" }));
      const kiri = dariPipa.map((item) => item.kiri);
      const kunci = dariPipa.length >= 2 ? simpanIsian(dariPipa.map((item) => item.kanan)) : "";
      soal.push({
        clientId: idBaru(),
        text,
        type: "MENJODOHKAN",
        options: kiri,
        correctAnswer: pasanganDari(kiri, kunci) ? kunci : "",
        explanation: penjelasan,
      });
      continue;
    }
    const dipaksa = jenis === "BENAR_SALAH" ? paksaBenarSalah(options, row.correctAnswer) : null;
    soal.push({
      clientId: idBaru(),
      text,
      type: dipaksa ? "BENAR_SALAH" : "PILIHAN_GANDA",
      options: dipaksa ? dipaksa.options : options.slice(0, 5),
      correctAnswer: dipaksa ? dipaksa.correctAnswer : String(row.correctAnswer ?? ""),
      explanation: penjelasan,
    });
  }
  if (soal.length === 0) return { soal: [], peringatan: "NARA belum menghasilkan soal. Coba lagi." };
  return { soal, peringatan: null };
}

export function pesanGagalNara(status: number, payload: unknown): string {
  const error =
    payload && typeof payload === "object" && "error" in payload
      ? String((payload as { error: unknown }).error)
      : "";
  if (status === 429 || error === "QUOTA_EXCEEDED") return "Jatah NARA hari ini habis.";
  if (status === 401) return "Masuk dulu untuk membuat soal.";
  return "NARA belum bisa membuat soal. Coba lagi.";
}
