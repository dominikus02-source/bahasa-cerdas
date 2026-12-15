/**
 * NARA — BC KNOWLEDGE (pure, no server dependencies).
 *
 * Blok pengetahuan resmi untuk prompt NARA (dipasang oleh
 * app/api/ai/bc/chat/route.ts lewat buildPersonaPrompt):
 * - K1 Identitas, tim, legalitas, kontak — REUSE SSOT
 *   (lib/ai/knowledge/bahasa-cerdas-identity.ts, dipakai juga oleh
 *   prompt-builder agent & legacy /api/ai/chat — TIDAK diduplikasi).
 * - K2 Produk & layanan (buku, JUMPA, harga, fitur, webinar) — SSOT
 *   (lib/ai/knowledge/bahasa-cerdas-products.ts).
 * - Peta fitur per peran — murid boleh MENGETAHUI segalanya tentang platform;
 *   kapabilitas guru tidak ditawarkan ke murid (guard di personas.ts).
 *
 * Tidak ada mock data: hanya fakta dari registry resmi + peta produk statis.
 * Blok tidak boleh terpotong: test:nara-knowledge menjaga batas panjang.
 */

import { buildBahasaCerdasIdentityInstruction } from "@/lib/ai/knowledge/bahasa-cerdas-identity";
import { buildBahasaCerdasProductInstruction } from "@/lib/ai/knowledge/bahasa-cerdas-products";
import type { BcPersonaKey } from "./personas";

/** Batas aman panjang blok (karakter). Naik dari 3.400 yang memotong isi. */
export const BC_KNOWLEDGE_MAX_CHARS = 12000;

const PLATFORM_MAP: Record<BcPersonaKey, string[]> = {
  student: [
    "Untuk murid: belajar materi, latihan soal, karya (puisi, cerpen, artikel, pantun), obrolan, Arena, dan Jalur Cerdas.",
    "Simulasi: UKBI dan TKA untuk mengukur kemampuan berbahasa.",
    "Gamifikasi: XP, level, peringkat, lencana, koin, dan misi harian — dikumpulkan lewat aktivitas belajar.",
    "Jika murid bertanya istilah dunia guru (misalnya dokumen rencana pembelajaran), jelaskan artinya sebagai pengetahuan saja — jangan menawarkan bantuan menyusun dokumen guru.",
  ],
  teacher: [
    "Untuk guru: Kelasku (kelas, murid, pengumuman, penugasan, buku nilai, data siswa), Bank Soal dan Buat Soal, Panggung Literasi (karya murid, umpan balik AI), Alat NARA (RPP, soal, EYD, koreksi, penilaian), Simulasi UKBI/TKA + evaluasi hasil, Main Bersama, JUMPA, Toko Karya, dan Komunitas.",
    "Gamifikasi guru terpisah dari murid: XP guru, lencana guru, dan peringkat guru (Teacher XP Engine).",
  ],
  founder: [
    "Fitur platform: Arena, Kelasku, Panggung Literasi, Alat NARA, Simulasi UKBI/TKA, BIGT, Toko Karya, Komunitas, dan gamifikasi.",
    "Sebagai staf platform, bantu tim dengan fakta resmi saja (lihat identitas dan produk di atas); jangan menebak angka, pendanaan, atau mitra.",
  ],
  admin: [
    "Fitur platform: Arena, Kelasku, Panggung Literasi, Alat NARA, Simulasi UKBI/TKA, BIGT, Toko Karya, Komunitas, dan gamifikasi.",
    "Sebagai staf platform, bantu operasional dengan fakta resmi saja (lihat identitas dan produk di atas).",
  ],
  neutral: [
    "Fitur platform: belajar, latihan, karya, komunitas, simulasi UKBI/TKA, dan alat AI.",
    "Jawab pertanyaan Bahasa Indonesia secara netral, tanpa asumsi peran pengguna.",
  ],
};

/**
 * Bangun blok pengetahuan untuk peran tertentu.
 * Urutan: identitas resmi (SSOT) → produk & layanan (SSOT) → peta fitur peran.
 */
export function buildBcKnowledgeBlock(role: BcPersonaKey, now: Date = new Date()): string {
  const parts = [
    buildBahasaCerdasIdentityInstruction(),
    "",
    buildBahasaCerdasProductInstruction({ teacherDetail: role === "teacher", now }),
    "",
    "### Peta Fitur per Peran (jawab pertanyaan platform dengan fakta ini)",
    ...(PLATFORM_MAP[role] ?? []),
  ];
  const text = parts.join("\n");
  if (text.length > BC_KNOWLEDGE_MAX_CHARS) {
    // Jaring pengaman. Potong di batas baris agar tidak memotong kalimat; test mencegah kasus ini.
    const cut = text.slice(0, BC_KNOWLEDGE_MAX_CHARS - 1);
    return `${cut.slice(0, Math.max(cut.lastIndexOf("\n"), 0))}\n…`;
  }
  return text;
}
