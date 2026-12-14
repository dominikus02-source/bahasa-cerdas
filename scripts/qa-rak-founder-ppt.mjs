import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

const origin = new URL(process.env.QA_BASE ?? "http://127.0.0.1:3100");
if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("Local QA only.");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
try {
  const context = await browser.newContext({
    ...devices["Pixel 7"], viewport: { width: 320, height: 740 }, serviceWorkers: "block", bypassCSP: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const requests = [];
  await page.route("**/api/rak-founder/TERANG-KATA-4-KK/ppt/*", route => {
    const url = new URL(route.request().url());
    requests.push(url.pathname.split("/").at(-1) + url.search);
    if (url.pathname.endsWith("01.2") && !url.searchParams.has("ulang")) return route.fulfill({ status: 503 });
    return route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><text x="4" y="20">QA</text></svg>' });
  });
  await page.goto(new URL("/qa-fixture/frame?view=guru-founder&content=rak-ppt&font=130", origin).href);
  const reader = page.getByRole("region", { name: "Pembaca PPT" });
  const prev = reader.getByRole("button", { name: "Slide sebelumnya" });
  const next = reader.getByRole("button", { name: "Slide berikutnya" });
  const rendered = async n => {
    const img = reader.getByRole("img", { name: `PPT QA (data palsu), slide ${n} dari 3` });
    await img.waitFor();
    await page.waitForFunction(() => document.querySelector('section[aria-label="Pembaca PPT"] img')?.naturalWidth > 0);
  };
  await rendered(1);
  assert(await prev.isDisabled());
  await next.tap();
  await reader.getByRole("alert").waitFor();
  await reader.getByRole("button", { name: "Coba lagi" }).tap();
  await rendered(2);
  await next.tap();
  await rendered(3);
  assert(await next.isDisabled());
  await prev.tap();
  await reader.getByRole("alert").waitFor();
  await prev.press("ArrowLeft");
  await rendered(1);
  assert(requests.includes("01.2?ulang=1"));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log("PASS: founder PPT UI 320px with 130% font, touch controls, boundaries, retry and keyboard");
} finally { await browser.close(); }
