/**
 * Predikat UKBI mengikuti tabel yang dipublikasikan Badan Bahasa dan
 * ditegaskan siaran pers Kemendikdasmen 26 Maret 2025 (skala 251–800).
 * Lihat docs/riset-tka-ukbi.md. Jangan menggeser ambangnya.
 *
 * Skor di bawah 251 tidak dinamai di tabel resmi. Pemanggil tetap menerima
 * predikat terendah yang ada (Terbatas) plus belowPublishedScale, supaya
 * layar bisa jujur tanpa mengarang predikat kedelapan.
 */

export interface UkbiBand {
  predikat: string;
  predikatLama: string;
  min: number;
  max: number;
}

export const UKBI_BANDS: readonly UkbiBand[] = [
  { predikat: "Istimewa", predikatLama: "I", min: 725, max: 800 },
  { predikat: "Sangat Unggul", predikatLama: "II", min: 641, max: 724 },
  { predikat: "Unggul", predikatLama: "III", min: 578, max: 640 },
  { predikat: "Madya", predikatLama: "IV", min: 482, max: 577 },
  { predikat: "Semenjana", predikatLama: "V", min: 405, max: 481 },
  { predikat: "Marginal", predikatLama: "VI", min: 326, max: 404 },
  { predikat: "Terbatas", predikatLama: "VII", min: 251, max: 325 },
] as const;

export function getUKBIPredikat(score: number): {
  predikat: string;
  predikatLama: string;
  belowPublishedScale: boolean;
} {
  const s = Math.round(score);
  if (s > 800) {
    return { predikat: "Istimewa", predikatLama: "I", belowPublishedScale: false };
  }
  for (const band of UKBI_BANDS) {
    if (s >= band.min && s <= band.max) {
      return { predikat: band.predikat, predikatLama: band.predikatLama, belowPublishedScale: false };
    }
  }
  return { predikat: "Terbatas", predikatLama: "VII", belowPublishedScale: true };
}

/**
 * TKA resmi dilaporkan 0–100 dengan dua desimal (Kepmendikdasmen 95/M/2025).
 * Empat kategori (Istimewa, Baik, Memadai, Kurang) ada, tetapi ambang
 * angkanya tidak dipublikasikan. Fungsi ini hanya memformat skor.
 * Tidak mengembalikan huruf A–D dan tidak menebak kategori.
 */
export const TKA_CATEGORY_NAMES = ["Istimewa", "Baik", "Memadai", "Kurang"] as const;

export function formatTkaScore(percentage: number): number {
  if (!Number.isFinite(percentage)) return 0;
  const clamped = Math.min(100, Math.max(0, percentage));
  return Math.round(clamped * 100) / 100;
}
