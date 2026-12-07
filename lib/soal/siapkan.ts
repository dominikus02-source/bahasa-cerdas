import { z } from "zod";
import { guardChoiceKey } from "@/lib/soal/answer-key";

export const drafSoalSchema = z.object({
  id: z.string().min(1).optional(),
  text: z.string().trim().min(1, "Isi pertanyaan.").max(4000),
  type: z.enum(["PILIHAN_GANDA", "BENAR_SALAH"]),
  options: z.array(z.string().max(2000)).min(2).max(5),
  correctAnswer: z.string().max(2000),
  explanation: z.string().max(4000).optional().default(""),
});

export type DrafTersimpan = z.infer<typeof drafSoalSchema>;

export const paketSchema = z.object({
  title: z.string().trim().min(1, "Isi judul.").max(120),
  kelas: z.string().trim().min(1, "Pilih kelas.").max(30),
  topik: z.string().trim().max(80).optional().default(""),
  asal: z.enum(["AI", "MANUAL"]).optional().default("MANUAL"),
  questions: z.array(drafSoalSchema).min(1, "Tambahkan minimal satu soal.").max(50),
});

export type SoalSiap = {
  text: string;
  type: "PILIHAN_GANDA" | "BENAR_SALAH";
  options: string[];
  correctAnswer: string;
  explanation: string | null;
  kelas: string;
  uploaderId: string;
  source: "AI" | "MANUAL";
  subject: string;
  difficulty: "MEDIUM";
};

export function siapkanSoal(
  input: DrafTersimpan,
  kelas: string,
  uploaderId: string,
  source: "AI" | "MANUAL",
): { ok: true; data: SoalSiap } | { ok: false; error: string } {
  const options = input.options.map((option) => option.trim());
  if (input.type === "BENAR_SALAH" && (options.length !== 2 || options[0] !== "Benar" || options[1] !== "Salah")) {
    return { ok: false, error: "Benar/salah memakai pilihan Benar dan Salah." };
  }
  if (options.some((option) => option.length === 0)) {
    return { ok: false, error: "Lengkapi pilihan jawaban." };
  }
  if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
    return { ok: false, error: "Pilihan jawaban tidak boleh sama." };
  }
  const kunci = guardChoiceKey(options, input.correctAnswer);
  if (!kunci.ok) return { ok: false, error: kunci.error };
  return {
    ok: true,
    data: {
      text: input.text.trim(),
      type: input.type,
      options,
      correctAnswer: kunci.canonical,
      explanation: input.explanation.trim() || null,
      kelas,
      uploaderId,
      source,
      subject: "Bahasa Indonesia",
      difficulty: "MEDIUM",
    },
  };
}

export function siapkanSemua(
  questions: DrafTersimpan[],
  kelas: string,
  uploaderId: string,
  source: "AI" | "MANUAL",
): { ok: true; data: SoalSiap[] } | { ok: false; error: string } {
  const data: SoalSiap[] = [];
  for (let i = 0; i < questions.length; i += 1) {
    const hasil = siapkanSoal(questions[i], kelas, uploaderId, source);
    if (!hasil.ok) return { ok: false, error: `Soal ${i + 1}: ${hasil.error}` };
    data.push(hasil.data);
  }
  return { ok: true, data };
}
