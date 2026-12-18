/**
 * Latihan ulang unit yang sudah selesai.
 * Status selesai tetap, skor yang disimpan adalah yang terbaik, XP tidak diulang.
 */
export function skorSetelahUlang(skorTersimpan: number, skorLatihan: number, buktiSah: boolean) {
  const naik = buktiSah && skorLatihan > skorTersimpan
  const skorTerbaik = naik ? skorLatihan : skorTersimpan
  return {
    completed: true as const,
    score: skorTerbaik,
    earnedXp: 0,
    skorLatihan,
    skorTerbaik,
  }
}
