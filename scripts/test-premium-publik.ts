/**
 * Halaman publik /premium (Des 2026).
 *  A. Harga dari lib/billing/plans.ts; Premium Umum = Guru Pro (keputusan CEO 15 Des 2026).
 *  B. Hemat tahunan dihitung dari harga asli (bukan diskon).
 *  C. JUMPA sesuai lib/jumpa/tiers.ts; tidak ada angka lama (10/25, 120 menit, 1080p).
 *  D. Maks 3 kartu per audiens, 4–6 manfaat per paket; Sekolah/MGMP tanpa harga → email.
 *  E. Larangan: promo Rp1.000, hitung mundur, Zoom/Google Meet, "Bahasa Cerdas", hex, Inggris.
 *  F. Perbaikan audit: ?next= di gerbang murid/guru, /junior → /premium, /premium publik.
 * Tanpa DB, tanpa jaringan.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { getPlan } from "../lib/billing/plans";
import { buatPenawaran, formatRupiah, KONTAK_SEKOLAH, JUMPA_RINGKAS } from "../lib/premium/penawaran";
import { loginUrlWithNext } from "../lib/auth/login-next";

let passed = 0;
let failed = 0;
function assert(cond: boolean, name: string) {
  if (cond) passed++;
  else { failed++; console.error("  ✗ FAIL: " + name); }
}
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// A. Harga
assert(getPlan("UMUM_PREMIUM_MONTHLY")!.price === 49000 && getPlan("UMUM_PREMIUM_YEARLY")!.price === 399000, "A1 Premium Umum Rp49.000 / Rp399.000");
assert(getPlan("UMUM_PREMIUM_MONTHLY")!.price === getPlan("GURU_PRO_MONTHLY")!.price && getPlan("UMUM_PREMIUM_YEARLY")!.price === getPlan("GURU_PRO_YEARLY")!.price, "A2 Premium Umum = Guru Pro");
assert(getPlan("MURID_PREMIUM_MONTHLY")!.price === 19000 && getPlan("MURID_PREMIUM_YEARLY")!.price === 180000, "A3 harga murid tetap");
assert(formatRupiah(49000) === "Rp49.000" && formatRupiah(399000) === "Rp399.000", "A4 format Rp tanpa spasi");

// B. Hemat
const P = buatPenawaran();
const h = (a: "murid" | "guru" | "umum") => P[a].kartu.find((k) => k.kind === "premium")!.harga!;
assert(h("murid").hemat === 48000 && h("murid").hematPersen === 21 && h("murid").tahunanPerBulan === 15000, "B1 murid hemat Rp48.000 (21%)");
assert(h("guru").hemat === 189000 && h("guru").hematPersen === 32 && h("guru").tahunanPerBulan === 33250, "B2 guru hemat Rp189.000 (32%)");
assert(h("umum").hemat === 189000 && h("umum").hematPersen === 32, "B3 umum hemat Rp189.000 (32%)");

// C. JUMPA
assert(JUMPA_RINGKAS.gratis === "30 orang · 45 menit" && JUMPA_RINGKAS.premium === "50 orang · 240 menit" && JUMPA_RINGKAS.kamera === "720p", "C1 JUMPA 30·45 / 50·240 / 720p");
const semuaTeks = JSON.stringify(P) + read("components/umum/UmumPremiumClient.tsx") + read("components/premium/PremiumPublik.tsx");
assert(!/1080p|120 mnt|"10", "25"/.test(semuaTeks), "C2 angka JUMPA lama hilang");

// D. Struktur
for (const a of ["murid", "guru", "umum"] as const) {
  assert(P[a].kartu.length <= 3, "D1 maks 3 kartu: " + a);
  for (const k of P[a].kartu.filter((k) => k.kind === "premium")) assert(k.manfaat.length >= 4 && k.manfaat.length <= 6, "D2 4–6 manfaat: " + a);
}
const sekolah = P.guru.kartu.find((k) => k.kind === "sekolah")!;
assert(Boolean(sekolah) && !sekolah.harga && KONTAK_SEKOLAH === "halo@bahasacerdas.com", "D3 Sekolah/MGMP tanpa harga, kontak halo@");
assert(P.guru.kartu.find((k) => k.kind === "gratis")!.manfaat.some((m) => /laporan kelas/i.test(m)), "D4 laporan kelas di Gratis (Guru)");
assert(P.guru.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /JUMPA/.test(m)) && P.guru.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /Aku Sastrawan/.test(m)) && P.guru.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /UKBI\/TKA 10/.test(m)), "D5 Guru Pro: JUMPA, Aku Sastrawan, Simulasi 10");
assert(!P.umum.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /jual/i.test(m)), "D6 jual karya Umum tidak dijual sebagai manfaat (belum jalan)");

// E. Larangan
const ui = ["app/premium/page.tsx", "components/premium/PremiumPublik.tsx", "components/premium/MintaOrangTuaBayar.tsx", "lib/premium/penawaran.ts"].map(read).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
assert(!/bcgurucerdas|Rp ?1\.000|Program Guru Cerdas/i.test(ui), "E1 promo Rp1.000 tidak tampil di /premium");
assert(!/countdown|hitung mundur|berakhir dalam|terbatas/i.test(ui), "E2 tanpa urgensi palsu");
assert(!/zoom|google meet/i.test(ui), "E3 tanpa Zoom/Google Meet");
assert(!/Bahasa Cerdas(?! Indonesia)/.test(ui), "E4 merek satu kata");
assert(!/testimoni/i.test(read("components/premium/PremiumPublik.tsx")), "E5 tanpa testimoni karangan");
const css = read("components/premium/premium.css");
assert(!/#[0-9a-fA-F]{3,8}\b/.test(css) && !css.includes("backdrop-filter") && !/#[0-9a-fA-F]{3,8}\b/.test(ui.replace(/\/\/.*$/gm, "")), "E6 token saja, tanpa hex/blur");
assert(css.includes("prefers-reduced-motion: no-preference") && !/transition:[^;]*(width|height|top|left|margin)/.test(css), "E7 gerak transform/opacity + reduced-motion");
const banned = /\b(Checkout|Upgrade|Update|Login|Trial|Free|Pricing|Plan|Sign up)\b/;
const jsx = ["components/premium/PremiumPublik.tsx", "components/premium/MintaOrangTuaBayar.tsx"].map(read).join("\n");
const text = [...jsx.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1]).join(" | ");
const quoted = [...jsx.matchAll(/"([^"\n]*\s[^"\n]*)"/g)].map((m) => m[1]).join(" | ");
assert(!banned.test(text) && !banned.test(quoted), "E8 tanpa kata Inggris di UI");

// F. Perbaikan audit
assert(loginUrlWithNext("/murid/premium") === "/login?next=%2Fmurid%2Fpremium" && loginUrlWithNext("//evil.com") === "/login" && loginUrlWithNext(null) === "/login" && loginUrlWithNext("/login") === "/login", "F1 next aman (same-origin saja)");
assert(read("app/(dashboard)/murid/layout.tsx").includes("loginUrlWithNext(") && read("app/(dashboard)/guru/layout.tsx").includes("loginUrlWithNext("), "F2 gerbang murid/guru membawa ?next=");
assert(read("app/junior/page.tsx").includes('href="/premium?untuk=murid"'), "F3 /junior → /premium");
assert(read("lib/supabase/proxy.ts").includes('"/premium",'), "F4 /premium publik");
assert(!read("app/(dashboard)/murid/premium/page.tsx").includes("19000") && !read("app/(dashboard)/guru/berlangganan/page.tsx").includes("399000"), "F5 harga tidak ditulis ulang di halaman bayar");

console.log("test-premium-publik: " + passed + " lulus, " + failed + " gagal");
if (failed > 0) process.exit(1);
