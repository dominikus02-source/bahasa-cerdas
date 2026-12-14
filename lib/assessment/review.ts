/**
 * Tinjauan setelah ujian selesai. Dipakai hanya untuk pemilik percobaan
 * yang sudah COMPLETED. Tidak dipanggil dari GET soal yang sedang berjalan.
 */

export interface ReviewOption {
  id: string;
  text: string;
}

export interface ReviewQuestion {
  id: string;
  text?: string;
  type?: string;
  options?: ReviewOption[] | unknown;
  correctAnswer?: string;
  section?: string;
  seksi?: string;
  kompetensi?: string;
}

export interface ReviewRecord {
  questionId: string;
  selectedOptionId?: string;
  selectedAnswer?: string;
  isCorrect?: boolean | null;
  section?: string;
  kompetensi?: string;
}

export interface ReviewItem {
  questionId: string;
  section: string;
  prompt: string;
  options: ReviewOption[];
  selected: string;
  correct: string;
  isCorrect: boolean | null;
  explanation: string | null;
  constructed: boolean;
}

function optionList(raw: unknown): ReviewOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") return { id: item, text: item };
      if (!item || typeof item !== "object") return null;
      const row = item as { id?: unknown; text?: unknown };
      const id = typeof row.id === "string" ? row.id : "";
      const text = typeof row.text === "string" ? row.text : id;
      if (!id && !text) return null;
      return { id: id || text, text: text || id };
    })
    .filter((item): item is ReviewOption => item !== null);
}

export function buildAnswerReview(
  questions: ReviewQuestion[],
  records: ReviewRecord[],
  explanations: Record<string, string | null | undefined>,
): ReviewItem[] {
  const byId = new Map(records.map((record) => [record.questionId, record]));
  return questions.map((question) => {
    const record = byId.get(question.id);
    const section = question.seksi || question.kompetensi || question.section || record?.section || record?.kompetensi || "Umum";
    const constructed =
      String(question.type || "").toUpperCase() === "CONSTRUCTED" ||
      ["MENULIS", "BERBICARA"].includes(String(section).toUpperCase());
    const selected = record?.selectedOptionId || record?.selectedAnswer || "";
    const explanation = explanations[question.id];
    return {
      questionId: question.id,
      section: String(section),
      prompt: question.text || "",
      options: optionList(question.options),
      selected,
      correct: constructed ? "" : question.correctAnswer || "",
      isCorrect: constructed ? null : record?.isCorrect ?? null,
      explanation: typeof explanation === "string" && explanation.trim() ? explanation.trim() : null,
      constructed,
    };
  });
}
