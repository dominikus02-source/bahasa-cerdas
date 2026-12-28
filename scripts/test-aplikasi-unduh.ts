/**
 * Halaman /aplikasi: rute baru, /unduh Arena tetap, tautan JUMPA + footer,
 * fallback env, dan teks Indonesia.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { bacaUrlUnduhanPublik } from "../lib/aplikasi/unduh-url";

let passed = 0;
function check(cond: boolean, label: string) {
  assert.equal(cond, true, label);
  passed += 1;
  console.log(`  ok  ${label}`);
}

check(existsSync("app/aplikasi/page.tsx"), "halaman /aplikasi ada");
check(existsSync("app/unduh/page.tsx"), "halaman /unduh Arena tetap ada");
check(!existsSync("app/aplikasi/unduh"), "tidak menimpa rute unduh lain");

const page = readFileSync("app/aplikasi/page.tsx", "utf8");
const proxy = readFileSync("lib/supabase/proxy.ts", "utf8");
const footer = readFileSync("components/public/PageFooter.tsx", "utf8");
const jumpa = readFileSync("components/jumpa/JumpaHome.tsx", "utf8");
const sitemap = readFileSync("app/sitemap.ts", "utf8");
const unduh = readFileSync("app/unduh/page.tsx", "utf8");

check(page.includes("JUMPA"), "JUMPA disebut sebagai aplikasi pertama");
check(page.includes("NEXT_PUBLIC_JUMPA_APK_URL") || page.includes("jumpaApkUrl"), "tombol Android membaca env APK");
check(page.includes("NEXT_PUBLIC_JUMPA_IOS_URL") || page.includes("jumpaIosUrl"), "tombol iOS membaca env iOS");
check(page.includes("Cara memasang di Android"), "ada petunjuk pasang Android");
check(page.includes("LANGKAH_ANDROID"), "tiga langkah Android");
check(page.includes('href="/jumpa"'), "ada tautan JUMPA di browser");
check(page.includes("AKU SASTRAWAN") && page.includes("KARYA") && page.includes("NARA") && page.includes("GIM"), "empat aplikasi menyusul");
check(page.includes("www.bahasacerdas.com"), "progres disebut tersinkron dengan situs");
check(page.includes("PageNavbar") && page.includes("PageFooter"), "memakai navbar dan footer publik");
check(page.includes('variant="primary"') || page.includes('variant: "primary"'), "satu tombol utama desain");
check(page.includes("Pasang aplikasi BahasaCerdas"), "judul halaman Bahasa Indonesia");

check(proxy.includes('"/aplikasi"'), "/aplikasi publik di proxy");
check(proxy.includes('"/unduh"'), "/unduh tetap publik");
check(footer.includes('href: "/aplikasi"'), "footer menaut ke /aplikasi");
check(jumpa.includes('href="/aplikasi"'), "beranda JUMPA menaut ke /aplikasi");
check(sitemap.includes("/aplikasi"), "sitemap memuat /aplikasi");
check(unduh.includes("Arena BC"), "/unduh tetap halaman Arena BC");

check(bacaUrlUnduhanPublik(undefined) === null, "env kosong → null");
check(bacaUrlUnduhanPublik("https://cdn.example/jumpa.apk") === "https://cdn.example/jumpa.apk", "https diterima");
check(bacaUrlUnduhanPublik("/unduh/jumpa.apk") === "/unduh/jumpa.apk", "path situs sendiri diterima");
check(bacaUrlUnduhanPublik("http://cdn.example/jumpa.apk") === null, "http ditolak");
check(bacaUrlUnduhanPublik("javascript:alert(1)") === null, "javascript: ditolak");
check(bacaUrlUnduhanPublik("//evil.example/x") === null, "protocol-relative ditolak");
check(bacaUrlUnduhanPublik("https://user:pass@cdn.example/a.apk") === null, "URL berpassword ditolak");

console.log(`\nPASS ${passed} pemeriksaan halaman aplikasi`);
