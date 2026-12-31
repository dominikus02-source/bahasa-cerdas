/**
 * Landing inklusif — Umum, Murid, Guru (setara).
 * Run: npx tsx scripts/test-landing-inclusive.ts
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseRegisterRoleParam } from "../lib/auth/register-role-param";
import { BIGT_WEB_URL, BOOK_CATALOG_URL } from "../lib/public-links";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

let passed = 0;
let failed = 0;
function test(name: string, fn: () => boolean) {
  try {
    if (fn()) {
      passed++;
      console.log(`  ✅ ${name}`);
    } else {
      failed++;
      console.log(`  ❌ ${name}`);
    }
  } catch (e) {
    failed++;
    console.log(`  ❌ ${name}: ${e instanceof Error ? e.message : e}`);
  }
}

console.log("\n═══ Landing inklusif 2026-11-11 ═══\n");

const home = read("components/landing/DuniaAksiHome.tsx");
const assets = read("components/landing/dunia-aksi-home.module.css");
const page = read("app/page.tsx");
const nav = read("components/public/PageNavbar.tsx");
const footer = read("components/public/PageFooter.tsx");
const register = read("app/(auth)/register/page.tsx");
const brand = read("lib/brand.ts");
const SLOGAN = "Kini belajar Bahasa Indonesia lebih menyenangkan";

console.log("\n── Dunia AKSI ──");
test("1. hero memiliki pesan produk langsung dan latihan tamu", () =>
  page.includes("<DuniaAksiHeroSection />") &&
  home.includes("Berawal dari <em>satu kata.") &&
  home.includes("Ekosistem Pembelajaran Bahasa Indonesia") &&
  home.includes('href="/belajar-dulu"') &&
  home.includes('href="#ekosistem"'));
test("2. font dan ilustrasi lokal, dua ukuran hero, ilustrasi lain lazy", () =>
  assets.includes('/fonts/manrope/Manrope-Variable.woff2') && !assets.includes("https://") &&
  home.includes("hero-tarikan-kata-480.webp") && home.includes("hero-tarikan-kata-960.webp") &&
  home.includes('loading="lazy"'));
test("3. Umum, Murid, Guru setara dan URL pendaftaran mempertahankan pilihan peran", () => {
  const start = home.indexOf("const roles =");
  const roles = home.slice(start, home.indexOf("] as const", start));
  return page.includes("<DuniaAksiPilihPeranmuSection />") &&
    roles.indexOf('name: "Umum"') < roles.indexOf('name: "Murid"') &&
    roles.indexOf('name: "Murid"') < roles.indexOf('name: "Guru"') &&
    ["umum", "murid", "guru"].every((role) => roles.includes(`/register?role=${role}`));
});
test("4. tidak membawa klaim metrik akun menjadi aktivitas", () =>
  !home.includes("aktif belajar") && !page.includes("getSocialProofSnapshot") && !home.includes("/api/public/social-proof"));
test("5. semua tujuan utama masih mempunyai tautan langsung yang terlihat", () =>
  ["/main-bersama", "/aku-sastrawan", "/jumpa", "/artikel", "/marketplace#toko-karya",
    "/arena", "/murid/karya", "/arena/jalur-cerdas", "/guru/komunitas", "/ai-bc"]
    .every((path) => home.includes(`"${path}"`)) &&
  home.includes('id="buku"') &&
  home.includes('label: "BUKU", href: BOOK_CATALOG_URL') &&
  home.includes('href={BIGT_WEB_URL}') &&
  BIGT_WEB_URL === "https://www.bahasacerdas.site/" &&
  !home.includes("/arena/simulasi"));
test("6. data contoh publik nyata, tidak memunculkan materi draft", () => {
  const data = read("lib/landing-home.ts");
  return (data.match(/isPublished: true/g) ?? []).length === 3 &&
    data.includes("getMgmpMedia") && data.includes("PROMO_VIDEO_KEY") &&
    home.includes("article?.title ??") && home.includes("video?.title ??") &&
    home.includes("work?.title ??");
});
test("7. pengunjung tamu bukan peserta onboarding pascadaftar", () => {
  const guest = read("app/(auth)/belajar-dulu/page.tsx");
  return guest.includes('query.cek_email === "1"') &&
    guest.includes("{pending && <aside") && guest.includes("<GuestPractice />");
});
console.log("\n── Navigasi & footer ──");
test("10. nav sederhana: Produk, Buku, Toko Karya, dan menu Untuk Siapa", () => {
  const top = ["Produk", "Buku", "Toko Karya"];
  let last = -1;
  for (const label of top) {
    const i = nav.indexOf(`label: "${label}"`);
    if (i < 0 || i < last) return false;
    last = i;
  }
  const audience = ["Untuk Umum", "Untuk Murid", "Untuk Guru"];
  last = -1;
  for (const label of audience) {
    const i = nav.indexOf(`label: "${label}"`);
    if (i < 0 || i < last) return false;
    last = i;
  }
  const topLevelCount = (nav.match(/const navLinks = \[/g) || []).length;
  return topLevelCount === 1 &&
    nav.includes("Untuk Siapa") &&
    nav.includes('href: "/#produk"') &&
    nav.includes('href: "/marketplace#toko-karya", label: "Toko Karya"') &&
    nav.includes('href: "/#untuk-umum"') &&
    nav.includes('href: "/#untuk-murid"') &&
    nav.includes('href: "/#untuk-guru"') &&
    !nav.includes('href: "/faq"') &&
    (nav.match(/href: "\/#produk"/g) || []).length >= 1;
});
test("10b. navbar logo saja, tanpa slogan/tagline kecil di bawah wordmark", () =>
  !nav.includes("BRAND_SLOGAN") &&
  !nav.includes(SLOGAN) &&
  !brand.includes("BRAND_SLOGAN") &&
  nav.includes("Logo BahasaCerdas") &&
  nav.includes("BahasaCerdas"));
test("10c. Toko Karya tetap lokal; menu Buku dan tautan Publikasi lama menuju situs penerbit", () => {
  const marketplace = read("app/marketplace/page.tsx");
  const marketplaceLayout = read("app/marketplace/layout.tsx");
  const marketplaceClient = read("app/marketplace/MarketplaceClient.tsx");
  return [nav, footer].every((menu) =>
    !menu.includes("/marketplace#publikasi") &&
    menu.includes('href: BOOK_CATALOG_URL, label: "Buku"') &&
    menu.includes("NEW_TAB_LINK_PROPS") &&
    menu.includes('href: "/marketplace#toko-karya", label: "Toko Karya"')
  ) &&
    BOOK_CATALOG_URL === "https://publikasi.bahasacerdas.com/" &&
    !marketplace.includes("PublisherPublications") &&
    marketplace.includes('id="toko-karya"') &&
    marketplaceLayout.includes('title: "Toko Karya"') &&
    marketplaceClient.includes('window.location.hash === "#publikasi"') &&
    marketplaceClient.includes('window.location.replace("https://publikasi.bahasacerdas.com/")');
});
test("11. FAQ dan Tentang tidak di navbar, ada di footer", () =>
  !nav.includes('href: "/faq"') &&
  !nav.includes('href: "/tentang"') &&
  footer.includes('href: "/faq"') &&
  footer.includes('href: "/tentang"'));
test("12. tombol Masuk dan Mulai Gratis tetap di navbar", () =>
  nav.includes("Masuk") && nav.includes("Mulai Gratis"));
test("12b. navbar memuat Unduh Aplikasi di desktop dan menu HP", () =>
  nav.includes("UnduhAplikasiNav") &&
  nav.includes('tampilan="bilah"') &&
  nav.includes('tampilan="menu"') &&
  read("components/public/UnduhAplikasiNav.tsx").includes("Unduh Aplikasi"));
test("13. pengguna UMUM diarahkan ke /umum, bukan dasbor guru", () =>
  nav.includes('role === "UMUM"') && nav.includes('return "/umum"'));

console.log("\n── Pendaftaran ──");
test("14. ?role= preselect UI saja (parser terpisah dari role-intent)", () =>
  register.includes("parseRegisterRoleParam") &&
  register.includes("setRole(pre)") &&
  !register.includes('verifyRoleIntent(new URLSearchParams'));
test("15. parser hanya menerima umum/murid/guru", () =>
  parseRegisterRoleParam("umum") === "UMUM" &&
  parseRegisterRoleParam("MURID") === "MURID" &&
  parseRegisterRoleParam("guru") === "GURU" &&
  parseRegisterRoleParam("admin") === null &&
  parseRegisterRoleParam("investor") === null &&
  parseRegisterRoleParam("") === null);
test("16. kartu peran berurutan Umum, Murid, Guru", () => {
  const u = register.indexOf('key: "UMUM"');
  const m = register.indexOf('key: "MURID"');
  const g = register.indexOf('key: "GURU"');
  return u >= 0 && m > u && g > m;
});
test("17. Google OAuth tetap lewat role-intent, bukan query param", () =>
  register.includes("/api/auth/role-intent") &&
  register.includes("handleGoogleRegister"));

console.log("\n── Metadata & CTA akhir ──");
test("18. metadata SEO menyebut umum, murid, dan guru", () =>
  page.includes("masyarakat umum, murid, dan guru") &&
  !page.includes("untuk guru dan murid. Belajar, berlatih"));
test("19. jalur konversi tidak mencampur latihan, katalog, dan kemitraan", () =>
  home.includes("Coba latihan gratis") && home.includes("Lihat katalog buku") &&
  home.includes("Hubungi tim kemitraan") && home.includes("mailto:${COMPANY.email}"));
test("20. wording lama 'Untuk Mahasiswa, Umum & Investor' tidak muncul di UI landing/register/nav", () => {
  const files = [
    "app/page.tsx",
    "components/landing/DuniaAksiHome.tsx",
    "components/public/PageNavbar.tsx",
    "components/public/PageFooter.tsx",
    "app/(auth)/register/page.tsx",
  ];
  return files.every((f) => !read(f).includes("Untuk Mahasiswa, Umum & Investor"));
});


console.log("\n── Tentang, legalitas, dan copy publik ──");
const tentangPage = read("app/tentang/page.tsx");
const aboutHero = read("components/tentang/AboutHero.tsx");
const aboutTeam = read("components/tentang/AboutTeam.tsx");
const aboutLegal = read("components/tentang/AboutLegal.tsx");
const aboutBridge = read("components/landing/AboutBridge.tsx");
const aboutJourney = read("components/tentang/AboutJourney.tsx");
const privacy = read("app/kebijakan-privasi/page.tsx");
const terms = read("app/syarat-ketentuan/page.tsx");
const llms = read("public/llms.txt");
const publicFiles = [
  "app/tentang/page.tsx",
  "components/tentang/AboutHero.tsx",
  "components/tentang/AboutTeam.tsx",
  "components/tentang/AboutLegal.tsx",
  "components/tentang/AboutJourney.tsx",
  "components/landing/AboutBridge.tsx",
  "components/public/PageFooter.tsx",
  "app/kebijakan-privasi/page.tsx",
  "app/syarat-ketentuan/page.tsx",
  "public/llms.txt",
  "lib/json-ld.ts",
  "app/layout.tsx",
  "app/artikel/page.tsx",
];
test("21. hero Tentang: 'Dikembangkan oleh PT Bahasa Cerdas Indonesia.'", () =>
  aboutHero.includes("Dikembangkan oleh PT Bahasa Cerdas Indonesia."));
test("22. legalitas tetap section di /tentang, bukan halaman baru", () =>
  tentangPage.includes("AboutLegal") &&
  aboutLegal.includes('id="legalitas"') &&
  !existsSync(join(ROOT, "app/legalitas/page.tsx")));
test("23. legalitas ringkas: PT, alamat CFX, NIB, kontak, hak cipta; tanpa akta/SK/KBLI/pengurus", () =>
  aboutLegal.includes("BahasaCerdas dikelola oleh PT Bahasa Cerdas Indonesia") &&
  aboutLegal.includes("CFX Tower, Jl. Gatot Subroto Kav. 35-36, Kuningan Timur, Setiabudi, Jakarta Selatan 12950") &&
  aboutLegal.includes("NIB 0911260094193") &&
  !aboutLegal.includes("tanggal 9 November 2026") &&
  !aboutLegal.includes("usaha mikro") &&
  !aboutLegal.includes("Akta Pendirian") &&
  !aboutLegal.includes("Siti Aminah") &&
  !aboutLegal.includes("AHU-0089503") &&
  !aboutLegal.includes("KBLI") &&
  !aboutLegal.includes("85610") &&
  !aboutLegal.includes("Direktur") &&
  !aboutLegal.includes("Komisaris") &&
  aboutLegal.includes("halo@bahasacerdas.com") &&
  aboutLegal.includes("Pemegang Hak Cipta: PT Bahasa Cerdas Indonesia") &&
  aboutLegal.includes("001326318") &&
  aboutLegal.includes("EC002026106361") &&
  !aboutLegal.includes("NPWP") &&
  !aboutLegal.includes("PSE"));
test("24. tim inti + dewan penasihat terpisah, tanpa jabatan pengurus di kartu tim", () => {
  const coreBlock = aboutTeam.slice(aboutTeam.indexOf("const coreTeam"), aboutTeam.indexOf("const advisors"));
  const advisorBlock = aboutTeam.slice(aboutTeam.indexOf("const advisors"), aboutTeam.indexOf("function Avatar"));
  const core = [
    "Dominikus Wahyu Heru Cahyadi",
    "Alexander Suryanta",
    "Sugeng Riyanto",
    "Soleh Ahmad Nugraha",
  ];
  let last = -1;
  for (const name of core) {
    const i = coreBlock.indexOf(name);
    if (i < 0 || i < last) return false;
    last = i;
  }
  const melany = advisorBlock.indexOf("Melany Kusumawati");
  const widhar = advisorBlock.indexOf('"B. Widharyanto"');
  return coreBlock.includes('role: "Direktur Utama (Chief Executive Officer)"') &&
    !coreBlock.includes("Direktur:") &&
    coreBlock.includes('role: "Direktur Pembelajaran (Chief Learning Officer)"') &&
    !coreBlock.includes("Komisaris") &&
    coreBlock.includes('role: "Direktur Teknologi (Chief Technology Officer)"') &&
    coreBlock.includes('role: "Direktur Bisnis (Chief Business Officer)"') &&
    !coreBlock.includes("Co-Founder & CTO") &&
    !coreBlock.includes("Co-Founder & CBO") &&
    !coreBlock.includes("Head of Content") &&
    aboutTeam.includes('id="advisor"') &&
    melany >= 0 && widhar > melany &&
    advisorBlock.includes('role: "Advisor"') &&
    !advisorBlock.includes("Dewan Penasihat") &&
    !advisorBlock.includes("Validator Akademik") &&
    !advisorBlock.includes("Komisaris") &&
    !aboutTeam.includes("Komisaris") &&
    !aboutTeam.includes("Validator Akademik") &&
    !aboutTeam.includes("Dewan Penasihat") &&
    !aboutLegal.includes("Komisaris") &&
    !aboutLegal.includes("Direktur") &&
    aboutBridge.includes('role: "Advisor"') &&
    !aboutBridge.includes("Komisaris") &&
    !aboutBridge.includes("Validator Akademik") &&
    !aboutBridge.includes("Dewan Penasihat") &&
    !aboutTeam.includes("Washadi");
});
test("24b. JSON-LD memakai gelar publik final, tanpa Head of Content atau Co-Founder pada CTO/CBO", () => {
  const jsonLd = read("lib/json-ld.ts");
  const layout = read("app/layout.tsx");
  return jsonLd.includes("publicPeopleLd") &&
    tentangPage.includes("publicPeopleLd") &&
    layout.includes("publicPeopleLd") &&
    jsonLd.includes("jobTitle:") && jsonLd.includes("person.roleLabel") &&
    !jsonLd.includes("Head of Content") &&
    !tentangPage.includes("Head of Content") &&
    !layout.includes("Komisaris");
});
test("25. footer copyright PT, tautan Tim ke /tentang#tim", () =>
  footer.includes("{COMPANY.legalName}") &&
  read("lib/company.ts").includes('legalName: "PT Bahasa Cerdas Indonesia"') &&
  footer.includes('href: "/tentang#tim"'));
test("26. privasi, syarat, JSON-LD, dan llms.txt memakai PT (bukan CV lama)", () =>
  privacy.includes("PT Bahasa Cerdas Indonesia") &&
  terms.includes("dikelola oleh") &&
  terms.includes("PT Bahasa Cerdas Indonesia") &&
  terms.includes("beralamat di CFX Tower, Jl. Gatot Subroto Kav. 35-36, Kuningan Timur, Setiabudi, Jakarta Selatan 12950") &&
  llms.includes("PT Bahasa Cerdas Indonesia") &&
  llms.includes("0911260094193") &&
  tentangPage.includes('name: "PT Bahasa Cerdas Indonesia"') &&
  tentangPage.includes('identifier: "0911260094193"') &&
  aboutJourney.includes("November 2026: PT Bahasa Cerdas Indonesia resmi berdiri"));
test("27. copy publik tidak memuat Washadi, CV Obah Mamah, Teras Kata, atau NIB lama", () =>
  publicFiles.every((f) => {
    const src = read(f);
    return !src.includes("Washadi") &&
      !src.includes("Obah Mamah") &&
      !src.includes("Teras Kata") &&
      !src.includes("1217000151443");
  }) && !aboutBridge.includes("Washadi"));
test("28. copy publik tidak memuat akta, notaris, SK AHU, KBLI, usaha mikro, atau jabatan pengurus", () =>
  publicFiles.every((f) => {
    const src = read(f);
    return !src.includes("Akta Pendirian") &&
      !src.includes("Siti Aminah") &&
      !src.includes("AHU-0089503") &&
      !src.includes("usaha mikro") &&
      !src.includes("KBLI") &&
      !src.includes("Direktur:") &&
      !src.includes("Komisaris") &&
      !src.includes("PSE");
  }));


console.log("\n── QA landing modern & konsisten dasbor BC ──");
const company = read("lib/company.ts");
const layoutUi = read("app/layout.tsx");
const orgLd = read("lib/json-ld.ts");
const ogImage = read("app/opengraph-image.tsx");
test("FAQ: elemen native dan data terstruktur berasal dari daftar yang sama", () =>
  home.includes("<summary>{q}</summary>") && home.includes("faqs.map") &&
  page.includes("faqPageLd(homeFaqs)") && page.includes("faqs={homeFaqs}"));
test("Data PT pada metadata dan JSON-LD berasal dari COMPANY", () =>
  company.includes("streetAddress") &&
  layoutUi.includes("COMPANY.legalName") &&
  layoutUi.includes("COMPANY.nib") &&
  orgLd.includes("COMPANY.nib") &&
  footer.includes("COMPANY.address"));
test("OG image tersedia tanpa fetch font atau gambar eksternal", () =>
  ogImage.includes("ImageResponse") &&
  ogImage.includes("1200") && ogImage.includes("630") &&
  !ogImage.includes("fetch("));
test("Lima anchor lama tetap bisa dipakai, tanpa perlu membuka panel", () =>
  ["produk", "ekosistem", "bigt", "artikel"].every((id) => home.includes(`id="${id}"`)) &&
  home.includes('id={`untuk-${role.id}`}'));
test("Profil sosial: footer dan metadata memakai konfigurasi yang sama", () =>
  company.includes("social:") &&
  footer.includes("COMPANY.social.instagram") &&
  footer.includes("COMPANY.social.youtube") &&
  layoutUi.includes("COMPANY.social.instagram") &&
  orgLd.includes("COMPANY.social.youtube"));
test("SEO: tidak mengiklankan /search yang belum memiliki halaman", () =>
  !layoutUi.includes('"SearchAction"') &&
  !orgLd.includes('"SearchAction"'));
test("Landing ringkas: pesan perjalanan belajar tidak berulang", () =>
  page.includes("<DuniaAksiEcosystemSection />") &&
  !page.includes("<LearningLoopSection />"));

test("Footer publik punya latar navy yang terdefinisi secara global (bukan token scoped UMUM)", () =>
  footer.includes('bg-[#111827] text-white/80') &&
  footer.includes('backgroundColor: "var(--bc-guru-header-night, #111827)"') &&
  !footer.includes("bg-bc-navy") &&
  read("app/theme/tokens.css").includes("--bc-guru-header-night:"));

console.log(`\nHasil: ${passed} lulus, ${failed} gagal\n`);
if (failed > 0) process.exit(1);
