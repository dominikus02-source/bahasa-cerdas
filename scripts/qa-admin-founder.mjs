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
    const devDiagnostics = [];
    let presenceRequests = 0;
    let legacyRequests = 0;
    let paymentRequests = 0;
    let expected503Logged = false;
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", message => {
      const value = message.text();
      const location = message.location().url || "";
      // Known QA-only conditions, never disable CSP or hide Next dev indicators.
      if ((value.includes("eval() is not supported in this environment") && value.includes("React will never use eval() in production mode")) ||
          value.includes("Service Worker registration blocked by Playwright")) {
        devDiagnostics.push(value.slice(0,220));
        return;
      }
      if (c.width === 320 && location.includes("/api/admin/executive-details?kind=legacy") && value.includes("503") && !expected503Logged) {
        expected503Logged = true;
        devDiagnostics.push("Expected synthetic legacy 503");
        return;
      }
      if (message.type() === "error" || /hydration|hydrated|validateDOMNesting|cannot be a descendant|did not match/i.test(value)) {
        errors.push("console: " + value.slice(0,240) + " @ " + location);
      }
    });
    await page.route("**/api/**", route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/api/analytics/live") presenceRequests++;
      if (pathname === "/api/admin/executive-details") {
        const kind = new URL(route.request().url()).searchParams.get("kind");
        if (kind === "payment") {
          paymentRequests++;
          return route.fulfill({ json:{data:{summary:{totalAffected:0,totalRevenueAtRisk:0,affectedByRole:{murid:0,guru:0}},affectedUsers:[]}} });
        }
        assert.equal(kind,"legacy");
        legacyRequests++;
        if (c.width === 320 && legacyRequests === 1) return route.fulfill({status:503,json:{error:"QA unavailable"}});
        return route.fulfill({json:{data:{
          timestamp:"2026-12-24T00:00:00.000Z",
          growth:{new7d:{value:48},new30d:{value:190}},
          active:{dau:{value:142},wau:{value:510},mau:{value:820}},
          premium:{murid:20,guru:16,trialActive:7},
          revenue:{mrr:{value:4200000},mrrBreakdown:{muridMonthly:1200000,muridYearly:900000,guruMonthly:1400000,guruYearly:700000},cashCollected30d:{value:1800000},cashCollectedAllTime:12000000,transactionsSuccess30d:41},
          learning:{jalurCompleted7d:{value:88},ukbiSessions7d:64},content:{karya7d:{value:23}},ai:{generations7d:110},
        }}});
      }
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
    assert.equal(legacyRequests,0,"closed legacy detail must not fetch");
    assert.equal(paymentRequests,0,"closed payment detail must not fetch");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth+1), true, "summary overflow");
    assert.equal(await page.locator("[data-admin-kpi]").count(),5);
    assert.equal(await page.locator("[data-admin-kpi-scope]").filter({hasText:/belum direkonsiliasi dengan hak aktif/}).count(),1);
    if (c.height >= 720 && c.width <= 360) {
      const fit = await page.evaluate(() => {
        const cards = [...document.querySelectorAll("[data-admin-kpi]")].map(el => el.getBoundingClientRect());
        const bottomNav = document.querySelector(".bc-mobile-nav")?.getBoundingClientRect();
        return { bottom: Math.max(...cards.map(r => r.bottom)), navTop: bottomNav?.top ?? innerHeight, count: cards.length };
      });
      console.log("Compact KPI viewport",c.width,JSON.stringify(fit));
      assert.equal(fit.count,5);
      assert.ok(fit.bottom <= fit.navTop + 1, "all five KPIs must be visible before mobile bottom nav");
    }
    await page.screenshot({ path:out+"/"+c.width+"-"+c.theme+"-summary.png", fullPage:true });

    const mobile = c.width < 768;
    const trigger = page.getByRole("button", { name:"Menu", exact:true });
    if (mobile) {
      await trigger.click();
      await page.getByRole("dialog", { name:"Menu Admin" }).waitFor();
    }
    const shell = mobile ? page.getByRole("dialog") : page.locator("aside");
    const mark = shell.locator("[data-admin-brand] img:visible");
    await mark.waitFor();
    assert.equal(await mark.count(),1,"one theme-appropriate official mark");
    assert.ok((await mark.getAttribute("src")).endsWith(c.theme==="dark" ? "/brand/bc2026-icon.png" : "/brand/bc2026-icon-dark.png"),"official theme logo");
    assert.ok(await mark.evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }),"local logo decoded");
    const nav = shell.getByRole("navigation", {name:"Menu admin"});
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
    if (c.width === 320) {
      const paymentSummary = page.getByText("Rincian dan tindakan perbaikan akses", {exact:true});
      await paymentSummary.click();
      await page.getByText("Tidak ditemukan indikasi ketidaksesuaian pada pemeriksaan terbaru.", {exact:true}).waitFor();
      assert.equal(paymentRequests,1);
      await paymentSummary.click();
      assert.equal(legacyRequests,0);
    }
    await page.getByText("Analitik dan laporan investor (rincian)", {exact:true}).click();
    if (c.width === 320) {
      await page.getByText("Rincian belum bisa dimuat. Ringkasan utama tetap tersedia.", {exact:true}).waitFor();
      assert.equal(await page.getByRole("heading",{name:"Ringkasan Founder"}).isVisible(),true);
      await page.getByRole("button",{name:"Coba lagi",exact:true}).click();
    }
    await page.getByText("Konversi Premium belum ditampilkan", {exact:false}).waitFor();
    assert.equal(await page.getByRole("link",{name:"Buka analitik pembelajaran",exact:true}).getAttribute("href"),"/admin/analytics");
    assert.equal(await page.getByRole("table").count(),0,"legacy malformed cohort table must not render");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth+1),true,"details overflow");
    if (devDiagnostics.length) console.log("Known QA-only diagnostics",c.width,JSON.stringify([...new Set(devDiagnostics)]));
    assert.deepEqual(errors,[], c.width+" page/console errors");
    await page.close();
    console.log("Admin founder visual PASS",c.width,c.height,c.theme,c.books,c.current);
  }
} finally {
  await browser.close();
}
