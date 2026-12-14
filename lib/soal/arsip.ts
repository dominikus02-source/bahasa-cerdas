/**
 * Soal yang diarsipkan: disembunyikan dari bank soal guru, paket, dan pool murid.
 * Baris tidak dihapus, jadi riwayat jawaban tetap utuh.
 * Kolom `source` dipakai sebagai penanda (sama seperti MASTER_BANK_RETIRED),
 * jadi tidak butuh migrasi.
 */
export const SUMBER_ARSIP = "ARSIP";

export function soalDiarsipkan(soal: { source?: string | null }): boolean {
  return soal.source === SUMBER_ARSIP;
}
