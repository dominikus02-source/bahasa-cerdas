/** Kursi terpakai = lunas + pembayaran yang masih terbuka, kecuali milik pendaftar ini. */
export function seatsTaken(paid: number, recentPending: number, selfIsPending: boolean): number {
  const pendingOthers = selfIsPending ? Math.max(0, recentPending - 1) : recentPending;
  return paid + pendingOthers;
}

export function isFull(capacity: number | null, taken: number): boolean {
  if (capacity == null) return false;
  return taken >= capacity;
}

export function resolveCapacity(eventCapacity: number | null, envValue: string | undefined): number | null {
  if (envValue == null || envValue.trim() === "") return eventCapacity;
  const n = Number(envValue);
  if (!Number.isInteger(n) || n < 1 || n > 100_000) return eventCapacity;
  return n;
}

/** Pembayaran yang belum selesai menahan kursi selama 2 jam. */
export const PENDING_HOLD_MS = 2 * 60 * 60 * 1000;
