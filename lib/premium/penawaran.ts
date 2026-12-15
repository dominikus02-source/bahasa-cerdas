/**
 * Penawaran halaman publik /premium — SATU sumber teks paket per audiens.
 *
 * Semua angka dibaca dari sumber kebenaran, bukan ditulis ulang:
 *   - harga: lib/billing/plans.ts
 *   - JUMPA: lib/jumpa/tiers.ts (Gratis 30·45, Premium 50·240, kamera 720p)
 *   - simulasi & batas Murid: lib/premium-economy/matrix.ts (produksi: tabel
 *     Entitlement hanya berisi FREE/PRO/FOUNDER, nilainya sama dengan matriks;
 *     MURID_PREMIUM memakai matriks cadangan ini).
 * Fitur yang belum jalan (jual karya akun Umum) ditandai "segera", tidak dijual.
 * Tidak ada diskon, hitung mundur, atau testimoni di sini.
 */
import { getPlan, type PlanId } from "@/lib/billing/plans";
import { JUMPA_FREE_LIMITS, JUMPA_TIERS, JUMPA_MURID_MAX_CAMERA_HEIGHT } from "@/lib/jumpa/tiers";
import { DEFAULT_ENTITLEMENT_MATRIX } from "@/lib/premium-economy/matrix";

export type Audiens = "murid" | "guru" | "umum";
export const AUDIENS: readonly Audiens[] = ["murid", "guru", "umum"] as const;
export const AUDIENS_LABEL: Record<Audiens, string> = { murid: "Murid", guru: "Guru", umum: "Umum" };

/** Kontak paket Sekolah/MGMP (keputusan CEO 15 Des 2026). */
export const KONTAK_SEKOLAH = "halo@bahasacerdas.com";

export function formatRupiah(n: number): string {
  return "Rp" + Math.round(n).toLocaleString("id-ID");
}

export interface HargaPaket {
  bulananId: PlanId;
  tahunanId: PlanId;
  bulanan: number;
  tahunan: number;
  /** Tahunan dibagi 12, dibulatkan. */
  tahunanPerBulan: number;
  /** 12 × bulanan − tahunan. */
  hemat: number;
  /** Persen hemat, dibulatkan ke bawah (tidak melebih-lebihkan). */
  hematPersen: number;
}

function harga(bulananId: PlanId, tahunanId: PlanId): HargaPaket {
  const b = getPlan(bulananId);
  const t = getPlan(tahunanId);
  if (!b || !t) throw new Error("Paket tidak ditemukan: " + bulananId + "/" + tahunanId);
  const hemat = b.price * 12 - t.price;
  return {
    bulananId,
    tahunanId,
    bulanan: b.price,
    tahunan: t.price,
    tahunanPerBulan: Math.round(t.price / 12),
    hemat,
    hematPersen: Math.floor((hemat / (b.price * 12)) * 100),
  };
}

/** [fitur, gratis, premium, segera?] — "Ya" = centang, "" = tidak ada. */
export type BarisBanding = [string, string, string, boolean?];

export interface KartuPaket {
  kind: "gratis" | "premium" | "sekolah";
  nama: string;
  cocok: string;
  manfaat: string[];
  /** Detail lain, dilipat. */
  detail: string[];
  harga?: HargaPaket;
}

export interface Penawaran {
  audiens: Audiens;
  judul: string;
  sub: string;
  /** Jalur halaman bayar yang sudah ada (butuh login peran yang cocok). */
  bayarPath: string;
  peran: "MURID" | "GURU" | "UMUM";
  kartu: KartuPaket[];
  /** Baris tabel perbandingan: [fitur, gratis, premium, segera?]. */
  banding: BarisBanding[];
}

const sim = (plan: keyof typeof DEFAULT_ENTITLEMENT_MATRIX) => DEFAULT_ENTITLEMENT_MATRIX[plan].SIMULATION_MONTHLY_LIMIT;
const jumpaGratis = JUMPA_FREE_LIMITS.maxParticipants + " orang · " + JUMPA_FREE_LIMITS.maxDurationMin + " menit";
const jp = JUMPA_TIERS.PREMIUM.rooms.GURU;
const jumpaPremium = jp.maxParticipants + " orang · " + jp.maxDurationMin + " menit";
export const JUMPA_RINGKAS = { gratis: jumpaGratis, premium: jumpaPremium, kamera: JUMPA_MURID_MAX_CAMERA_HEIGHT + "p" };

