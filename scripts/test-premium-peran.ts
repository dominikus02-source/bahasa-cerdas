/**
 * Halaman Premium tiap peran: murid, guru, umum (Des 2026).
 *  A. Harga dari lib/billing/plans.ts; Premium Umum = Guru Pro (keputusan CEO 15 Des 2026).
 *  B. Hemat tahunan dihitung dari harga asli (bukan diskon).
 *  C. JUMPA sesuai lib/jumpa/tiers.ts; tidak ada angka lama (10/25, 120 menit, 1080p).
 *  D. Maks 3 kartu per peran, 4–6 manfaat per paket; Sekolah/MGMP tanpa harga → email.
 *  E. Larangan: promo Rp1.000 di kartu, hitung mundur, Zoom/Google Meet, "Bahasa Cerdas", hex, Inggris.
 *  F. Perbaikan audit: ?next= di gerbang murid/guru, /junior → halaman Premium murid.
 *  G. Satu bentuk: tiga halaman memakai PremiumPeran + penawaran.ts; /premium hanya pengarah; menu Premium tiap peran.
 * Tanpa DB, tanpa jaringan.
 */
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { getPlan } from "../lib/billing/plans";
import { buatPenawaran, formatRupiah, KONTAK_SEKOLAH, JUMPA_RINGKAS } from "../lib/premium/penawaran";
import { premiumPathForRole } from "../lib/premium/jalur";
import { loginUrlWithNext } from "../lib/auth/login-next";

let passed = 0;
let failed = 0;
function assert(cond: boolean, name: string) {
  if (cond) passed++;
  else { failed++; console.error("  ✗ FAIL: " + name); }
}
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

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
const semuaTeks = JSON.stringify(P) + read("components/umum/UmumPremiumClient.tsx");
assert(!/1080p|120 mnt|"10", "25"/.test(semuaTeks), "C2 angka JUMPA lama hilang");

// D. Struktur
for (const a of ["murid", "guru", "umum"] as const) {
  assert(P[a].kartu.length <= 3, "D1 maks 3 kartu: " + a);
  for (const k of P[a].kartu.filter((k) => k.kind === "premium")) assert(k.manfaat.length >= 4 && k.manfaat.length <= 6, "D2 4–6 manfaat: " + a);
  assert(P[a].kartu.every((k) => k.kind !== "sekolah") === (a !== "guru"), "D2b Sekolah/MGMP hanya di Guru: " + a);
}
const sekolah = P.guru.kartu.find((k) => k.kind === "sekolah")!;
assert(Boolean(sekolah) && !sekolah.harga && KONTAK_SEKOLAH === "halo@bahasacerdas.com", "D3 Sekolah/MGMP tanpa harga, kontak halo@");
assert(P.guru.kartu.find((k) => k.kind === "gratis")!.manfaat.some((m) => /laporan kelas/i.test(m)), "D4 laporan kelas di Gratis (Guru)");
assert(P.guru.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /JUMPA/.test(m)) && P.guru.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /Aku Sastrawan/.test(m)) && P.guru.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /UKBI\/TKA 10/.test(m)), "D5 Guru Pro: JUMPA, Aku Sastrawan, Simulasi 10");
assert(!P.umum.kartu.find((k) => k.kind === "premium")!.manfaat.some((m) => /jual/i.test(m)), "D6 jual karya Umum tidak dijual sebagai manfaat (belum jalan)");
assert(P.umum.banding.some((r) => /Jual karya/.test(r[0]) && r[3] === true), "D7 jual karya Umum ditandai segera");

