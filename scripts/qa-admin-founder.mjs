import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = "http://127.0.0.1:3100";
const out = "qa-output/android-visual/admin-founder";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const cases = [
  { width:320, height:720, theme:"light", books:"none", path:"/admin/executive", current:"Dasbor Founder" },
  { width:360, height:800, theme:"dark", books:"report", path:"/admin/buku-interaktif/aktivasi", current:"Aktivasi Buku" },
  { width:740, height:360, theme:"light", books:"batch", path:"/admin/buku-interaktif", current:"Batch Cetak" },
  { width:768, height:1024, theme:"dark", books:"both", path:"/admin/buku-interaktif/aktivasi", current:"Aktivasi Buku" },
  { width:1280, height:900, theme:"light", books:"both", path:"/admin/payments", current:"Pusat Keuangan" },
];

try {
  for (const c of cases) {
    const page = await browser.newPage({ serviceWorkers:"block", viewport:{ width:c.width, height:c.height } });
    const errors = [];
    let presenceRequests = 0;
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/api/**", route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/api/analytics/live") presenceRequests++;
      const json = pathname === "/api/analytics/live" ? { onlineUsers:0, onlineGuru:0, onlineMurid:0, onlineAdmin:0, onlineUmum:0, onlineLocations:[], totalKarya:0, generatedAt:"2026-12-24T00:00:00.000Z", presenceWindowSeconds:60, presenceAvailable:false } : { notifications:[], unreadCount:0 };
      return route.fulfill({ json });
    });
    const url = new URL("/qa-fixture/frame", base);
    url.search = new URLSearchParams({ view:"page", route:"/admin/executive", app:"1", theme:c.theme, books:c.books, path:c.path }).toString();
    await page.goto(url.href, { waitUntil:"domcontentloaded", timeout:120000 });
    await page.getByRole("heading", { name:"Ringkasan Founder", exact:true }).waitFor({ timeout:60000 });
    await page.locator("html[data-qa-ready='1']").waitFor({ timeout:30000 });
    assert.equal(await page.getByText("Belum diperiksa di ringkasan ini", {exact:true}).isVisible(), true);
    assert.equal(await page.getByRole("heading", {name:"Indikator utama",exact:true}).isVisible(), true);
    assert.equal(await page.getByText("Premium tercatat", {exact:true}).isVisible(), true);
    assert.equal(presenceRequests,0,"closed Live Pulse must not fetch");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth+1), true, "summary overflow");
    await page.screenshot({ path:out+"/"+c.width+"-"+c.theme+"-summary.png", fullPage:true });

    const mobile = c.width < 768;
    const trigger = page.getByRole("button", { name:"Menu", exact:true });
    if (mobile) {
      await trigger.click();
      await page.getByRole("dialog", { name:"Menu Admin" }).waitFor();
    }
    const nav = mobile ? page.getByRole("dialog").getByRole("navigation", { name:"Menu admin" }) : page.locator("aside").getByRole("navigation", {name:"Menu admin"});
    assert.equal(await nav.locator("[aria-current='page']").count(),1);
    assert.equal(await nav.getByRole("link",{name:c.current,exact:true}).getAttribute("aria-current"), "page");
    const ringkas=nav.getByRole("button",{name:"Ringkasan",exact:true});
    if (await ringkas.getAttribute("aria-expanded") !== "true") await ringkas.click();
    assert.equal(await nav.getByRole("link",{name:"BC Agent",exact:true}).getAttribute("href"), "/admin/agent");
    const content=nav.getByRole("button",{name:"Konten & Buku",exact:true});
    await content.click();
    assert.equal(await ringkas.getAttribute("aria-expanded"),"false");
    assert.equal(await nav.getByRole("link",{name:"Aktivasi Buku",exact:true}).count(),c.books==="report"||c.books==="both"?1:0);
    assert.equal(await nav.getByRole("link",{name:"Batch Cetak",exact:true}).count(),c.books==="batch"||c.books==="both"?1:0);
    await page.screenshot({ path:out+"/"+c.width+"-"+c.theme+"-menu.png" });
    if (mobile) {
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({state:"hidden"});
      assert.equal(await trigger.evaluate(el=>document.activeElement===el),true,"focus restored");
    }
    if (c.width === 320) {
      const summary = page.getByText("Pemantauan langsung", {exact:true});
      await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === "/api/analytics/live"),
        summary.click(),
      ]);
      await page.getByRole("heading", {name:"Live Pulse",exact:true}).waitFor();
      assert.ok(presenceRequests >= 1);
      await summary.click();
      await page.locator("h2").filter({hasText:/^Live Pulse$/}).waitFor({state:"detached"});
      const countAfterClose = presenceRequests;
      await page.waitForTimeout(16_000); // Longer than the existing 15s polling interval.
      assert.equal(presenceRequests,countAfterClose,"closing the disclosure must stop presence polling");
    }
    await page.getByText("Analitik dan laporan investor (rincian)", {exact:true}).click();
    assert.equal(await page.getByText("Konversi Premium belum ditampilkan", {exact:false}).isVisible(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth+1),true,"details overflow");
    assert.deepEqual(errors,[], c.width+" page errors");
    await page.close();
    console.log("Admin founder visual PASS",c.width,c.height,c.theme,c.books,c.current);
  }
} finally {
  await browser.close();
}
