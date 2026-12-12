/**
 * Satu aturan untuk empat jenis soal di Buat Soal dan Kuis.
 *
 * PILIHAN_GANDA dan BENAR_SALAH menyimpan indeks opsi.
 * ISIAN_SINGKAT menyimpan jawaban yang diterima di correctAnswer (JSON),
 * options kosong supaya kunci tidak ikut ke murid.
 * MENJODOHKAN menyimpan kolom kiri di options dan kolom kanan,
 * urut berpasangan, di correctAnswer. Kuis memberi nilai utuh atau nol:
 * semua pasangan harus cocok. Tidak ada nilai per pasangan.
 */
import { answerKeyErrorMessage, answerMatchesKey, normalizeAnswerKey } from "@/lib/soal/answer-key";

export const JENIS_SOAL = ["PILIHAN_GANDA", "BENAR_SALAH", "MENJODOHKAN", "ISIAN_SINGKAT"] as const;
export type JenisSoal = (typeof JENIS_SOAL)[number];

export const LABEL_JENIS: Record<JenisSoal, string> = {
  PILIHAN_GANDA: "Pilihan ganda",
  BENAR_SALAH: "Benar-salah",
  MENJODOHKAN: "Menjodohkan",
  ISIAN_SINGKAT: "Isian singkat",
};

export type Pasangan = { kiri: string; kanan: string };

export function jenisSoal(nilai: unknown): JenisSoal {
  const teks = String(nilai ?? "").trim().toUpperCase().replace(/[\s/]+/g, "_");
  if (teks === "BENAR_SALAH" || teks === "BENAR-SALAH") return "BENAR_SALAH";
  if (teks === "MENJODOHKAN" || teks === "JODOH") return "MENJODOHKAN";
  if (teks === "ISIAN_SINGKAT" || teks === "ISIAN") return "ISIAN_SINGKAT";
  return "PILIHAN_GANDA";
}

export function rapikanTeks(nilai: string): string {
  return nilai.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
}

export function jawabanDiterima(correctAnswer: string): string[] {
  const mentah = correctAnswer.trim();
  if (!mentah) return [];
  if (mentah.startsWith("[")) {
    try {
      const daftar = JSON.parse(mentah) as unknown;
      if (Array.isArray(daftar)) {
        return daftar.map((item) => String(item ?? "").trim()).filter((item) => item.length > 0);
      }
    } catch {
      return [mentah];
    }
  }
  return [mentah];
}

export function simpanIsian(jawaban: readonly string[]): string {
  return JSON.stringify(jawaban.map((item) => item.trim()).filter((item) => item.length > 0));
}

/** Menyimpan urutan pasangan, termasuk sisi yang masih kosong. */
export function simpanDaftar(nilai: readonly string[]): string {
  return JSON.stringify(nilai.map((item) => item.trim()));
}

export function bacaDaftar(correctAnswer: string): string[] {
  const mentah = correctAnswer.trim();
  if (!mentah) return [];
  if (mentah.startsWith("[")) {
    try {
      const daftar = JSON.parse(mentah) as unknown;
      if (Array.isArray(daftar)) return daftar.map((item) => String(item ?? "").trim());
    } catch {
      return [mentah];
    }
  }
  return [mentah];
}

export function pasanganDari(options: readonly string[], correctAnswer: string): Pasangan[] | null {
  const kanan = jawabanDiterima(correctAnswer);
  if (options.length < 2 || kanan.length !== options.length) return null;
  if (options.some((item) => item.trim().length === 0) || kanan.some((item) => item.trim().length === 0)) return null;
  const kiriUnik = new Set(options.map((item) => rapikanTeks(item)));
  const kananUnik = new Set(kanan.map((item) => rapikanTeks(item)));
  if (kiriUnik.size !== options.length || kananUnik.size !== kanan.length) return null;
  return options.map((kiri, index) => ({ kiri: kiri.trim(), kanan: kanan[index] ?? "" }));
}

/** Urutan kanan untuk murid. Bukan urutan kunci. Stabil untuk id yang sama. */
export function acakKanan(kanan: readonly string[], benih: string): string[] {
  const daftar = [...kanan];
  let angka = 2166136261;
  const sumber = benih || "kelas";
  for (let i = 0; i < sumber.length; i += 1) angka = Math.imul(angka ^ sumber.charCodeAt(i), 16777619) >>> 0;
  for (let i = daftar.length - 1; i > 0; i -= 1) {
    angka = (Math.imul(angka, 1664525) + 1013904223) >>> 0;
    const j = angka % (i + 1);
    const sekarang = daftar[i];
    daftar[i] = daftar[j] ?? "";
    daftar[j] = sekarang ?? "";
  }
  if (daftar.length > 1 && daftar.every((item, index) => item === kanan[index])) {
    const awal = daftar.shift();
    if (awal !== undefined) daftar.push(awal);
  }
  return daftar;
}

