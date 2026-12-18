/**
 * LOGIN 3.0 — Modern Unified Login (test suite).
 *
 * Memverifikasi visual baru + preservasi logic auth existing (statik).
 * Run: npx tsx scripts/test-login-ux.ts
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..");
const read = (p: string) => {
  try {
    return readFileSync(join(ROOT, p), "utf8");
  } catch {
    return "";
  }
};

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

console.log("\n════════════════════════════════════════════");
console.log("  LOGIN 3.0 — Modern Unified Login (Guru + Murid)");
console.log("════════════════════════════════════════════\n");

const page = read("app/(auth)/login/page.tsx");

console.log("── Struktur & brand ──");
test("1. login route exists", () => page.length > 0);
test("2. logo BC 2026 dari registry (bukan hardcode lama)", () =>
  page.includes('from "@/lib/brand"') &&
  page.includes("BRAND_ICON_DARK") &&
  !page.includes("BC-logo.png"));
test("3. judul khas dan ilustrasi baru khusus login", () =>
  page.includes("Satu pintu, seribu kemampuan") && page.includes('aria-label="Pintu Kata"'));
test("4. judul login fokus pada tugas dan sapaan Arena tetap", () =>
  page.includes("Selamat datang!") && page.includes("Selamat datang kembali!"));
test("5. label tindakan tidak berulang", () =>
  page.includes("Lanjutkan dengan Google") && page.includes("atau dengan email") &&
  !page.includes("Masuk Sekarang") && !page.includes("Masuk ke BahasaCerdas untuk"));
test("6. ilustrasi dekoratif tanpa gerak atau aset landing", () =>
  page.includes('aria-hidden="true" data-bc-login-art') &&
  !page.includes("sapaan-halo.svg") &&
  !read("app/(auth)/login/login.module.css").includes("animation"));
test("7. aset lokal terpisah dan ringan untuk HP dan desktop", () => {
  const css = read("app/(auth)/login/login.module.css");
  const mobile = "public/brand/login/pintu-kata-192.webp";
  const desktop = "public/brand/login/pintu-kata-832.webp";
  return css.includes("@media (min-width: 768px)") &&
    css.indexOf(mobile.slice(6)) < css.indexOf("@media") &&
    css.indexOf(desktop.slice(6)) > css.indexOf("@media") &&
    read(mobile).length < 12000 && read(desktop).length < 60000;
});
test("8. tidak ada klaim keamanan atau promosi berulang", () =>
  !page.includes("standar keamanan terbaik") && !page.includes("valueCards"));
test("9. tautan latihan tanpa akun memakai resolver yang ada", () =>
  page.includes("href={guestLearningHref(next, isMobileApp)}"));

console.log("\n── Form & CTA ──");
test("10. kolom masuk menerima email, bukan username", () =>
  page.includes('type="email"') && page.includes('aria-describedby="login-email-help"') && !page.includes("Email atau Username"));
test("11. password field ada (label + show/hide)", () =>
  page.includes("Kata Sandi") && page.includes("showPassword") && page.includes("Masukkan kata sandi"));
test("12. tidak menjanjikan pengaturan sesi yang tidak diterapkan", () => !page.includes("Ingat saya"));
test("13. forgot-password ada (route existing dipertahankan)", () =>
  page.includes("Lupa kata sandi?") && page.includes("/api/auth/forgot-password"));
test("14. CTA utama ringkas", () => page.includes(' : "Masuk"'));
test("15. OAuth Google preserved (provider existing)", () =>
  page.includes("signInWithOAuth") && page.includes('provider: "google"'));
test("16. register route preserved for web and Arena scope", () =>
  page.includes('const registerHref = isArenaEntry ? "/arena/register" : "/register"') &&
  page.includes("href={registerWithNext}") && page.includes(": registerHref;") && page.includes("Belum punya akun?") && /\bDaftar\s+<\/Link>/.test(page));

console.log("\n── Preservasi logic auth ──");
test("17. password login memakai Supabase browser client (IP pengguna, bukan egress Vercel)", () =>
  page.includes("loginWithBrowserPassword") &&
  read("lib/auth/browser-password-login.ts").includes("signInWithPassword"));
test("18. role redirect existing dipertahankan", () =>
  page.includes("isFounder") &&
  (page.includes("resolvePostAuthDestination") ||
    (page.includes("MURID") && page.includes("/arena"))));
test("19. DB user sync handled server-side", () =>
  read("lib/auth/browser-password-login.ts").includes("/api/user/me?fresh=1"));
test("20. error handling dipertahankan", () =>
  page.includes('Alert tone="danger"') && read("lib/auth/browser-password-login.ts").includes("invalid_credentials"));

console.log("\n── Visual & aksesibilitas ──");
test("21. light mode surface putih + dark variant lengkap", () =>
  page.includes("bg-white") && page.includes("dark:bg-slate-900") && page.includes("dark:text-white"));
test("22. tidak ada horizontal overflow class (max-w narrow tidak overflow)", () =>
  !page.includes("min-w-[1200px]") && page.includes("styles.webGrid"));
test("23. layout dua kolom desktop + single column mobile", () =>
  page.includes('data-bc-login="hero"') && read("app/(auth)/login/login.module.css").includes("grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr)"));
test("24. aksesibilitas: label terhubung (htmlFor/id), aria tombol password", () =>
  page.includes('htmlFor="email"') && page.includes('htmlFor="password"') &&
  page.includes('aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}'));
test("25. tombol ≥44px (h-12) + focus visible", () =>
  page.includes("h-12 w-full") && page.includes('variant="bc"'));
test("26. tidak ada referensi logo lama (BC-logo/red brand)", () =>
  !page.includes("BC-logo.png") && !page.includes("from-red-600"));
test("27. wordmark lokal dan ringan", () =>
  page.includes('src="/brand/login/wordmark.webp"') &&
  read("public/brand/login/wordmark.webp").length < 13000);
test("28. hook merek dan panel APK dipertahankan", () =>
  page.includes('data-bc-login="brand"') && page.includes('data-bc-login="back"') &&
  page.includes('data-bc-login="panel"'));
test("29. dekorasi tidak membuat form kedua", () =>
  page.split("<form ").length === 2 && page.includes("<aside"));

console.log("\n── Satu sumber login + kompatibilitas aplikasi ──");
test("30. page mengenali konteks /arena/login tanpa komponen UI terpisah", () =>
  page.includes('const isArenaEntry = pathname === "/arena/login"') &&
  page.includes('from "next/navigation"'));
test("31. sesi murid dari Arena kembali ke /arena dan pengguna non-murid ditolak di gerbang Arena", () =>
  page.includes('next || (isArenaEntry && !isUmumAccount ? "/arena" : "")') &&
  page.includes('isArenaEntry && result.user.role !== "MURID"'));
test("32. Google OAuth menggunakan callback bersama dan mempertahankan tujuan Arena", () =>
  page.includes("/api/auth/callback") &&
  page.includes('const authNext = next || (isArenaEntry ? "/arena" : "")'));
test("33. /arena/login hanya menggunakan komponen login kanonis", () =>
  read("app/arena/login/page.tsx").includes('@/app/(auth)/login/page') &&
  !read("app/arena/login/page.tsx").includes('@/app/auth/arena-login/page'));
test("34. rute login Arena lama mengalihkan ke rute bersama, bukan merender formulir kedua", () =>
  read("app/auth/arena-login/page.tsx").includes("redirect(`/arena/login?") &&
  !read("app/auth/arena-login/page.tsx").includes("useState"));
test("35. pendaftaran service worker dan panduan pemasangan APK tetap tersedia", () =>
  page.includes('{isArenaEntry && <SwRegister />}') &&
  page.includes('guideOpen && <InstallGuide'));
test("36. rute pendaftaran dan pengalihan tujuan web tidak mengubah resolver role yang sudah ada", () =>
  page.includes("resolvePostAuthDestinationForUser") &&
  page.includes('const registerHref = isArenaEntry ? "/arena/register" : "/register"'));

/* ── Summary ── */
console.log("\n════════════════════════════════════════════");
console.log(`  Results: ${passed} passed, ${failed} failed`);
console.log("════════════════════════════════════════════\n");
if (failed > 0) process.exit(1);
