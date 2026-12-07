/**
 * Kunci jawaban soal pilihan.
 *
 * Bentuk kanonik yang disimpan: indeks opsi sebagai string ("0", "1", …).
 * Penilaian murid membandingkan `answerIndex` dengan nilai ini.
 *
 * Data lama campur: sebagian baris menyimpan indeks, sebagian menyimpan
 * teks opsi (editor /guru/soal lama). Helper ini menerima keduanya, plus
 * huruf A–E, dan menolak kunci yang tidak menunjuk satu opsi secara pasti.
 */

export type AnswerKeyCode =
  | "MISSING"
  | "OUT_OF_RANGE"
  | "AMBIGUOUS"
  | "NOT_IN_OPTIONS"
  | "INCOMPLETE_OPTIONS";

export type AnswerKeyResult =
  | { ok: true; index: number; canonical: string }
  | { ok: false; code: AnswerKeyCode };

const INDEX_RE = /^(?:0|[1-9]\d?)$/;

function trimmedOptions(options: readonly string[]): string[] {
  return options.map((option) => (typeof option === "string" ? option.trim() : ""));
}

export function answerKeyErrorMessage(code: AnswerKeyCode): string {
  switch (code) {
    case "MISSING":
      return "Pilih kunci jawaban.";
    case "OUT_OF_RANGE":
    case "NOT_IN_OPTIONS":
      return "Kunci jawaban di luar pilihan.";
    case "AMBIGUOUS":
      return "Kunci jawaban ambigu. Pilih ulang.";
    case "INCOMPLETE_OPTIONS":
      return "Lengkapi pilihan jawaban.";
  }
}

/**
 * Menyatukan kunci mentah ke indeks opsi.
 * Indeks menang bila tidak bentrok dengan teks opsi yang lain.
 * Teks menang bila unik dan bukan indeks yang menunjuk opsi berbeda.
 */
export function normalizeAnswerKey(options: readonly string[], raw: unknown): AnswerKeyResult {
  const list = trimmedOptions(options);
  if (raw === null || raw === undefined) return { ok: false, code: "MISSING" };
  const key = String(raw).trim();
  if (!key) return { ok: false, code: "MISSING" };
  if (list.length < 2 || list.some((option) => option.length === 0)) {
    return { ok: false, code: "INCOMPLETE_OPTIONS" };
  }

  const textHits: number[] = [];
  list.forEach((option, index) => {
    if (option === key) textHits.push(index);
  });

  const indexHit = INDEX_RE.test(key) ? Number(key) : null;
  const indexValid = indexHit !== null && indexHit < list.length;
  const letter = /^[A-Ea-e]$/.test(key) ? key.toUpperCase().charCodeAt(0) - 65 : null;
  const letterValid = letter !== null && letter < list.length;

  if (textHits.length > 1) return { ok: false, code: "AMBIGUOUS" };

  if (textHits.length === 1) {
    const textIndex = textHits[0];
    if (indexValid && indexHit !== textIndex) return { ok: false, code: "AMBIGUOUS" };
    if (!indexValid && letterValid && letter !== textIndex) return { ok: false, code: "AMBIGUOUS" };
    return { ok: true, index: textIndex, canonical: String(textIndex) };
  }

  if (indexValid && letterValid && letter !== indexHit) return { ok: false, code: "AMBIGUOUS" };
  if (indexValid && indexHit !== null) return { ok: true, index: indexHit, canonical: String(indexHit) };
  if (letterValid && letter !== null) return { ok: true, index: letter, canonical: String(letter) };
  if (indexHit !== null) return { ok: false, code: "OUT_OF_RANGE" };
  return { ok: false, code: "NOT_IN_OPTIONS" };
}

/** Benar hanya bila indeks murid sama dengan kunci yang sudah dinormalisasi. */
export function answerMatchesKey(
  options: readonly string[],
  stored: unknown,
  answerIndex: number | null | undefined,
): boolean {
  if (answerIndex === null || answerIndex === undefined) return false;
  if (!Number.isInteger(answerIndex) || answerIndex < 0) return false;
  const resolved = normalizeAnswerKey(options, stored);
  return resolved.ok && resolved.index === answerIndex;
}

/** Indeks untuk ditampilkan setelah kirim. -1 bila kunci tidak sah. */
export function correctOptionIndex(options: readonly string[], stored: unknown): number {
  const resolved = normalizeAnswerKey(options, stored);
  return resolved.ok ? resolved.index : -1;
}

/**
 * Gerbang tulis API. Opsi kosong (bukan pilihan ganda) menyimpan teks apa adanya.
 * Begitu ada pilihan, kunci wajib menunjuk tepat satu opsi; hasilnya indeks kanonik.
 */
export function guardChoiceKey(
  options: readonly string[],
  raw: unknown,
): { ok: true; canonical: string; index: number } | { ok: false; status: 400; error: string } {
  const list = trimmedOptions(options);
  if (list.length === 0) {
    const text = raw === null || raw === undefined ? "" : String(raw).trim();
    return { ok: true, canonical: text, index: -1 };
  }
  const resolved = normalizeAnswerKey(list, raw);
  if (!resolved.ok) {
    return { ok: false, status: 400, error: answerKeyErrorMessage(resolved.code) };
  }
  return { ok: true, canonical: resolved.canonical, index: resolved.index };
}
