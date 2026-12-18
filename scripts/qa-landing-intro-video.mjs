import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const origin = new URL(process.env.QA_BASE || "http://127.0.0.1:3100");
assert.equal(origin.hostname, "127.0.0.1", "Local QA fixtures only");
const asset = "/brand/dunia-aksi/pengenalan-v4.mp4";
const out = process.env.QA_OUT || "qa-output/landing-intro-video";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

try {
  for (const [width, height, isMobile] of [[360, 780, true], [1440, 900, false]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: isMobile, isMobile, serviceWorkers: "block" });
    const page = await context.newPage();
    await context.route((url) => url.origin !== origin.origin, (route) => route.abort());
    const requests = [];
    page.on("request", (req) => requests.push(req.url()));
    await page.route("**/api/user/me", (route) => route.fulfill({ status: 401, json: {} }));
    await page.goto(origin.href, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Berawal dari satu kata." }).waitFor();
    const details = page.locator("#video-pengenalan");
    const summary = details.locator(":scope > summary");
    const player = details.locator("video");
    const button = details.getByRole("button", { name: "Putar video pengenalan BahasaCerdas, 27 detik" });

    const noMediaYet = () => !requests.some((url) => url.endsWith(asset));
    assert.equal(await player.getAttribute("src"), null);
    assert.equal(noMediaYet(), true, "Initial visit must not request the video");
    assert.equal(await player.getAttribute("preload"), "none");

    await (isMobile ? summary.tap() : summary.click());
    await button.waitFor();
    assert.equal(await player.getAttribute("src"), null);
    assert.equal(noMediaYet(), true, "Opening the section must still not request the video");
    assert.equal(await details.locator("iframe").count(), 0);
    await button.focus();
    assert.equal(await button.evaluate((el) => el === document.activeElement), true);

    const mediaResponse = page.waitForResponse((r) => r.url().endsWith(asset) && [200, 206].includes(r.status()));
    await (isMobile ? button.tap() : button.press("Enter"));
    const response = await mediaResponse;
    assert.match(response.headers()["content-type"], /^video\/mp4\b/);
    await player.waitFor({ state: "visible" });
    await page.waitForFunction(() => {
      const v = document.querySelector("#video-pengenalan video");
      return v instanceof HTMLVideoElement && v.readyState >= 2 && v.currentTime > .15 && v.videoWidth === 1280;
    }, null, { timeout: 20000 });
    assert.equal(await player.evaluate((v) => v.controls && v.playsInline && !v.muted), true);
    assert.ok((await player.evaluate((v) => v.duration)) > 26.9);
    await page.screenshot({ path: out + `/intro-${width}.png` });
    if (isMobile) {
      const fits = await player.evaluate((v) => v.getBoundingClientRect().width <= window.innerWidth);
      assert.equal(fits, true);
    }
    await (isMobile ? summary.tap() : summary.click());
    await page.waitForFunction(() => document.querySelector("#video-pengenalan video").paused);
    assert.equal(await details.evaluate((el) => el.open), false);
    await (isMobile ? summary.tap() : summary.click());
    assert.equal(await player.evaluate((v) => v.paused), true, "Reopening does not auto-resume");
    assert.equal(requests.some((url) => /youtube\.com/.test(url)), false);
    console.log(`PASS ${width}px: no initial media request, deliberate Play, native controls, audio enabled, pause on close.`);
    await context.close();
  }
} finally {
  await browser.close();
}
