/**
 * Pelindung impor bank soal founder (GB2/GB3/GB4).
 *
 * Tujuan: baris yang sudah dirapikan di produksi (opsi bebas teks sampah, urutan Benar/Salah baku)
 * tidak bisa kembali rusak bila impor dijalankan ulang atau pada basis data baru.
 */

/** Judul bagian dokumen sumber: garis "---" atau judul markdown "### ...". Bukan bagian dari teks opsi. */
const BATAS_BAGIAN = /^\s*(-{3,}|#{1,6}\s)/;

const rapikanSpasi = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Teks satu opsi dari baris-baris sumber (baris pertama berawalan "A." / "B)" dst).
 * Pemotongan terjadi pada garis "---" atau judul markdown pertama setelah baris opsi,
 * sehingga judul bagian berikutnya tidak ikut menempel ke opsi terakhir sebuah bagian.
 */
export function ambilTeksOpsi(barisBlok: readonly string[], dari: number, sampai: number): string {
  const potongan: string[] = [];
  for (let i = dari; i < sampai; i += 1) {
    if (i > dari && BATAS_BAGIAN.test(barisBlok[i])) break;
    potongan.push(barisBlok[i]);
  }
  return rapikanSpasi(potongan.join(" ").replace(/^\s*[A-E][.)]\s*/, ""));
}

type BarisImpor = { kodeSoal: string; type: string; options: readonly string[]; correctAnswer: string };

/** Pemeriksaan wajib untuk setiap baris sebelum ditulis ke basis data. Kosong = aman. */
export function cekBarisImpor(row: BarisImpor): string[] {
  const masalah: string[] = [];
  const opsi = row.options.map((o) => o.trim());
  if (opsi.some((o) => o.length === 0)) masalah.push("OPSI_KOSONG");
  if (new Set(opsi).size !== opsi.length) masalah.push("OPSI_KEMBAR");
  if (opsi.some((o) => /(^|\s)(-{3,}|#{1,6}\s)/.test(o))) masalah.push("OPSI_BERISI_JUDUL_BAGIAN");
  if (row.type === "BENAR_SALAH" && (opsi.length !== 2 || opsi[0] !== "Benar" || opsi[1] !== "Salah")) {
    masalah.push("BENAR_SALAH_HARUS_BENAR_LALU_SALAH");
  }
  const kunci = Number(row.correctAnswer);
  if (!Number.isInteger(kunci) || kunci < 0 || kunci >= opsi.length) masalah.push("KUNCI_DI_LUAR_OPSI");
  return masalah;
}

/** Awalan kode soal founder. Impor GB2 yang mempensiunkan soal lama tidak boleh menyentuh ketiganya. */
export const AWALAN_KODE_FOUNDER = ["BC-GB2-", "BC-GB3-", "BC-GB4-"] as const;
