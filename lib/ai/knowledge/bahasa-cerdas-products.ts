/**
 * BahasaCerdas Product Knowledge Layer (NARA).
 *
 * Sumber kebenaran (SSOT) fakta PRODUK untuk NARA: buku, JUMPA, harga paket,
 * Main Bersama, Bank Soal/Buat Soal, Aku Sastrawan, dan webinar. Pasangan dari
 * lib/ai/knowledge/bahasa-cerdas-identity.ts (identitas, tim, legalitas).
 *
 * Aturan:
 * - Bahasa Indonesia saja. Merek ditulis "BahasaCerdas".
 * - Tanpa Zoom/Google Meet atau layanan rapat lain; tanpa NPWP, saham, pendanaan.
 * - Harga paket dibaca dari lib/billing/plans.ts, jadwal webinar dari
 *   lib/webinar/catalog.ts, batas ruang JUMPA dari lib/jumpa/tiers.ts
 *   — tidak ditulis ulang di sini.
 * - Blok untuk peran NON-guru TIDAK BOLEH memuat frasa kapabilitas guru
 *   (lihat TEACHER_CAPABILITY_KEYWORDS di src/ai/bc/personas.ts); detail
 *   Bank Soal/Buat Soal hanya diberikan bila `teacherDetail` true.
 * - Ubah fakta di sini, lalu perbarui scripts/test-nara-knowledge.ts.
 */

import { getPlan } from "@/lib/billing/plans";
import { WEBINAR_SLUG, getWebinarSpec } from "@/lib/webinar/catalog";
import {
  JUMPA_MURID_FREE,
  JUMPA_MURID_PREMIUM,
  JUMPA_TIERS,
  type JumpaRoomLimits,
} from "@/lib/jumpa/tiers";

export const BAHASA_CERDAS_PRODUCTS = {
  overview:
    "BahasaCerdas (www.bahasacerdas.com) adalah ekosistem belajar Bahasa Indonesia berbasis AI yang menghubungkan guru, murid, latihan, asesmen, gim edukasi, serta literasi dan menulis. Terbuka untuk umum, murid, dan guru.",
  publisher: {
    imprint: "Penerbit BCI (Bahasa Cerdas Indonesia)",
    site: "publikasi.bahasacerdas.com",
  },
  series: [
    { name: "Terang Kata", level: "SD/MI", grades: "kelas 1–6" },
    { name: "Jelajah Kata", level: "SMP/MTs", grades: "kelas 7–9" },
    { name: "Cakrawala Kata", level: "SMA/MA", grades: "kelas 10–12" },
  ],
  jumpa: {
    free: JUMPA_TIERS.FREE,
    premium: JUMPA_TIERS.PREMIUM,
    muridFree: JUMPA_MURID_FREE,
    muridPremium: JUMPA_MURID_PREMIUM,
  },
} as const;

/** Nama tanpa gelar akademik ("Dr. B. Widharyanto, M.Pd." → "B. Widharyanto"). */
export function tanpaGelar(nama: string): string {
  return nama
    .replace(/^(Dr|Prof|Drs|Dra|Ir)\.\s*/i, "")
    .replace(/(,\s*[A-Za-z]{1,4}(\.[A-Za-z]{1,4})*\.?)+$/g, "")
    .trim();
}

