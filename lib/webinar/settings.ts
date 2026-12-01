export function parseEventLink(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw == null || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string" || raw.length > 500) return { ok: false, error: "Tautan tidak valid." };
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: "Tautan harus berupa URL https." };
  }
  if (url.protocol !== "https:") return { ok: false, error: "Tautan harus diawali https." };
  return { ok: true, value: url.toString() };
}

export function parseAttendanceCode(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw == null || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "Kode kehadiran tidak valid." };
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(code)) return { ok: false, error: "Kode 4–12 huruf atau angka." };
  return { ok: true, value: code };
}

export function parseCapacity(raw: unknown): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw == null || raw === "") return { ok: true, value: null };
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 100_000) return { ok: false, error: "Kuota harus bilangan 1–100000, atau kosong." };
  return { ok: true, value: n };
}

export function parseWindowPair(opensRaw: unknown, closesRaw: unknown): { ok: true; opens: Date; closes: Date } | { ok: false; error: string } {
  const opens = new Date(String(opensRaw ?? ""));
  const closes = new Date(String(closesRaw ?? ""));
  if (Number.isNaN(opens.getTime()) || Number.isNaN(closes.getTime())) {
    return { ok: false, error: "Waktu buka atau tutup tidak valid." };
  }
  if (closes.getTime() <= opens.getTime()) return { ok: false, error: "Waktu tutup harus setelah waktu buka." };
  return { ok: true, opens, closes };
}
