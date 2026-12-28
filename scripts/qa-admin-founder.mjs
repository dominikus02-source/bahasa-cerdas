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
  { width:360, height:800, theme:"light", books:"both", path:"/admin/executive", current:"Dasbor Founder" },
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
    let paymentSummaryRequests = 0;
    let expectedPayment503Logged = false;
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
      if (c.width === 320 && location.includes("/api/admin/executive-details?kind=payment-summary") && value.includes("503") && !expectedPayment503Logged) {
        expectedPayment503Logged = true;
        devDiagnostics.push("Expected synthetic payment-summary 503");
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
          return route.fulfill({ json:{checkedAt:"2026-12-24T05:00:00.000Z",data:{summary:{totalAffected:0,totalRevenueAtRisk:0,affectedByRole:{murid:0,guru:0}},affectedUsers:[]}} });
        }
        if(kind==="payment-summary"){
          paymentSummaryRequests++;
          if(c.width===320 && paymentSummaryRequests===1) return route.fulfill({status:503,json:{error:"QA unavailable"}});
          return route.fulfill({json:{data:{timestamp:"2026-12-24T04:00:00.000Z",totalAffected:0}}});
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
    assert.equal(paymentSummaryRequests,0,"unchecked aggregate must not fetch");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth+1), true, "summary overflow");
    assert.equal(await page.locator("[data-admin-kpi]").count(),5);
    assert.deepEqual(await page.locator("[data-admin-kpi]").evaluateAll(cards => cards.map(el => [
      el.getAttribute("data-admin-kpi"), [...el.querySelectorAll("p")].map(p=>p.textContent.trim())
    ])), [
      ["Akun terdaftar", ["Akun terdaftar", "1.280", "1.100 murid · 180 guru", "Jumlah akun, bukan pengguna aktif."]],
      ["Premium tercatat", ["Premium tercatat", "36", "Flag akses lama"]],
      ["Unit selesai", ["Unit selesai", "88", "7 hari"]],
      ["Transaksi tertunda", ["Transaksi tertunda", "2", "Berstatus PENDING"]],
      ["Akses perlu dicek", ["Akses perlu dicek", "—", "Belum diperiksa"]],
    ], "display fixture values verbatim with honest metric scopes");
    assert.equal(await page.locator(".bc-founder-accounts").evaluate(el => getComputedStyle(el).backgroundImage.includes("gradient")),true);
    assert.equal(await page.locator(".bc-founder-accounts").evaluate(el => getComputedStyle(el).fontFamily.includes("BC Founder Manrope")),true);
    assert.equal(await page.getByRole("heading",{name:"Jelajahi modul",exact:true}).count(),1);
    const attention = page.locator('section[aria-labelledby="founder-actions"]');
    assert.equal(await attention.locator("[data-admin-action]").count(),4);
    const attentionGrid = attention.locator(".grid");
    const browseGrid = page.locator('section[aria-labelledby="founder-browse"] .grid');
    assert.equal(await attentionGrid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length), c.width>=640?2:1, "balanced attention grid");
    assert.equal(await browseGrid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length), c.width>=1280?3:c.width>=640?2:1, "browse grid retained");
    assert.equal(await page.locator("[data-admin-action]").filter({hasText:"Aktivasi Buku"}).count(), c.books==="report"||c.books==="both"?1:0);
    assert.equal(await page.locator("[data-admin-action]").filter({hasText:"Batch Cetak"}).count(), c.books==="batch"||c.books==="both"?1:0);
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
    assert.equal(await nav.getByRole("link",{name:"Media asli buku",exact:true}).getAttribute("href"), "/admin/buku-media");
    await page.screenshot({ path:out+"/"+c.width+"-"+c.theme+"-menu.png" });
    if (mobile) {
      const search = nav.getByRole("searchbox",{name:"Cari menu admin",exact:true});
      const hasReport = c.books==="report"||c.books==="both";
      const hasBatch = c.books==="batch"||c.books==="both";
      for (const [query, label, href, enabled] of [
        ["  AKTIVASI BUKU  ", "Aktivasi Buku", "/admin/buku-interaktif/aktivasi",hasReport],
        ["batch cetak","Batch Cetak","/admin/buku-interaktif",hasBatch],
        ["media asli buku","Media asli buku","/admin/buku-media",true],
        ["bc agent","BC Agent","/admin/agent",true],
        ["buku kas","Buku Kas","/admin/keuangan/buku-kas",true],
        ["persetujuan wali","Persetujuan Wali","/admin/guardian-consent",true],
      ]) {
        await search.fill(query);
        const links = nav.getByRole("link");
        assert.equal(await links.count(), enabled?1:0, "filtered search cannot reveal restricted items");
        if(enabled) {
          const link=nav.getByRole("link",{name:label,exact:true});
          assert.equal(await link.getAttribute("href"),href);
          const box=await link.boundingBox();
          assert.ok(box && box.height>=44 && box.width>=44,"search target at least 44px");
          await search.focus();
          await page.keyboard.press("Tab");
          assert.equal(await link.evaluate(el=>document.activeElement===el),true,"keyboard reaches search result");
        } else assert.equal(await nav.getByRole("status").innerText(),"Tidak ada menu yang cocok");
      }
      await search.fill("Konten & Buku");
      const expectedDomainHrefs = [
        "/admin/materi/generate-ppt", "/admin/bank-soal", "/admin/karya",
        "/admin/video", "/admin/buku-media", "/admin/artikel",
        ...(hasReport?["/admin/buku-interaktif/aktivasi"]:[]),
        ...(hasBatch?["/admin/buku-interaktif"]:[]),
      ].sort();
      assert.deepEqual(await nav.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")).sort()), expectedDomainHrefs,"domain search has exact authorized entries");
      await search.fill("zzzz-no-admin-route");
      assert.equal(await nav.getByRole("link").count(),0);
      assert.equal(await nav.getByRole("status").innerText(),"Tidak ada menu yang cocok");
      await search.fill("");
      assert.equal(await nav.getByRole("button",{name:"Konten & Buku",exact:true}).isVisible(),true,"clear returns section navigation");
      if(c.width===740) {
        await content.click();
        if(await content.getAttribute("aria-expanded")!=="true") await content.click();
        const scroll = nav.locator("[data-admin-menu-scroll]");
        const before = await search.boundingBox();
        assert.equal(await scroll.evaluate(el => {
          if (el.scrollHeight<=el.clientHeight || el.clientHeight<=0) return false;
          el.scrollTop=el.scrollHeight;
          return el.scrollTop>0;
        }),true,"short landscape sheet scrolls its menu");
        const after = await search.boundingBox();
        const dialogBox = await shell.boundingBox();
        assert.ok(before && after && dialogBox && Math.abs(before.y-after.y)<=1 &&
          after.y>=dialogBox.y && after.y+after.height<=dialogBox.y+dialogBox.height &&
          after.height>=44, "search stays fixed and visible while long menu scrolls");
        await page.screenshot({ path:out+"/"+c.width+"-"+c.theme+"-menu-scrolled.png" });
        await search.fill("buku kas");
        assert.equal(await nav.getByRole("link",{name:"Buku Kas",exact:true}).getAttribute("href"),"/admin/keuangan/buku-kas");
        assert.equal(await scroll.evaluate(el=>el.scrollTop),0,"new search results return to top");
      }
      await search.fill("bc agent");
      await page.screenshot({ path:out+"/"+c.width+"-"+c.theme+"-search.png" });
      const close=page.getByRole("button",{name:"Tutup menu",exact:true});
      for (const control of [search,close]) {
        const box=await control.boundingBox();
        assert.ok(box && box.width>=44 && box.height>=44,"dialog controls at least 44px");
      }
      await search.focus();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({state:"hidden"});
      assert.equal(await trigger.evaluate(el=>document.activeElement===el),true,"focus restored");
      await trigger.click();
      await page.getByRole("dialog",{name:"Menu Admin"}).waitFor();
      assert.equal(await search.inputValue(),"","reopening resets search");
      await page.getByRole("button",{name:"Tutup menu",exact:true}).click();
      await page.getByRole("dialog").waitFor({state:"hidden"});
      const targets = page.getByRole("navigation",{name:"Akses cepat admin"}).locator("a,button");
      for (const target of await targets.all()) {
        const box=await target.boundingBox();
        assert.ok(box && box.width>=44 && box.height>=44,"bottom nav target at least 44px");
      }
      await page.emulateMedia({reducedMotion:"reduce"});
      assert.equal(await trigger.evaluate(el => getComputedStyle(el).transitionDuration), "0s", "reduced motion disables press animation");
      await page.emulateMedia({reducedMotion:"no-preference"});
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
      const kpi=page.locator('[data-admin-kpi="Akses perlu dicek"]');
      await page.getByRole("button",{name:"Periksa akses",exact:true}).click();
      await page.getByText("Hasil pemeriksaan belum tersedia. Coba lagi.",{exact:true}).waitFor();
      assert.equal(await kpi.locator("p").nth(1).textContent(),"—");
      await page.getByRole("button",{name:"Coba lagi periksa akses",exact:true}).click();
      await kpi.getByText("Tidak terindikasi",{exact:true}).waitFor();
      assert.equal(await kpi.locator("p").nth(1).textContent(),"0");
      assert.equal(paymentSummaryRequests,2);
      assert.equal(paymentRequests,0);
      const paymentSummary = page.getByText("Rincian dan tindakan perbaikan akses", {exact:true});
      await paymentSummary.click();
      await page.getByText("Tidak ditemukan indikasi ketidaksesuaian pada pemeriksaan terbaru.", {exact:true}).waitFor();
      assert.equal(paymentRequests,1);
      assert.equal(paymentSummaryRequests,2,"detail must not initiate aggregate scan");
      assert.equal(await page.getByRole("button",{name:"Periksa ulang akses",exact:true}).isDisabled(),true);
      await paymentSummary.click();
      assert.equal(legacyRequests,0);
    } else if(c.width===360) {
      const paymentSummary=page.getByText("Rincian dan tindakan perbaikan akses",{exact:true});
      await paymentSummary.click();
      await page.getByText("Tidak ditemukan indikasi ketidaksesuaian pada pemeriksaan terbaru.",{exact:true}).waitFor();
      assert.equal(paymentRequests,1);
      assert.equal(paymentSummaryRequests,0,"detail-only path uses one scan");
      assert.equal(await page.locator('[data-admin-kpi="Akses perlu dicek"] p').nth(1).textContent(),"0");
      await paymentSummary.click();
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
