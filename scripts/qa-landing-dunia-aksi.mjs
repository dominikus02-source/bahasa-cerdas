import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const origin = new URL(process.env.QA_BASE || "http://127.0.0.1:3100");
assert.equal(origin.hostname, "127.0.0.1", "Local QA only");
assert.equal(origin.protocol, "http:");
const out = process.env.QA_OUT || "qa-output/landing-dunia-aksi";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const targets = ["/arena", "/main-bersama", "/artikel", "#buku", "/aku-sastrawan", "/murid/karya",
  "/marketplace#toko-karya", "/jumpa", "/arena/simulasi", "/arena/jalur-cerdas", "/ai-bc", "/guru/komunitas"];
const anchors = ["produk", "ekosistem", "bigt", "artikel", "untuk-umum", "untuk-murid", "untuk-guru"];
const heading = { name: "Berawal dari satu kata." };
const cases = [[320, 704], [360, 780], [430, 860], [768, 1024], [844, 390], [1440, 900]];
const posts = [];

async function makeContext(options) {
  const context = await browser.newContext({ serviceWorkers: "block", ...options });
  await context.route((url) => url.origin !== origin.origin, (route) => route.abort());
  return context;
}

try {
  for (const [width, height] of cases) {
    const viewport = { width, height };
    const context = await makeContext({ viewport, isMobile: width < 500, hasTouch: width < 880, reducedMotion: "reduce" });
    const page = await context.newPage();
    let sessionCalls = 0;
    const foreignBeforePlay = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.hostname.endsWith("youtube.com")) foreignBeforePlay.push(url.hostname);
      // Dev-mode React eval diagnostics are telemetry, not a signup or a write.
      const diagnostic = url.origin === origin.origin &&
        ["/api/csp-report", "/__nextjs_original-stack-frames"].includes(url.pathname);
      if (!diagnostic && !["GET", "HEAD", "OPTIONS"].includes(request.method())) posts.push(request.url());
    });
    await page.route("**/api/user/me", (route) => {
      sessionCalls++;
      return route.fulfill({ status: width === 320 ? 503 : 200, json: { user: null } });
    });
    const response = await page.goto(origin.href);
    assert.equal(response.status(), 200);
    await page.getByRole("heading", heading).waitFor();
    const main = page.getByRole("main");
    for (const target of targets) assert.ok(await main.locator(`a[href="${target}"]`).first().isVisible(), target);
    for (const id of anchors) assert.equal(await page.locator(`[id="${id}"]`).count(), 1, id);
    for (const role of ["umum", "murid", "guru"]) {
      assert.ok(await main.locator(`a[href="/register?role=${role}"]`).isVisible(), role);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width} overflow`);
    assert.equal(await page.evaluate(() => new Set([...document.querySelectorAll("[data-footer-social] a")].map((a) => a.getBoundingClientRect().top)).size), 1);
    await page.waitForFunction(() => {
      const art = document.querySelector('img[fetchpriority="high"]');
      return art instanceof HTMLImageElement && art.currentSrc.includes("hero-tarikan-kata") && art.naturalWidth > 0;
    });
    const summary = page.locator("summary").filter({ hasText: "Apa itu BahasaCerdas?" });
    await summary.focus();
    await summary.press("Enter");
    assert.ok(await summary.locator("..").evaluate((details) => details.open));
    await summary.press("Enter");
    assert.ok(await summary.locator("..").evaluate((details) => !details.open));
    assert.equal(sessionCalls, 1);
    assert.deepEqual(foreignBeforePlay, []);
    assert.equal(await page.locator("iframe").count(), 0);
    assert.ok(await page.getByRole("link", { name: "Hubungi tim kemitraan" }).getAttribute("href").then((href) => href.startsWith("mailto:halo@bahasacerdas.com?")));
    assert.ok(await page.getByRole("link", { name: "Lihat katalog buku" }).getAttribute("href").then((href) => href === "https://publikasi.bahasacerdas.com/"));
    if (width === 360 || width === 1440) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: out + `/beranda-${width}.png`, fullPage: true });
    }
    if (width === 360) {
      const open = page.getByRole("button", { name: /buka menu|menu navigasi/i });
      await page.getByRole("link", { name: "Masuk", exact: true }).filter({ visible: true }).first().waitFor();
      if (await open.isVisible()) {
        await open.click();
        await page.getByRole("dialog", { name: "Menu navigasi" }).waitFor();
        await page.getByRole("button", { name: "Tutup menu navigasi" }).click();
      }
      await page.getByRole("link", { name: "Coba latihan gratis" }).click();
      await page.getByRole("heading", { name: "Belajar dulu" }).waitFor();
      assert.equal(await page.getByRole("complementary", { name: "Pengingat konfirmasi email" }).count(), 0);
      await page.getByRole("button", { name: "Setiap pagi, Lia membaca buku.", exact: true }).click();
      await page.getByText("Benar!", { exact: true }).waitFor();
    }
    await context.close();
    console.log(`PASS: ${width}×${height}, anchors, destinations, footer, keyboard, one session request`);
  }

  for (const [role, path] of Object.entries({ GURU: "/guru/beranda", MURID: "/murid/beranda", UMUM: "/umum", ADMIN: "/admin" })) {
    const context = await makeContext({});
    const page = await context.newPage();
    await page.route("**/api/user/me", (route) => route.fulfill({ json: { user: { id: "local-fixture", role, fullName: "Pengguna QA" } } }));
    await page.route((url) => url.pathname === path, (route) => route.fulfill({ status: 200, body: "Tujuan QA" }));
    await page.goto(origin.href, { waitUntil: "domcontentloaded" });
    await page.waitForURL(new URL(path, origin).href);
    await context.close();
    console.log(`PASS: ${role} → ${path} (local session fixture)`);
  }
  assert.deepEqual(posts, [], "No writes from public home or guest practice");
} finally {
  await browser.close();
}
