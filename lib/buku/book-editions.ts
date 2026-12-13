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

/** Tolak label yang tidak cocok jika klien lama mengirim metadata bersama kode. */
export function canonBatchBuku(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const data = raw as Record<string, unknown>;
  const buku = identitasEdisiBuku(data.kodeBuku);
  if (!buku || (data.judul !== undefined && data.judul !== buku.judul) ||
      (data.edisi !== undefined && data.edisi !== buku.edisi)) return null;
  return { kodeBuku: buku.kodeBuku, judul: buku.judul, edisi: buku.edisi,
    jumlah: data.jumlah, manfaat: data.manfaat, requestId: data.requestId };
}
