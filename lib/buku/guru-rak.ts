import { identitasEdisiBuku } from "./book-editions";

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
