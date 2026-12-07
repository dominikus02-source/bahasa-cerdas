/**
 * Satu bentuk kelas untuk UI: angka Arab 1–12, label "Kelas N".
 * Data lama boleh menyimpan Romawi (VII) atau angka ("7"). Keduanya
 * dianggap kelas yang sama, tanpa mengubah baris yang sudah tersimpan.
 */

const ROMAN_KE_ANGKA: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
};

const ANGKA_KE_ROMAN = Object.fromEntries(
  Object.entries(ROMAN_KE_ANGKA).map(([roman, angka]) => [angka, roman]),
) as Record<number, string>;

export const KODE_KELAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

function inti(nilai: string | null | undefined): string {
  return (nilai ?? "")
    .trim()
    .replace(/^kelas\s+/i, "")
    .trim();
}

/** Nomor 1–12, atau null bila bukan kelas sekolah yang dikenal. */
export function nomorKelas(nilai: string | null | undefined): number | null {
  const teks = inti(nilai);
  if (!teks) return null;
  if (/^(?:[1-9]|1[0-2])$/.test(teks)) return Number(teks);
  const roman = ROMAN_KE_ANGKA[teks.toUpperCase()];
  return roman ?? null;
}

/** Kode yang disimpan untuk data baru: "7", bukan "VII". Nilai lain dibiarkan. */
export function kelasTersimpan(nilai: string | null | undefined): string {
  const nomor = nomorKelas(nilai);
  if (nomor !== null) return String(nomor);
  return inti(nilai);
}

/** Label UI: "Kelas 7". Nilai yang tidak dikenal dikembalikan apa adanya. */
export function labelKelas(nilai: string | null | undefined): string {
  const nomor = nomorKelas(nilai);
  if (nomor !== null) return `Kelas ${nomor}`;
  const teks = (nilai ?? "").trim();
  return teks || "Pilih kelas";
}

/**
 * Semua ejaan yang boleh ada di basis data untuk satu kelas,
 * supaya saringan "7" tetap menemukan baris "VII".
 */
export function bentukKelas(nilai: string | null | undefined): string[] {
  const nomor = nomorKelas(nilai);
  const asli = (nilai ?? "").trim();
  if (nomor === null) return asli ? [asli] : [];
  const roman = ANGKA_KE_ROMAN[nomor];
  const unik = new Set<string>([
    String(nomor),
    roman,
    roman.toLowerCase(),
    `Kelas ${nomor}`,
    `kelas ${nomor}`,
  ]);
  if (asli) unik.add(asli);
  return [...unik];
}

/** Daftar pilihan tetap, urut, tanpa ganda, meski masukan campur Romawi dan angka. */
export function pilihanKelas(masukan: readonly (string | null | undefined)[] = []): string[] {
  const ada = new Set<number>();
  for (const item of masukan) {
    const nomor = nomorKelas(item);
    if (nomor !== null) ada.add(nomor);
  }
  const dasar = ada.size > 0 ? [...ada].sort((a, b) => a - b) : KODE_KELAS.map(Number);
  return dasar.map(String);
}
