// QA Pengetahuan NARA tentang BahasaCerdas
//
// Menjaga blok pengetahuan NARA (identitas + produk + peta fitur):
//  1. Tidak terpotong dan tetap di bawah batas panjang untuk semua peran.
//  2. Fakta wajib ada: tim, NIB, buku, JUMPA, harga, Aku Sastrawan, webinar.
//  3. Aturan publik: merek satu kata, tanpa gelar, tanpa NPWP/saham/pendanaan,
//     tanpa layanan rapat lain, tanpa komisaris, tanpa Washadi.
//  4. Guard peran: prompt murid/staf/netral tidak memuat kapabilitas guru.
//  5. Harga dan webinar sinkron dengan SSOT (plans.ts, catalog.ts).
//
// Tidak butuh DB. Jalan: npm run test:nara-knowledge

import { readFileSync } from "fs";
import { join } from "path";
import { buildBcKnowledgeBlock, BC_KNOWLEDGE_MAX_CHARS } from "@/src/ai/bc/knowledge";
import {
  buildPersonaPrompt,
  containsTeacherCapability,
  type BcPersonaKey,
} from "@/src/ai/bc/personas";
import {
  buildBahasaCerdasProductInstruction,
  buildWebinarLines,
  formatRp,
  tanpaGelar,
} from "@/lib/ai/knowledge/bahasa-cerdas-products";
import { getPlan } from "@/lib/billing/plans";
import { WEBINAR_SLUG, getWebinarSpec } from "@/lib/webinar/catalog";
import { JUMPA_MURID_FREE, JUMPA_MURID_PREMIUM, JUMPA_TIERS } from "@/lib/jumpa/tiers";

let fail = 0;
const ok = (label: string, cond: boolean, detail?: string) => {
  if (!cond) fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
};

const BASE = process.cwd();
const ROLES: BcPersonaKey[] = ["student", "teacher", "founder", "admin", "neutral"];
const SEBELUM_ACARA = new Date("2026-12-14T00:00:00Z");
const SETELAH_ACARA = new Date("2026-12-18T00:00:00Z");
const blok = (k: BcPersonaKey, now = SEBELUM_ACARA) => buildBcKnowledgeBlock(k, now);

// ── 1. Panjang & tidak terpotong ─────────────────────────────────────────
for (const k of ROLES) {
  const b = blok(k);
  ok(`Blok ${k} tidak terpotong (≤ ${BC_KNOWLEDGE_MAX_CHARS})`, b.length <= BC_KNOWLEDGE_MAX_CHARS - 500 && !b.endsWith("…"), `${b.length} karakter`);
  ok(`Blok ${k} memuat bagian akhir identitas, produk, dan peta fitur`,
    b.includes("### Gaya") && b.includes("### Batas Jawaban") && b.includes("### Peta Fitur per Peran"));
}

// ── 2. Fakta wajib ───────────────────────────────────────────────────────
const semua = blok("teacher");
const wajib: [string, string][] = [
  ["Dominikus Wahyu Heru Cahyadi", "Direktur Utama (Chief Executive Officer)"],
  ["Alexander Suryanta", "Direktur Pembelajaran (Chief Learning Officer)"],
  ["Sugeng Riyanto", "Direktur Teknologi (Chief Technology Officer)"],
  ["Soleh Ahmad Nugraha", "Direktur Bisnis (Chief Business Officer)"],
  ["Melany Kusumawati", "Advisor"],
  ["B. Widharyanto", "Advisor"],
];
for (const [nama, peran] of wajib) {
  ok(`Tim: ${nama} — ${peran}`, semua.includes(`${peran}: ${nama}`));
}
for (const frasa of [
  "PT Bahasa Cerdas Indonesia",
  "0911260094193",
  "Kabupaten Tangerang",
  "CFX Tower, Jl. Gatot Subroto Kav. 35-36",
  "halo@bahasacerdas.com",
  "www.bahasacerdas.com",
  "Terang Kata",
  "Jelajah Kata",
  "Cakrawala Kata",
  "Buku Siswa dan Buku Guru",
  "Seri Cerita Cerdas",
  "Teras Kata",
  "barcode",
  "pelatihan guru tingkat nasional",
  "JUMPA dari BahasaCerdas",
  "Tanpa aplikasi tambahan",
  "ruang kelas 30 orang / 45 menit",
  "ruang kelas 50 orang / 240 menit",
  "Main Bersama",
  "AKU SASTRAWAN",
  "Literasi Bernalar di Era AI",
  "Informasi resmi yang saya miliki mengenai hal tersebut belum tersedia.",
]) {
  ok(`Fakta ada: ${frasa}`, semua.includes(frasa));
}

