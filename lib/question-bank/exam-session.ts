/**
 * Kontrak sesi ujian UKBI/TKA yang bisa diuji tanpa server:
 * gabungan jawaban tersimpan + klien, sisa waktu, dan badan simpan otomatis.
 */

export function mergeSavedAnswers(
  server: unknown,
  client: unknown,
): Record<string, string> {
  const out: Record<string, string> = {};
  const take = (src: unknown, overwriteEmpty: boolean) => {
    if (!src || typeof src !== "object" || Array.isArray(src)) return;
    for (const [key, value] of Object.entries(src as Record<string, unknown>)) {
      if (typeof value !== "string") continue;
      if (!overwriteEmpty && value.length === 0) continue;
      if (value.length === 0 && out[key]) continue;
      out[key] = value;
    }
  };
  take(server, true);
  take(client, false);
  return out;
}

export function remainingSeconds(expiresAt: Date | string | number | null | undefined, now = Date.now()): number {
  if (expiresAt == null) return 0;
  const t = new Date(expiresAt).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((t - now) / 1000));
}

export function isAttemptExpired(expiresAt: Date | string | number | null | undefined, now = Date.now()): boolean {
  if (expiresAt == null) return false;
  const t = new Date(expiresAt).getTime();
  return !Number.isNaN(t) && t <= now;
}

export function buildAutosaveBody(input: {
  answers: Record<string, string>;
  flagged: number[];
  currentSection: number;
  currentQuestion: number;
}) {
  return {
    answers: input.answers,
    flagged: input.flagged.filter((n) => Number.isInteger(n) && n >= 0),
    currentSection: Math.max(0, Math.floor(input.currentSection)),
    currentQuestion: Math.max(0, Math.floor(input.currentQuestion)),
  };
}

/** Samakan kumpulan id "B,A" dan "A,B" untuk MCMA / kategori. */
export function sameAnswerSet(stored: string, given: string): boolean {
  const norm = (s: string) =>
    s
      .split(/[,|]/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .sort()
      .join(",");
  return norm(stored) === norm(given);
}
