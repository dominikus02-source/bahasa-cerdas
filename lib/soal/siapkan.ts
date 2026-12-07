import { z } from "zod";
import { guardChoiceKey } from "@/lib/soal/answer-key";
import { jawabanDiterima, jenisSoal, pasanganDari, periksaKunci, simpanIsian, type JenisSoal } from "@/lib/soal/jenis";

export const drafSoalSchema = z.object({
  id: z.string().min(1).optional(),
  text: z.string().trim().min(1, "Isi pertanyaan.").max(4000),
  type: z.enum(["PILIHAN_GANDA", "BENAR_SALAH", "MENJODOHKAN", "ISIAN_SINGKAT"]),
  options: z.array(z.string().max(2000)).max(8),
  correctAnswer: z.string().max(4000),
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
  type: JenisSoal;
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
  const jenis = jenisSoal(input.type);
  const options = input.options.map((option) => option.trim());
  const hasil = periksaKunci({ type: jenis, text: input.text, options, correctAnswer: input.correctAnswer });
  if (!hasil.ok) return { ok: false, error: hasil.alasan };

  let tersimpanOptions = options;
  let tersimpanKunci = input.correctAnswer.trim();
  if (jenis === "ISIAN_SINGKAT") {
    tersimpanOptions = [];
    tersimpanKunci = simpanIsian(jawabanDiterima(input.correctAnswer));
  } else if (jenis === "MENJODOHKAN") {
    const pasangan = pasanganDari(options, input.correctAnswer);
    if (!pasangan) return { ok: false, error: "Pasangan kiri dan kanan harus sama banyak, terisi, dan tidak ganda." };
    tersimpanOptions = pasangan.map((item) => item.kiri);
    tersimpanKunci = simpanIsian(pasangan.map((item) => item.kanan));
  } else {
    if (options.some((option) => option.length === 0)) return { ok: false, error: "Lengkapi pilihan jawaban." };
    if (new Set(options.map((option) => option.toLocaleLowerCase("id-ID"))).size !== options.length) {
      return { ok: false, error: "Pilihan jawaban tidak boleh sama." };
    }
    const kunci = guardChoiceKey(options, input.correctAnswer);
    if (!kunci.ok) return { ok: false, error: kunci.error };
    tersimpanKunci = kunci.canonical;
  }

  return {
    ok: true,
    data: {
      text: input.text.trim(),
      type: jenis,
      options: tersimpanOptions,
      correctAnswer: tersimpanKunci,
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
