/**
 * Halaman /aplikasi: rute baru, /unduh Arena tetap, tautan JUMPA + footer,
 * fallback env, dan teks Indonesia.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { bacaUrlUnduhanPublik } from "../lib/aplikasi/unduh-url";
import {
  JUMPA_APK_URL,
  JUMPA_LATEST_URL,
  JUMPA_WEB_URL,
  PESAN_IZIN_ANDROID,
  bacaVersiRilis,
  deteksiPerangkatUnduh,
} from "../lib/aplikasi/unduh-jumpa";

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

const nav = readFileSync("components/public/PageNavbar.tsx", "utf8");
const unduhNav = readFileSync("components/public/UnduhAplikasiNav.tsx", "utf8");
const versiRoute = readFileSync("app/api/aplikasi/versi-jumpa/route.ts", "utf8");

check(nav.includes("UnduhAplikasiNav"), "navbar publik memuat unduhan aplikasi");
check(nav.includes('tampilan="bilah"') && nav.includes('tampilan="menu"'), "unduh ada di bilah desktop dan menu HP");
check(unduhNav.includes("Unduh Aplikasi"), "label Unduh Aplikasi");
check(unduhNav.includes("Download"), "ikon unduh lucide");
check(unduhNav.includes("JUMPA_APK_URL") && unduhNav.includes("download="), "tautan APK memakai atribut download");
check(!unduhNav.includes("fetch(JUMPA_APK_URL"), "APK tidak diunduh lewat fetch");
check(unduhNav.includes("PESAN_IZIN_ANDROID"), "navbar memakai kalimat izin instal Android");
check(
  readFileSync("lib/aplikasi/unduh-jumpa.ts", "utf8").includes(PESAN_IZIN_ANDROID),
  "ada kalimat izin instal Android",
);
check(unduhNav.includes("Aplikasi iPhone segera hadir"), "iPhone dijelaskan segera hadir");
check(nav.includes("UnduhAplikasiLembar"), "lembar unduh tetap terpasang di navbar");
check(unduhNav.includes("Buka JUMPA di browser"), "ada tombol JUMPA di browser");
check(unduhNav.includes("qrcode"), "desktop memakai pustaka QR repo");
check(unduhNav.includes("/api/aplikasi/versi-jumpa"), "versi dibaca lewat rute sendiri");
check(!unduhNav.includes("versionCode") && !versiRoute.includes("versionCode"), "nomor bangun tidak ditampilkan");
check(versiRoute.includes("JUMPA_LATEST_URL") && versiRoute.includes("bacaVersiRilis"), "rute versi membaca latest.json");
check(JUMPA_APK_URL === "https://unduh.bahasacerdas.com/jumpa/JUMPA.apk", "URL APK stabil");
check(JUMPA_LATEST_URL === "https://unduh.bahasacerdas.com/jumpa/latest.json", "URL versi stabil");
check(JUMPA_WEB_URL === "https://www.bahasacerdas.com/jumpa", "URL JUMPA web");

check(deteksiPerangkatUnduh("Mozilla/5.0 (Linux; Android 14)") === "android", "Android terdeteksi");
check(deteksiPerangkatUnduh("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)") === "ios", "iPhone terdeteksi");
check(deteksiPerangkatUnduh("Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)") === "ios", "iPad terdeteksi");
check(deteksiPerangkatUnduh("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", { platform: "MacIntel", maxTouchPoints: 5 }) === "ios", "iPadOS terdeteksi");
check(deteksiPerangkatUnduh("Mozilla/5.0 (Windows NT 10.0; Win64; x64)") === "lainnya", "desktop bukan Android/iOS");

check(bacaVersiRilis({ versionName: "1.0.3", versionCode: 2009 }) === "1.0.3", "hanya versionName yang dipakai");
check(bacaVersiRilis({ versionCode: 2009 }) === null, "tanpa versionName → null");
check(bacaVersiRilis({ versionName: "beta" }) === null, "versi tidak sah ditolak");
check(bacaVersiRilis(null) === null, "data kosong → null");

console.log(`\nPASS ${passed} pemeriksaan halaman aplikasi`);
