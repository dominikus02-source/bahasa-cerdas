/** Identitas edisi buat aktivasi, bukan ISBN, QR halaman, atau judul katalog lengkap. */
const UMUM = "Umum";
const KK = "Khusus (KK)";
export type VarianBuku = "UMUM" | "KK";

export function buatIdentitasEdisi(kelas: number, varian: VarianBuku) {
  const seri = kelas <= 6 ? "Terang Kata" : kelas <= 9 ? "Jelajah Kata" : "Cakrawala Kata";
  return {
    kelas,
    kodeBuku: `${seri.toUpperCase().replaceAll(" ", "-")}-${kelas}-${varian}`,
    judul: `${seri} Kelas ${kelas}`,
    edisi: varian === "UMUM" ? UMUM : KK,
  };
}

export const DAFTAR_EDISI_BUKU = Array.from({ length: 12 }, (_, i) => [
  buatIdentitasEdisi(i + 1, "UMUM"), buatIdentitasEdisi(i + 1, "KK"),
]).flat();

export function identitasEdisiBuku(kode: unknown) {
  if (typeof kode !== "string") return null;
  const key = kode.trim().toUpperCase();
  return DAFTAR_EDISI_BUKU.find(buku => buku.kodeBuku === key) ?? null;
}