export function periksaKunci(soal: {
  type: string;
  text: string;
  options: readonly string[];
  correctAnswer: string;
}): { ok: true } | { ok: false; alasan: string } {
  if (!soal.text.trim()) return { ok: false, alasan: "Isi pertanyaan." };
  const jenis = jenisSoal(soal.type);
  if (jenis === "ISIAN_SINGKAT") {
    const jawaban = jawabanDiterima(soal.correctAnswer);
    if (jawaban.length === 0) return { ok: false, alasan: "Isi jawaban yang diterima." };
    if (new Set(jawaban.map((item) => rapikanTeks(item))).size !== jawaban.length) {
      return { ok: false, alasan: "Jawaban yang diterima tidak boleh sama." };
    }
    return { ok: true };
  }
  if (jenis === "MENJODOHKAN") {
    const kiri = soal.options.map((item) => item.trim());
    const kanan = bacaDaftar(soal.correctAnswer);
    if (kiri.length < 2 || kanan.length < 2) return { ok: false, alasan: "Minimal dua pasangan." };
    if (kiri.length !== kanan.length || kiri.some((item) => item.length === 0) || kanan.some((item) => item.length === 0)) {
      return { ok: false, alasan: "Isi kedua sisi pasangan." };
    }
    if (new Set(kanan.map((item) => rapikanTeks(item))).size !== kanan.length) {
      return { ok: false, alasan: "Sisi kanan tidak boleh sama." };
    }
    if (new Set(kiri.map((item) => rapikanTeks(item))).size !== kiri.length) {
      return { ok: false, alasan: "Sisi kiri tidak boleh sama." };
    }
    return { ok: true };
  }
  if (jenis === "BENAR_SALAH") {
    const opsi = soal.options.map((item) => item.trim());
    if (opsi.length !== 2 || opsi[0] !== "Benar" || opsi[1] !== "Salah") {
      return { ok: false, alasan: "Benar-salah memakai pilihan Benar dan Salah." };
    }
  }
  if (jenis === "PILIHAN_GANDA" || jenis === "BENAR_SALAH") {
    // Persis setelah trim saja: soal ejaan sengaja memakai opsi yang hanya beda
    // huruf kapital, spasi, atau tanda hubung ("di rumah" vs "dirumah").
    const opsi = soal.options.map((item) => item.trim());
    if (new Set(opsi).size !== opsi.length) {
      return { ok: false, alasan: "Pilihan jawaban tidak boleh sama." };
    }
  }
  const resolved = normalizeAnswerKey(soal.options, soal.correctAnswer);
  if (!resolved.ok) return { ok: false, alasan: answerKeyErrorMessage(resolved.code) };
  return { ok: true };
}

/**
 * Nilai kuis: benar atau salah untuk seluruh soal.
 * Menjodohkan ikut aturan kuis yang sudah ada (satu nilai per soal),
 * bukan nilai per pasangan.
 */
export function nilaiJawaban(
  soal: { type: string; options: readonly string[]; correctAnswer: string },
  jawaban: { answerIndex?: number | null; answerText?: string | null },
): boolean {
  const jenis = jenisSoal(soal.type);
  if (jenis === "ISIAN_SINGKAT") {
    const teks = rapikanTeks(jawaban.answerText ?? "");
    if (!teks) return false;
    return jawabanDiterima(soal.correctAnswer).some((item) => rapikanTeks(item) === teks);
  }
  if (jenis === "MENJODOHKAN") {
    const pasangan = pasanganDari(soal.options, soal.correctAnswer);
    if (!pasangan) return false;
    let dipilih: unknown;
    try {
      dipilih = JSON.parse(jawaban.answerText ?? "");
    } catch {
      return false;
    }
    if (!Array.isArray(dipilih) || dipilih.length !== pasangan.length) return false;
    return pasangan.every((item, index) => rapikanTeks(String(dipilih[index] ?? "")) === rapikanTeks(item.kanan));
  }
  return answerMatchesKey(soal.options, soal.correctAnswer, jawaban.answerIndex);
}

export function tampilkanKunci(soal: { type: string; options: readonly string[]; correctAnswer: string }): string {
  const jenis = jenisSoal(soal.type);
  if (jenis === "ISIAN_SINGKAT") return jawabanDiterima(soal.correctAnswer).join(" atau ");
  if (jenis === "MENJODOHKAN") {
    const pasangan = pasanganDari(soal.options, soal.correctAnswer);
    return pasangan ? pasangan.map((item) => `${item.kiri} — ${item.kanan}`).join("\n") : "";
  }
  const resolved = normalizeAnswerKey(soal.options, soal.correctAnswer);
  if (!resolved.ok) return "";
  return soal.options[resolved.index]?.trim() ?? "";
}

export function sajianMurid(soal: {
  id?: string;
  type: string;
  text: string;
  options: readonly string[];
  correctAnswer: string;
}): { type: JenisSoal; text: string; options: string[]; kanan: string[] } {
  const jenis = jenisSoal(soal.type);
  if (jenis === "ISIAN_SINGKAT") {
    return { type: jenis, text: soal.text, options: [], kanan: [] };
  }
  if (jenis === "MENJODOHKAN") {
    const pasangan = pasanganDari(soal.options, soal.correctAnswer);
    const kiri = pasangan ? pasangan.map((item) => item.kiri) : [...soal.options];
    const kanan = pasangan ? acakKanan(pasangan.map((item) => item.kanan), soal.id ?? soal.text) : [];
    return { type: jenis, text: soal.text, options: kiri, kanan };
  }
  return { type: jenis, text: soal.text, options: [...soal.options], kanan: [] };
}

export function didukungMainBersama(type: string): boolean {
  const jenis = jenisSoal(type);
  return jenis === "PILIHAN_GANDA" || jenis === "BENAR_SALAH" || jenis === "ISIAN_SINGKAT";
}