// ── 3. Aturan publik ─────────────────────────────────────────────────────
ROLES.forEach((k) => {
  const b = blok(k);
  const ada = (re: RegExp) => re.test(b);
  ok(`[${k}] merek tidak ditulis "Bahasa Cerdas" kecuali nama PT`,
    !ada(/Bahasa Cerdas(?! Indonesia)/) && !ada(/BAHASA CERDAS/));
  ok(`[${k}] tanpa gelar akademik pada nama`, !ada(/Dr\.|M\.Pd|S\.Pd|M\.Sc|M\.S\.|Prof\./));
  ok(`[${k}] tanpa Zoom/Google Meet/layanan rapat lain`, !ada(/zoom|google meet|teams|webex/i));
  ok(`[${k}] tanpa Washadi dan tanpa jabatan komisaris`, !ada(/washadi/i) && !ada(/komisaris/i));
  ok(`[${k}] tanpa nomor akta, SK AHU, notaris, KBLI`,
    !ada(/AHU-0089503|Akta Pendirian|Siti Aminah|KBLI|usaha mikro/));
  ok(`[${k}] NPWP/saham/pendanaan hanya disebut sebagai larangan`,
    !ada(/NPWP\s*[:\d]/) && !ada(/\d+\s*%/) && ada(/JANGAN menyebut[^\n]*NPWP/));
  ok(`[${k}] tanpa penyedia/model AI`, !ada(/deepseek|groq|gemini|openai|anthropic|gpt|llama/i));
});

// ── 4. Guard peran (non-guru tidak boleh memuat kapabilitas guru) ────────
for (const k of ROLES) {
  const b = blok(k);
  if (k === "teacher") {
    ok("Blok guru memuat detail Bank Soal & Buat Soal (/guru/soal)", b.includes("/guru/soal") && b.includes("pribadi secara bawaan") && b.includes("berkas Word/PDF"));
  } else {
    ok(`Blok ${k} bebas kata kapabilitas guru`, !containsTeacherCapability(b.split("### Peta Fitur per Peran")[0]));
  }
}
const peran: [string | null, boolean, BcPersonaKey][] = [
  ["MURID", false, "student"],
  ["GURU", false, "teacher"],
  ["ADMIN", true, "founder"],
  ["ADMIN", false, "admin"],
  [null, false, "neutral"],
];
for (const [role, isFounder, key] of peran) {
  let galat = "";
  try {
    buildPersonaPrompt({ role, isFounder, knowledgeBlock: blok(key) });
  } catch (e) {
    galat = String(e);
  }
  ok(`buildPersonaPrompt (${role ?? "tanpa peran"}${isFounder ? ", founder" : ""}) lolos guard`, galat === "", galat);
}