/** 19000 → "Rp19.000" (tanpa bergantung pada ICU runtime). */
export function formatRp(amount: number): string {
  return `Rp${String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

function rupiah(planId: string): string {
  const plan = getPlan(planId);
  if (!plan) throw new Error(`[nara-knowledge] paket ${planId} tidak ditemukan`);
  return formatRp(plan.price);
}

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function tanggalWib(d: Date): { tanggal: string; jam: string } {
  const w = new Date(d.getTime() + 7 * 3_600_000);
  const dua = (n: number) => String(n).padStart(2, "0");
  return {
    tanggal: `${w.getUTCDate()} ${BULAN[w.getUTCMonth()]} ${w.getUTCFullYear()}`,
    jam: `${dua(w.getUTCHours())}.${dua(w.getUTCMinutes())}`,
  };
}

const ruang = (l: JumpaRoomLimits) => `${l.maxParticipants} orang / ${l.maxDurationMin} menit`;

/** Baris JUMPA — batas dibaca dari lib/jumpa/tiers.ts agar selalu sama dengan aplikasi. */
export function buildJumpaLines(): string[] {
  const j = BAHASA_CERDAS_PRODUCTS.jumpa;
  const hari = (d: number | null) => (d === null ? "tanpa batas ruang per hari" : `sampai ${d} ruang per hari`);
  return [
    `- Gratis: ruang kelas ${ruang(j.free.rooms.KELAS)}; ruang guru ${ruang(j.free.rooms.GURU)}; ${hari(j.free.roomsPerDay)}.`,
    `- Premium: ruang kelas ${ruang(j.premium.rooms.KELAS)}; ruang guru ${ruang(j.premium.rooms.GURU)}; ${hari(j.premium.roomsPerDay)}. Akun Premium sudah mencakup JUMPA Premium.`,
    `- Ruang belajar murid: Gratis ${ruang(j.muridFree)}; murid dengan Premium ${ruang(j.muridPremium)}.`,
  ];
}

/** Baris webinar — hanya sebelum acara berakhir; setelah itu dikosongkan. */
export function buildWebinarLines(now: Date = new Date()): string[] {
  const spec = getWebinarSpec(WEBINAR_SLUG);
  if (!spec) return [];
  if (spec.cancelled) return [`- Webinar "${spec.title}" dibatalkan. Jangan mengajak daftar atau membayar.`];
  if (now.getTime() > spec.endsAt.getTime()) return [];
  const mulai = tanggalWib(spec.startsAt);
  const selesai = tanggalWib(spec.endsAt);
  const tutup = tanggalWib(spec.registrationClosesAt);
  const pembicara = [...spec.speakers, spec.host].map((s) => `${tanpaGelar(s.name)} (${s.role})`);
  return [
    `- Webinar "${spec.title}": ${mulai.tanggal}, pukul ${mulai.jam}–${selesai.jam} WIB. ${spec.subtitle}`,
    `  Daftar ${formatRp(spec.feeAmount)} (termasuk Premium BahasaCerdas ${spec.premiumDays} hari) di /webinar/${spec.slug}; batas pendaftaran ${tutup.tanggal} pukul ${tutup.jam} WIB. Narasumber dan pemandu: ${pembicara.join(", ")}.`,
  ];
}

export interface ProductInstructionOptions {
  /** true hanya untuk persona guru: detail Bank Soal/Buat Soal. */
  teacherDetail?: boolean;
  now?: Date;
}

/**
 * Blok produk untuk system prompt NARA. Provider-independent, Indonesia saja.
 * Dipakai oleh src/ai/bc/knowledge.ts setelah blok identitas.
 */
export function buildBahasaCerdasProductInstruction(options: ProductInstructionOptions = {}): string {
  const { teacherDetail = false, now = new Date() } = options;
  const p = BAHASA_CERDAS_PRODUCTS;
  const seri = p.series.map((s) => `${s.name} (${s.level}, ${s.grades})`).join("; ");

  const soal = teacherDetail
    ? [
        "- Bank Soal & Buat Soal guru (/guru/soal): guru membuat soal lewat NARA dari materi pilihan, mengunggah berkas Word/PDF berisi soal, atau mengetik sendiri; lalu meninjau, memakai, dan membagikannya ke kelas. Soal buatan guru bersifat pribadi secara bawaan; guru boleh membagikannya ke publik.",
      ]
    : ["- Bank Soal dan Buat Soal: fitur khusus akun guru (halaman /guru/soal). Soal buatan guru bersifat pribadi secara bawaan."];

  return [
    "## Produk & Layanan BahasaCerdas (WAJIB DIKETAHUI)",
    "",
    "Jawab pertanyaan produk HANYA dengan fakta di bawah. Bila informasinya tidak ada (harga buku, ISBN, jadwal terbit, jumlah pengguna, mitra, fitur baru), jangan menebak: katakan informasinya belum tersedia dan arahkan ke halo@bahasacerdas.com. Tulis merek \"BahasaCerdas\" (satu kata). Tulis nama orang tanpa gelar akademik.",
    "",
    "### Gambaran",
    `- ${p.overview}`,
    "- BahasaCerdas berbasis di Kabupaten Tangerang.",
    "",
    `### Buku — ${p.publisher.imprint}, ${p.publisher.site}`,
    "- Buku siswa Bahasa Indonesia kelas 1–12 yang mengacu pada Capaian Pembelajaran dan EYD Edisi V. Tiga seri: " + seri + ". Setiap kelas tersedia dalam dua edisi: Edisi Umum dan Edisi Sekolah Kristen & Katolik (24 edisi).",
    "- Cakrawala Kata tersedia sebagai Buku Siswa dan Buku Guru untuk SMA kelas 10–12. Buku Guru juga disiapkan untuk SD dan SMP.",
    "- Buku siswa berstatus buku pengayaan; cetakan pertama 2027 dan ISBN masih diproses. Kegiatan di buku terhubung ke platform lewat kode atau QR.",
    "- Buku berkarakter: Seri Cerita Cerdas dan Teras Kata (buku cerita berkarakter). Judul, harga, dan jadwal terbit belum tersedia.",
    "- Layanan lain: produksi buku berkualitas tinggi, pelacakan distribusi buku lewat barcode yang terintegrasi dengan platform, dan pelatihan guru tingkat nasional.",
    "",
    "### JUMPA (\"JUMPA dari BahasaCerdas\")",
    "- Ruang pertemuan digital di dalam platform. Masuk dengan akun BahasaCerdas, untuk guru dan murid: video, suara, berbagi layar, obrolan, dan fitur edukasi. Tanpa aplikasi tambahan.",
    ...buildJumpaLines(),
    "- Jangan menyebut atau membandingkan JUMPA dengan layanan rapat video lain.",
    "",
    "### Paket & Harga",
    `- Murid Premium: ${rupiah("MURID_PREMIUM_MONTHLY")}/bulan atau ${rupiah("MURID_PREMIUM_YEARLY")}/tahun.`,
    `- Guru Pro: ${rupiah("GURU_PRO_MONTHLY")}/bulan atau ${rupiah("GURU_PRO_YEARLY")}/tahun. Guru mendapat uji coba 30 hari yang tidak otomatis berlanjut ke paket berbayar.`,
    `- Premium Umum: ${rupiah("UMUM_PREMIUM_MONTHLY")}/bulan atau ${rupiah("UMUM_PREMIUM_YEARLY")}/tahun.`,
    "- Pembayaran sekali bayar per masa aktif, tanpa perpanjangan otomatis. Gratis untuk memulai.",
    "",
    "### Fitur Lain",
    "- Main Bersama: gim kelas. Guru menjalankan sesi dari akun guru, murid ikut dengan kode di /main-bersama/join. Belum tersedia untuk akun umum.",
    ...soal,
    "- AKU SASTRAWAN (/aku-sastrawan): akademi menulis cerpen dan novel. Ada Rancang Cerita (tokoh, latar, konflik, alur), ruang tulis tenang dengan simpan otomatis dan mode fokus, serta Pendamping Menulis (NARA) yang memberi masukan; keputusan tetap milik penulis. Karya bisa diunduh sebagai PDF atau Word. Menulis butuh Premium; karya lama tetap bisa dibuka dan diunduh setelah Premium berakhir.",
    ...buildWebinarLines(now),
    "- Fitur lain yang boleh dijelaskan secara umum: Arena (Jalur Cerdas, gim edukasi seperti Kuis Tempur), Simulasi UKBI/TKA, artikel AKSARA, Kamus, Toko Karya, dan NARA.",
    "",
    "### Batas Jawaban",
    "- Jangan menyebut NPWP, kepemilikan saham, pendanaan, atau angka pendapatan.",
    "- Jangan menjanjikan fitur, harga, atau tanggal yang tidak tertulis di sini.",
  ].join("\n");
}
