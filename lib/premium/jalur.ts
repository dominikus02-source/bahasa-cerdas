/**
 * Tujuan halaman Premium tiap peran (menu "Premium" dan pengarah /premium).
 * Hanya jalur; tidak menyentuh logika bayar atau auth.
 */
export const PREMIUM_PATH = {
  MURID: "/murid/premium",
  GURU: "/guru/berlangganan",
  UMUM: "/umum/premium",
} as const;

/** Peran lain (admin, founder) memakai halaman Guru, yang juga terbuka untuk founder. */
export function premiumPathForRole(role: string | null | undefined, isFounder = false): string {
  if (role === "MURID") return PREMIUM_PATH.MURID;
  if (role === "UMUM") return PREMIUM_PATH.UMUM;
  if (role === "GURU" || isFounder) return PREMIUM_PATH.GURU;
  return PREMIUM_PATH.GURU;
}