// E. Larangan
const berkas = ["components/premium/PremiumPeran.tsx", "components/premium/bagian.tsx", "components/premium/MintaOrangTuaBayar.tsx", "lib/premium/penawaran.ts", "app/premium/page.tsx"];
const ui = strip(berkas.map(read).join("\n"));
assert(!/bcgurucerdas|Rp ?1\.000|Program Guru Cerdas/i.test(ui), "E1 promo Rp1.000 tidak tampil di komponen bersama");
assert(!/countdown|hitung mundur|berakhir dalam|terbatas/i.test(ui), "E2 tanpa urgensi palsu");
assert(!/zoom|google meet/i.test(ui), "E3 tanpa Zoom/Google Meet");
assert(!/Bahasa Cerdas(?! Indonesia)/.test(ui), "E4 merek satu kata");
assert(!/testimoni/i.test(ui), "E5 tanpa testimoni karangan");
const css = read("components/premium/premium.css");
assert(!/#[0-9a-fA-F]{3,8}\b/.test(css) && !css.includes("backdrop-filter") && !/#[0-9a-fA-F]{3,8}\b/.test(ui), "E6 token saja, tanpa hex/blur");
assert(css.includes("prefers-reduced-motion: no-preference") && !/transition:[^;]*(width|height|top|left|margin)/.test(css), "E7 gerak transform/opacity + reduced-motion");
assert(!/<img|\.png|\.jpg|\.webp/.test(read("components/premium/bagian.tsx")), "E7b ilustrasi SVG, tanpa gambar raster");
const banned = /\b(Checkout|Upgrade|Update|Login|Trial|Free|Pricing|Plan|Sign up)\b/;
const jsx = ["components/premium/PremiumPeran.tsx", "components/premium/bagian.tsx", "components/premium/MintaOrangTuaBayar.tsx", "app/(dashboard)/murid/premium/page.tsx", "app/(dashboard)/guru/berlangganan/page.tsx", "components/umum/UmumPremiumClient.tsx"].map((f) => strip(read(f))).join("\n");
const text = [...jsx.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1]).join(" | ");
const quoted = [...jsx.matchAll(/"([^"\n]*\s[^"\n]*)"/g)].map((m) => m[1]).filter((q) => !/^(pp-|bp |bp$)/.test(q) && !/^[a-z-]+ [a-z-]+/.test(q)).join(" | ");
assert(!banned.test(text) && !banned.test(quoted), "E8 tanpa kata Inggris di UI");

// F. Perbaikan audit
assert(loginUrlWithNext("/murid/premium") === "/login?next=%2Fmurid%2Fpremium" && loginUrlWithNext("//evil.com") === "/login" && loginUrlWithNext(null) === "/login" && loginUrlWithNext("/login") === "/login", "F1 next aman (same-origin saja)");
assert(read("app/(dashboard)/murid/layout.tsx").includes("loginUrlWithNext(") && read("app/(dashboard)/guru/layout.tsx").includes("loginUrlWithNext("), "F2 gerbang murid/guru membawa ?next=");
assert(!read("app/junior/page.tsx").includes('href="/murid/premium') && !read("app/junior/page.tsx").includes("/premium?untuk="), "F3 Junior tanpa ajakan bayar langsung kepada anak");
assert(!read("app/(dashboard)/murid/premium/page.tsx").includes("19000") && !read("app/(dashboard)/guru/berlangganan/page.tsx").includes("399000"), "F5 harga tidak ditulis ulang di halaman bayar");

// G. Satu bentuk
for (const f of ["app/(dashboard)/murid/premium/page.tsx", "app/(dashboard)/guru/berlangganan/page.tsx", "components/umum/UmumPremiumClient.tsx"]) {
  const s = read(f);
  assert(s.includes("<PremiumPeran") && s.includes("buatPenawaran()") && s.includes("loadMidtransSnap") && s.includes('"/api/billing/checkout"'), "G1 PremiumPeran + penawaran + alur bayar lama: " + f);
}
assert(!existsSync(join(__dirname, "..", "components/premium/PremiumPublik.tsx")), "G2 tanpa halaman publik bertab");
const pg = strip(read("app/premium/page.tsx"));
assert(pg.includes("premiumPathForRole") && pg.includes("loginUrlWithNext(\"/premium\")") && !pg.includes("PremiumPublik") && !/untuk/.test(pg), "G3 /premium hanya pengarah");
assert(premiumPathForRole("MURID") === "/murid/premium" && premiumPathForRole("GURU") === "/guru/berlangganan" && premiumPathForRole("UMUM") === "/umum/premium", "G4 pengarah per peran");
assert(!read("app/sitemap.ts").includes("/premium"), "G5 /premium tidak di sitemap");
assert(read("components/dashboard/GuruNav.tsx").includes('href: "/guru/berlangganan"') && read("components/shell/ShellNavList.tsx").includes('"/murid/premium"') && read("components/dashboard/MuridMobileNav.tsx").includes('"/murid/premium"') && read("components/umum/UmumDashboardNav.tsx").includes('"/umum/premium"'), "G6 menu Premium di nav murid, guru, umum");
const s0 = read("components/shell/nav-config.ts");
assert((s0.match(/label: "/g) || []).length === 5, "G7 STUDENT_NAV tetap 5 tujuan utama");

console.log("test-premium-peran: " + passed + " lulus, " + failed + " gagal");
if (failed > 0) process.exit(1);
