import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const origin = new URL(process.env.QA_BASE || "http://127.0.0.1:3100");
assert.equal(origin.hostname, "127.0.0.1", "Local QA only");
assert.equal(origin.protocol, "http:");
const out = process.env.QA_OUT || "qa-output/landing-dunia-aksi";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const catalog = "https://publikasi.bahasacerdas.com/";
const bigt = "https://www.bahasacerdas.site/";
const targets = ["/arena", "/main-bersama", "/artikel", catalog, "/aku-sastrawan", "/murid/karya",
  "/marketplace#toko-karya", "/jumpa", bigt, "/arena/jalur-cerdas", "/ai-bc", "/guru/komunitas"];
const anchors = ["produk", "ekosistem", "bigt", "buku", "artikel", "untuk-umum", "untuk-murid", "untuk-guru"];
const heading = { name: "Berawal dari satu kata." };
const cases = [[320, 704], [360, 780], [430, 860], [768, 1024], [844, 390], [1440, 900]];
const posts = [];

async function linkStyle(locator) {
  return locator.evaluate((link) => {
    const css = getComputedStyle(link);
    return { decoration: css.textDecorationLine, background: css.backgroundColor, transform: css.transform, outline: css.outlineStyle };
  });
}

async function checkDesktopFeedback(page) {
  const book = page.locator('main a[href="#ekosistem"]');
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await book.scrollIntoViewIfNeeded();
  const idle = await linkStyle(book);
  await book.hover();
  assert.equal((await linkStyle(book)).decoration, "none");
  assert.notEqual((await linkStyle(book)).background, idle.background, "Hover uses color, not underline");
  await page.mouse.down();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('main a[href="#ekosistem"]')).transform !== "none");
  assert.equal((await linkStyle(book)).decoration, "none");
  await page.mouse.up();
  await page.waitForURL(new URL("/#ekosistem", origin).href);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await book.hover();
  await page.mouse.down();
  assert.equal((await linkStyle(book)).transform, "none", "Reduced motion keeps the pressed link still");
  assert.notEqual((await linkStyle(book)).background, idle.background, "Reduced motion retains color feedback");
  await page.mouse.up();
  await page.keyboard.press("Tab");
  await book.focus();
  assert.equal(await book.evaluate((link) => link.matches(":focus-visible")), true);
  assert.equal((await linkStyle(book)).outline, "solid", "Keyboard focus is still visible");
  assert.equal((await linkStyle(book)).decoration, "none");
  console.log("PASS: desktop hover/press without underline, reduced motion, keyboard focus");
}

async function makeContext(options) {
  const context = await browser.newContext({ serviceWorkers: "block", ...options });
  await context.route((url) => url.origin !== origin.origin, (route) =>
    route.request().url() === catalog
      ? route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Katalog buku QA</h1>" })
      : route.abort());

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
    assert.equal(await page.getByRole("link", { name: "Lihat katalog buku" }).getAttribute("href"), catalog);
    assert.equal(await page.getByRole("link", { name: "Kunjungi BIGT" }).getAttribute("href"), bigt);
    assert.equal(await page.locator('#site-footer a[href="' + bigt + '"]').count(), 1);
    assert.doesNotMatch(await page.locator("#bigt").innerText(), /UKBI|TKA|simulasi/i);
    const catalogs = page.locator('a[href="' + catalog + '"]');
    for (const link of await catalogs.all()) {
      assert.equal(await link.getAttribute("target"), "_blank");
      assert.match(await link.getAttribute("rel"), /\bnoopener\b/);
    }
    if (width === 360 || width === 430 || width === 1440) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: out + `/beranda-${width}.png`, fullPage: true });
    }
    if (width === 1440) await checkDesktopFeedback(page);
    if (width === 360) {
      const open = page.getByRole("button", { name: /buka menu|menu navigasi/i });
      await page.getByRole("link", { name: "Masuk", exact: true }).filter({ visible: true }).first().waitFor();
      await open.tap();
      const dialog = page.getByRole("dialog", { name: "Menu navigasi" });
      const menuLink = dialog.getByRole("link", { name: "Produk", exact: true });
      await menuLink.waitFor();
      assert.equal((await linkStyle(menuLink)).decoration, "none");
      await menuLink.tap();
      await page.waitForURL(new URL("/#produk", origin).href);
      await dialog.waitFor({ state: "hidden" });
      const feature = main.locator('a[href="#ekosistem"]');
      await feature.tap();
      await page.waitForURL(new URL("/#ekosistem", origin).href);
      assert.equal((await linkStyle(feature)).decoration, "none", "Tap must not leave a sticky underline");
      const footerLink = page.locator('#site-footer a[href="/#untuk-umum"]');
      await footerLink.tap();
      await page.waitForURL(new URL("/#untuk-umum", origin).href);
      assert.equal((await linkStyle(footerLink)).decoration, "none");
      await open.tap();
      await dialog.getByRole("link", { name: "Buku", exact: true }).waitFor();
      const homepage = page.url();
      const [popup] = await Promise.all([
        page.waitForEvent("popup"),
        dialog.getByRole("link", { name: "Buku", exact: true }).tap(),
      ]);
      await popup.waitForURL(catalog);
      await popup.getByRole("heading", { name: "Katalog buku QA" }).waitFor();
      assert.equal(page.url(), homepage, "The book catalog must leave the original tab open");
      await popup.close();
      console.log("PASS: mobile menu, same-tab feature links, and book catalog in a new tab");
      await page.getByRole("link", { name: "Coba latihan gratis" }).tap();
      await page.getByRole("heading", { name: "Belajar dulu" }).waitFor();
      assert.equal(await page.getByRole("complementary", { name: "Pengingat konfirmasi email" }).count(), 0);
      await page.getByRole("button", { name: "Setiap pagi, Lia membaca buku.", exact: true }).click();
      await page.getByText("Benar!", { exact: true }).waitFor();
      const back = page.getByRole("link", { name: "Kembali ke beranda", exact: true });
      assert.equal(await back.count(), 0, "Return is shown on the result, not during the exercise");
      await page.getByRole("button", { name: "Soal berikutnya", exact: true }).tap();
      await page.getByRole("button", { name: "Teliti", exact: true }).tap();
      await page.getByRole("button", { name: "Soal berikutnya", exact: true }).tap();
      await page.getByRole("button", { name: "Rani meminjam dua buku.", exact: true }).tap();
      await page.getByRole("button", { name: "Lihat hasil latihan", exact: true }).tap();
      await page.getByText("Kamu menjawab benar 2 dari 3 soal.", { exact: true }).waitFor();
      assert.equal(await back.getAttribute("href"), "/");
      assert.equal(await page.getByRole("button", { name: "Coba lagi", exact: true }).isVisible(), true);
      await back.tap();
      await page.waitForURL(origin.href);
      await page.getByRole("heading", heading).waitFor();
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