export function buatPenawaran(): Record<Audiens, Penawaran> {
  const m = DEFAULT_ENTITLEMENT_MATRIX.MURID_PREMIUM;
  return {
    murid: {
      audiens: "murid",
      judul: "Belajar makin seru, naik level lebih cepat",
      sub: "Mulai gratis. Premium membuka latihan pribadi dan NARA Mentor.",
      bayarPath: "/murid/premium",
      peran: "MURID",
      kartu: [
        {
          kind: "gratis",
          nama: "Gratis",
          cocok: "Untuk mulai belajar",
          manfaat: ["Jalur Cerdas, XP, dan lencana", "Gim 1v1 dan papan peringkat", "Misi harian dan runtunan", "Simulasi UKBI/TKA " + sim("FREE") + "×/bulan", "JUMPA " + jumpaGratis],
          detail: [],
        },
        {
          kind: "premium",
          nama: "Premium",
          cocok: "Untuk naik level lebih cepat",
          harga: harga("MURID_PREMIUM_MONTHLY", "MURID_PREMIUM_YEARLY"),
          manfaat: ["Latihan yang menyesuaikan kemampuanmu", "NARA Mentor menjelaskan jawaban yang salah", "Simulasi UKBI/TKA " + sim("MURID_PREMIUM") + "×/bulan", "Laporan perkembangan tiap minggu", "Menulis cerita di Aku Sastrawan", "JUMPA " + jumpaPremium],
          detail: ["Semua fitur Gratis", "Peta kemampuan rinci", "Jaga runtunan 1×/bulan", "Bingkai dan gelar profil", "Batas wajar: " + m.AI_MENTOR_DAILY_LIMIT + " penjelasan NARA/hari, " + m.AI_PRACTICE_MONTHLY_LIMIT + " sesi latihan/bulan"],
        },
      ],
      banding: [
        ["Jalur Cerdas, gim 1v1, misi harian", "Ya", "Ya"],
        ["Latihan yang menyesuaikan kemampuan", "", "Ya"],
        ["NARA Mentor", "", m.AI_MENTOR_DAILY_LIMIT + "/hari"],
        ["Simulasi UKBI/TKA", sim("FREE") + "/bulan", sim("MURID_PREMIUM") + "/bulan"],
        ["Laporan perkembangan", "", "Mingguan"],
        ["Aku Sastrawan: menulis", "", "Ya"],
        ["JUMPA per ruang", jumpaGratis, jumpaPremium],
        ["Bingkai dan gelar profil", "", "Ya"],
      ],
    },
    guru: {
      audiens: "guru",
      judul: "Hemat jam kerja, kelas tetap terpantau",
      sub: "Kelas dan laporan kelas gratis. Guru Pro menambah tenaga AI.",
      bayarPath: "/guru/berlangganan",
      peran: "GURU",
      kartu: [
        {
          kind: "gratis",
          nama: "Gratis",
          cocok: "Untuk mengelola kelas",
          manfaat: ["Kelas, tugas, dan laporan kelas", "30 kredit AI/bulan", "Unduh dokumen 1×/hari", "Simulasi UKBI/TKA " + sim("FREE") + "×/bulan", "JUMPA " + jumpaGratis],
          detail: [],
        },
        {
          kind: "premium",
          nama: "Guru Pro",
          cocok: "Untuk guru yang menyiapkan banyak materi",
          harga: harga("GURU_PRO_MONTHLY", "GURU_PRO_YEARLY"),
          manfaat: ["500 kredit AI/bulan untuk rencana pembelajaran dan soal", "Pakai AI 200×/hari, unduh 10×/hari", "Simpan hasil AI tanpa batas", "Simulasi UKBI/TKA " + sim("PRO") + "×/bulan", "Aku Sastrawan untuk proyek menulis", "JUMPA " + jumpaPremium],
          detail: ["Semua fitur Gratis", "Jual karya di Toko Karya, 85% untukmu", "Bantuan prioritas"],
        },
        {
          kind: "sekolah",
          nama: "Sekolah / MGMP",
          cocok: "Untuk banyak guru sekaligus",
          manfaat: ["Guru Pro untuk tim guru", "Penawaran sesuai jumlah guru", "Dibahas langsung dengan tim kami"],
          detail: [],
        },
      ],
      banding: [
        ["Kelas, tugas, laporan kelas", "Ya", "Ya"],
        ["Kredit AI per bulan", "30", "500"],
        ["Pakai AI per hari", "20×", "200×"],
        ["Unduh dokumen per hari", "1×", "10×"],
        ["Simpan hasil AI", "50", "Tanpa batas"],
        ["Simulasi UKBI/TKA", sim("FREE") + "/bulan", sim("PRO") + "/bulan"],
        ["Aku Sastrawan: menulis", "", "Ya"],
        ["JUMPA per ruang", jumpaGratis, jumpaPremium],
        ["Jual karya di Toko Karya", "", "85%"],
        ["Bantuan prioritas", "", "Ya"],
      ],
    },
    umum: {
      audiens: "umum",
      judul: "Tulis lebih rapi, berkarya lebih jauh",
      sub: "Mulai gratis. Premium Umum membuka ruang menulis dan JUMPA lebih lega.",
      bayarPath: "/umum/premium",
      peran: "UMUM",
      kartu: [
        {
          kind: "gratis",
          nama: "Gratis",
          cocok: "Untuk belajar dan bermain",
          manfaat: ["NARA, gim, dan Jalur Cerdas", "Main Bersama", "Baca dan beli karya di Toko Karya", "JUMPA " + jumpaGratis],
          detail: [],
        },
        {
          kind: "premium",
          nama: "Premium Umum",
          cocok: "Untuk penulis dan komunitas",
          harga: harga("UMUM_PREMIUM_MONTHLY", "UMUM_PREMIUM_YEARLY"),
          manfaat: ["Ruang menulis Aku Sastrawan", "Pendamping Menulis AI", "JUMPA " + jumpaPremium, "Lencana Premium Umum"],
          detail: ["Semua fitur Gratis", "Karya tetap bisa dibaca dan diekspor setelah masa aktif habis", "Jual karya di Toko Karya: segera dibuka"],
        },
      ],
      banding: [
        ["NARA, gim, Jalur Cerdas, Main Bersama", "Ya", "Ya"],
        ["Beli karya di Toko Karya", "Ya", "Ya"],
        ["Aku Sastrawan: menulis", "", "Ya"],
        ["Pendamping Menulis AI", "", "Ya"],
        ["JUMPA per ruang", jumpaGratis, jumpaPremium],
        ["Lencana Premium Umum", "", "Ya"],
        ["Jual karya di Toko Karya", "", "Ya", true],
      ],
    },
  };
}