// ── 5. Sinkron dengan SSOT ───────────────────────────────────────────────
const produk = buildBahasaCerdasProductInstruction({ now: SEBELUM_ACARA });
const harga: [string, string][] = [
  ["MURID_PREMIUM_MONTHLY", "Rp19.000"],
  ["GURU_PRO_MONTHLY", "Rp49.000"],
  ["GURU_PRO_YEARLY", "Rp399.000"],
];
for (const [id, teks] of harga) {
  const plan = getPlan(id);
  ok(`Harga ${id} = ${teks} sesuai lib/billing/plans.ts`, !!plan && formatRp(plan.price) === teks && produk.includes(teks));
}
const spec = getWebinarSpec(WEBINAR_SLUG);
ok("Webinar mengikuti judul di katalog", !!spec && produk.includes(spec.title));
if (spec?.cancelled) {
  const lines = buildWebinarLines(new Date("2026-12-16T00:00:00Z")).join("\n");
  ok("Webinar batal: NARA menyebut pembatalan tanpa CTA atau harga",
    lines.includes("dibatalkan") && !lines.includes(`/webinar/${spec.slug}`) && !lines.includes(formatRp(spec.feeAmount)));
} else {
  ok("Webinar aktif: URL dan tanggal tersedia", !!spec && produk.includes(`/webinar/${spec.slug}`) && produk.includes("17 Desember 2026"));
  ok("Webinar aktif: nama narasumber tanpa gelar", produk.includes("B. Widharyanto (") && !produk.includes("Dr. B."));
}
ok("Webinar hilang setelah acara selesai", buildWebinarLines(SETELAH_ACARA).length === 0 &&
  !buildBahasaCerdasProductInstruction({ now: SETELAH_ACARA }).includes("Literasi Bernalar"));
// JUMPA: angka di prompt harus sama dengan lib/jumpa/tiers.ts (keputusan CEO: kode yang benar).
const pj = (l: { maxParticipants: number; maxDurationMin: number }) => `${l.maxParticipants} orang / ${l.maxDurationMin} menit`;
for (const [label, tier] of [["Gratis", JUMPA_TIERS.FREE], ["Premium", JUMPA_TIERS.PREMIUM]] as const) {
  ok(`JUMPA ${label}: kelas ${pj(tier.rooms.KELAS)} = tiers.ts`, semua.includes(`${label}: ruang kelas ${pj(tier.rooms.KELAS)}`));
  ok(`JUMPA ${label}: guru ${pj(tier.rooms.GURU)} = tiers.ts`, semua.includes(`ruang guru ${pj(tier.rooms.GURU)}; ${tier.roomsPerDay === null ? "tanpa batas ruang per hari" : `sampai ${tier.roomsPerDay} ruang per hari`}`));
}
ok(`JUMPA murid Gratis ${pj(JUMPA_MURID_FREE)} = tiers.ts`, semua.includes(`Gratis ${pj(JUMPA_MURID_FREE)}; murid dengan Premium ${pj(JUMPA_MURID_PREMIUM)}`));
ok("JUMPA Premium: 50 orang / 240 menit (keputusan CEO, 14 Des 2026)", semua.includes("Premium: ruang kelas 50 orang / 240 menit; ruang guru 50 orang / 240 menit; tanpa batas ruang per hari"));
ok("JUMPA: angka lama (10/25/8 orang, 120/60 menit, 3 ruang/hari) tidak disebut", !/10 orang|25 orang|8 orang|120 menit|60 menit|3 ruang per hari/.test(semua.split("### JUMPA")[1].split("### Paket")[0]));

ok("tanpaGelar", tanpaGelar("Dr. B. Widharyanto, M.Pd.") === "B. Widharyanto" && tanpaGelar("Melany Kusumawati, S.Pd., M.S.") === "Melany Kusumawati" && tanpaGelar("Soleh Ahmad Nugraha") === "Soleh Ahmad Nugraha");
ok("formatRp", formatRp(849000) === "Rp849.000" && formatRp(180000) === "Rp180.000");

// ── 6. Tersambung ke route NARA ──────────────────────────────────────────
const route = readFileSync(join(BASE, "app/api/ai/bc/chat/route.ts"), "utf8");
ok("Route chat NARA memasang buildBcKnowledgeBlock", route.includes("buildBcKnowledgeBlock(roleKey)") && route.includes("knowledgeBlock"));
const knowledgeSrc = readFileSync(join(BASE, "src/ai/bc/knowledge.ts"), "utf8");
ok("knowledge.ts merakit identitas + produk (SSOT, tanpa duplikasi)",
  knowledgeSrc.includes("buildBahasaCerdasIdentityInstruction()") && knowledgeSrc.includes("buildBahasaCerdasProductInstruction("));

console.log(fail === 0 ? "\nSemua uji lulus." : `\n${fail} uji GAGAL.`);
process.exit(fail === 0 ? 0 : 1);
