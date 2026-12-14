export function bolehBacaRakFounder(user: { isFounder?: boolean } | null, flag?: string): boolean {
  return flag === "1" && user?.isFounder === true;
}

export function nomorHalamanFounder(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,2}$/.test(value)) return null;
  const n = Number(value);
  return n <= 600 ? n : null;
}

export function parseDaftarPptFounder(value: unknown): { nomor: string; judul: string }[] {
  if (!Array.isArray(value) || value.length > 80) return [];
  const daftar = [];
  const seen = new Set<string>();
  for (const x of value as unknown[]) {
    if (!x || typeof x !== "object") return [];
    const { nomor, judul } = x as { nomor?: unknown; judul?: unknown };
    if (typeof nomor !== "string" || !/^(?:0[1-9]|[1-9][0-9]|[A-Z][A-Z0-9-]{1,19})$/.test(nomor) ||
        seen.has(nomor) || typeof judul !== "string" || !judul.trim() || judul.length > 200) return [];
    seen.add(nomor);
    daftar.push({ nomor, judul: judul.trim() });
  }
  return daftar.sort((a,b)=>Number(!/^\d/.test(a.nomor))-Number(!/^\d/.test(b.nomor)) || a.nomor.localeCompare(b.nomor,"id"));
}
