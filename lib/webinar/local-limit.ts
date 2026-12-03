const buckets = new Map<string, number[]>();

/** true = masih boleh. Batas proses ini, pelengkap Redis. */
export function allowLocal(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const prev = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (prev.length >= max) {
    buckets.set(key, prev);
    return false;
  }
  prev.push(now);
  buckets.set(key, prev);
  if (buckets.size > 5000) buckets.clear();
  return true;
}
