import { DAFTAR_EDISI_BUKU, identitasEdisiBuku } from "./book-editions";

export function bukuGuruAktif(role: string, aktif: readonly string[], kode: unknown) {
  const buku = identitasEdisiBuku(kode);
  return role === "GURU" && buku && aktif.includes(buku.kodeBuku) ? buku : null;
}

export function kelompokRakGuru(role: string, aktif: readonly string[]) {
  const buku = [...new Set(aktif)].flatMap(kode => {
    const edisi = bukuGuruAktif(role, aktif, kode);
    return edisi ? [edisi] : [];
  }).sort((a, b) => a.kelas - b.kelas || Number(a.edisi !== "Umum") - Number(b.edisi !== "Umum"));
  return [
    { jenjang: "SD", buku: buku.filter(b => b.kelas <= 6) },
    { jenjang: "SMP", buku: buku.filter(b => b.kelas >= 7 && b.kelas <= 9) },
    { jenjang: "SMA", buku: buku.filter(b => b.kelas >= 10) },
  ].filter(rak => rak.buku.length > 0);
}

export const rakGuruHref = "/guru/materi-ajar#rak-buku-guru";
export const bukuGuruHref = (kode: string) => `/guru/materi-ajar/buku/${encodeURIComponent(kode)}`;
export const halamanBukuGuruSrc = (kode: string, halaman: number) => `/api/guru/buku-hibrida/${encodeURIComponent(kode)}/${halaman}`;
export const MAKS_HALAMAN = 600;

export function nomorHalamanBuku(raw: unknown) {
  if (typeof raw !== "string" || !/^[1-9]\d{0,2}$/.test(raw)) return null;
  const nomor = Number(raw);
  return nomor <= MAKS_HALAMAN ? nomor : null;
}

/** Actor only from the server's verified session within the isolated pilot. */
export type PembacaBukuPilot = { role: string; isFounder: true; edisiTerbit?: readonly string[] } | { role: "GURU"; isFounder: false };

export function peranBacaPilot(session: { role: string; isFounder?: boolean | null } | null): PembacaBukuPilot | null {
  if (session?.isFounder === true) return { role: session.role, isFounder: true };
  if (session?.role === "GURU") return { role: "GURU", isFounder: false };
  return null;
}

export function bukuBisaDibacaPilot(aktor: PembacaBukuPilot | null, aktif: readonly string[], kode: unknown) {
  if (!aktor) return null;
  if (aktor.isFounder) {
    const buku = identitasEdisiBuku(kode);
    return buku && (aktor.edisiTerbit === undefined || aktor.edisiTerbit.includes(buku.kodeBuku)) ? buku : null;
  }
  return bukuGuruAktif(aktor.role, aktif, kode);
}

export function rakBisaDibacaPilot(aktor: PembacaBukuPilot, aktif: readonly string[]) {
  const edisi = aktor.isFounder ? (aktor.edisiTerbit ?? DAFTAR_EDISI_BUKU.map(b => b.kodeBuku)) : aktif;
  // "GURU" here is the existing sorting helper, not a role assignment.
  return kelompokRakGuru("GURU", edisi);
}

/** Strict release list: an invalid or empty SKU disables the entire rollout. */
export function daftarRilisFounder(flag: unknown, daftar: unknown): string[] {
  if (flag !== "1" || typeof daftar !== "string") return [];
  const items = daftar.split(",").map(s => s.trim());
  if (items.some(s => identitasEdisiBuku(s)?.kodeBuku !== s)) return [];
  return [...new Set(items)];
}

export function peranBacaFounderRilis(session: { role: string; isFounder?: boolean | null } | null, edisiTerbit: readonly string[]): PembacaBukuPilot | null {
  if (session?.isFounder !== true || !edisiTerbit.length) return null;
  return { role: session.role, isFounder: true, edisiTerbit };
}
