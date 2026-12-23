/** Tenggat mendatang terdekat, lalu yang baru lewat, lalu tugas tanpa tenggat. */
export function compareDashboardDeadlines(a: Date | null, b: Date | null, now: Date): number {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  const aPast = a < now;
  const bPast = b < now;
  if (aPast !== bPast) return aPast ? 1 : -1;
  return aPast ? b.getTime() - a.getTime() : a.getTime() - b.getTime();
}
