import assert from "node:assert/strict";

// Dua halaman klien asli, data sintetis. Jangan menghubungi API pengguna.
export async function checkHomes(browser, base, out, views) {
  for (const role of ["guru", "murid"]) {
    if (!views.includes(role)) continue;
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    try {
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const data = {
        "/api/user/me": { user: { id: "qa", fullName: "Nama Pengguna Uji Beranda Panjang", role: role.toUpperCase() } },
        "/api/guru/misi": { data: { misi: [], totalMisi: 4, totalSelesai: 0, xp: 0, level: 1 } },
        "/api/player/profile": { profile: { streak: 123, weeklyXp: 123456, coin: 123456, rank: "BRONZE", level: 1, xp: 0 } },
        "/api/murid/dashboard/summary": { totalTugas: 12, materi: [], pengumuman: [] },
        "/api/player/adaptive-practice": { mode: "PREVIEW", actionType: "DIAGNOSTIC" },
      };
      await page.route("**/api/**", route => route.fulfill({
        json: data[new URL(route.request().url()).pathname] ?? {},
      }));
      for (const theme of ["light", "dark"]) {
        await page.setViewportSize({ width: 360, height: 920 });
        const url = new URL("/qa-fixture/frame", base);
        url.search = new URLSearchParams({ view: "page", route: "/" + role + "/beranda", theme, app: "1" }).toString();
        await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 120000 });
        await page.locator(".bc-home-links a").first().waitFor({ timeout: 60000 });
        await page.locator(role === "guru" ? ".bc-home-progress" : ".bc-home-stats").waitFor();
        await page.evaluate(() => document.fonts.ready.then(() => true));
        for (const width of [360, 430, 1440]) {
          await page.setViewportSize({ width, height: 920 });
          const name = "beranda-" + role + "-" + theme + "-" + width;
          await page.screenshot({ path: out + "/" + name + ".png", animations: "disabled" });
          if (width < 768) {
            const nameFits = await page.locator("header .bc-nav-name").first().evaluate(el =>
              el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1 && el.textContent.trim() === "BahasaCerdas");
            assert.ok(nameFits, name + " merek utuh");
            if (role === "murid") {
              const premium = page.locator('header a[href="/murid/premium"]:visible');
              assert.equal(await premium.count(), 1, name + " akses Premium");
              const tabs = await page.locator("nav.bc-primary-tabs:visible a").evaluateAll(links => links.map(a => a.pathname));
              assert.deepEqual(tabs, ["/murid/beranda", "/murid/belajar", "/arena", "/murid/karya", "/murid/profile"], name);
            }
            const logo = page.locator('header a[aria-label="Beranda dasbor BahasaCerdas"]:visible img');
            assert.equal(await logo.count(), 1, name + " satu logo BC");
            const src = decodeURIComponent(await logo.getAttribute("src") ?? "");
            assert.ok(src.includes("/brand/bc2026-icon.png"), name + " logo BC light");
          }
          if (width === 1440 && role === "guru") {
            const panel = await page.locator(".bc-guru-shell > .shell-aside").boundingBox();
            const main = await page.locator(".bc-guru-shell > .shell-main").boundingBox();
            assert.ok(panel && main && panel.width === 224 && main.x === panel.width, name + " posisi panel");
          }
          const links = await page.locator(".bc-home-links a").evaluateAll(nodes =>
            nodes.map(a => ({ path: a.getAttribute("href"), height: a.offsetHeight })));
          assert.deepEqual(links.map(l => l.path), role === "guru"
            ? ["/guru/ai-bc", "/guru/game/main-bersama", "/guru/artikel", "/murid/beranda"]
            : ["/arena/materi", "/arena/ai", "/murid/karya", "/murid/gabung-kelas"], name);
          assert.ok(links.every(l => l.height >= 44), name + " target sentuh");
          const clipped = await page.locator(".bc-home-intro, .bc-home-stats > *, .bc-home-links, .bc-home-links a, .bc-home-intro .ui-btn")
            .evaluateAll(nodes => nodes.filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 1).map(n => n.className));
          assert.deepEqual(clipped, [], name);
          if (role === "murid") {
            // Judul dapat berganti baris, tetapi jangan pecah kata pada contoh ini.
            const split = await page.locator(".bc-home-intro h1").evaluate(el => {
              const text = el.firstChild;
              if (!text || text.nodeType !== Node.TEXT_NODE) return [];
              return [...text.textContent.matchAll(/\S+/g)].filter(match => {
                const range = document.createRange();
                range.setStart(text, match.index);
                range.setEnd(text, match.index + match[0].length);
                return range.getClientRects().length > 1;
              }).map(match => match[0]);
            });
            assert.deepEqual(split, [], name);
          }
          assert.deepEqual(errors, [], name);
          console.log("PASS " + name);
        }
      }
    } finally {
      await ctx.close();
    }
  }
}
