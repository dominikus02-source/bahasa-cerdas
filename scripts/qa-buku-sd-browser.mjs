/** Real /b routes on loopback, using a synthetic account in a throwaway database. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createBukuSessionFixture } from "./ci/buku-session-fixture.mjs";

const base = new URL(process.env.QA_BASE || "http://127.0.0.1:3100");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname), "QA must run against a loopback server");
const visualDir = "qa-output/android-visual/buku-interaktif";
await mkdir(visualDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ serviceWorkers: "block", hasTouch: true, viewport: { width: 360, height: 800 } });
let allowFixtureSignIn = false;
await context.route("**/*", route => {
  const url = new URL(route.request().url());
  const isolatedAuth = allowFixtureSignIn && url.origin === "http://127.0.0.1:4599"
    && url.pathname === "/auth/v1/token";
  return url.origin === base.origin || isolatedAuth ? route.continue() : route.abort();
});
await context.addInitScript(() => {
  window.bcGameScriptPolicy = [];
  document.addEventListener("securitypolicyviolation", event => {
    if (event.effectiveDirective.startsWith("script-src")) {
      window.bcGameScriptPolicy.push({
        directive: event.effectiveDirective, disposition: event.disposition, blocked: event.blockedURI,
      });
    }
  });
});
const page = await context.newPage();
page.setDefaultTimeout(25_000);

async function open(path) {
  const response = await page.goto(new URL(path, base).href, { waitUntil: "domcontentloaded", timeout: 90_000 });
  assert.equal(new URL(page.url()).pathname, new URL(path, base).pathname);
  return response;
}

let fixture;
try {
  for (const [path, tujuan] of [
    ["/b", "/b"], ["/b/BC-K4-B1-08", "/b/BC-K4-B1-08"],
    ["/b/BC-K4-B1-03", "/b/BC-K4-B1-03"], ["/b/BC-K4-B1-13", "/b/BC-K4-B1-13"], ["/b/BC-K4-B1-10", "/b/BC-K4-B1-10"],
    ["/b/BC-K6-S1-01", "/b/BC-K6-S1-01"], ["/b/BC-K1-B1-13", "/b/BC-K1-B1-13"],
  ]) {
    const original = await context.request.get(new URL(path, base).href, { maxRedirects: 0, timeout: 90_000 });
    assert.equal(original.status(), 307);
    assert.match(original.headers()["cache-control"], /no-store/);
    const redirect = new URL(original.headers().location, base);
    assert.equal(redirect.pathname, "/login");
    assert.equal(redirect.searchParams.get("next"), tujuan);
    const response = await page.goto(new URL(path, base).href, { waitUntil: "domcontentloaded", timeout: 90_000 });
    assert.ok(response && response.status() < 400);
    await page.waitForURL(url => url.pathname === "/login");
    const login = new URL(page.url());
    assert.equal(login.pathname, "/login");
    assert.equal(login.searchParams.get("next"), tujuan);
    assert.equal(await page.getByRole("region", { name: "Ronde gim" }).count(), 0);
  }
  await page.getByRole("heading", { name: "Masuk untuk lanjut belajar", exact: true }).waitFor();
  await page.getByText("BC-K1-B1-13", { exact: true }).waitFor();
  assert.equal(await page.locator('[data-bc-login="hero"], [data-bc-login="extras"]').count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.screenshot({ path: visualDir + "/01-masuk-dari-qr.png", fullPage: true });
  const register = await page.getByRole("link", { name: "Daftar sekarang", exact: true }).getAttribute("href");
  assert.equal(new URL(register, base).searchParams.get("next"), "/b/BC-K1-B1-13");
  console.log("PASS: pengunjung tanpa sesi diarahkan ke login dengan tujuan QR asli");

  for (const callbackPath of ["/auth/callback", "/api/auth/callback"]) {
    const link = new URL(callbackPath, base);
    link.search = new URLSearchParams({ token_hash: "fixture-not-a-real-token", type: "signup", next: "/b/BC-K4-B1-08" }).toString();
    const response = await context.request.get(link.href, { maxRedirects: 0 });
    assert.equal(response.status(), 307);
    let confirm = new URL(response.headers().location, base);
    assert.equal(confirm.pathname, "/confirm");
    assert.equal(confirm.searchParams.get("next"), "/b/BC-K4-B1-08");
    link.searchParams.set("next", "https://example.invalid/");
    const unsafe = await context.request.get(link.href, { maxRedirects: 0 });
    confirm = new URL(unsafe.headers().location, base);
    assert.equal(confirm.pathname, "/confirm");
    assert.equal(confirm.searchParams.has("next"), false);
  }
  console.log("PASS: kedua jalur konfirmasi mempertahankan QR tanpa memproses token uji");

  const tujuan = new URL(page.url()).searchParams.get("next");
  assert.equal(tujuan, "/b/BC-K1-B1-13");
  fixture = await createBukuSessionFixture(base);
  await context.addCookies([fixture.cookie]);
  await open(tujuan);
  await page.getByRole("heading", { name: "Kenali huruf vokal", exact: true }).waitFor();
  console.log("PASS: akun murid sintetis tanpa Premium membuka tujuan QR tersimpan");

  await open("/b");
  await page.getByRole("heading", { name: "Buku Interaktif SD" }).waitFor();
  await page.getByText(/629 kode/).waitFor();
  const index = page.getByRole("region", { name: "Indeks kelas I–VI" });
  assert.equal(await index.getByRole("listitem").count(), 24);
  const before = await index.getByRole("listitem").first().innerText();
  assert.match(before, /Bisa dibuka/i);
  await index.getByText(/28 bisa dibuka/).waitFor();
  await page.screenshot({ path: visualDir + "/02-indeks-anggota.png" });
  await index.getByRole("link", { name: "Berikutnya" }).click();
  await page.getByText(/Halaman 2 dari/).waitFor();
  assert.notEqual(await index.getByRole("listitem").first().innerText(), before);

  await index.getByText("Saring menurut kelas dan jenis", { exact: true }).click();
  await page.getByLabel("Kelas", { exact: true }).selectOption("1");
  await page.getByLabel("Jenis aktivitas").selectOption("video");
  await page.getByRole("button", { name: "Saring daftar" }).click();
  await page.waitForURL(url => url.searchParams.get("kelas") === "1" && url.searchParams.get("kategori") === "video");
  const rows = await index.getByRole("listitem").allTextContents();
  assert.ok(rows.length > 0);
  assert.ok(rows.every(row => /BC-K1-/.test(row) && /Video/i.test(row) && /Belum tersedia/i.test(row)));
  console.log("PASS: member index, 629-code total, pagination and class/category filter");

  await page.getByLabel("Kode dari buku").fill("bc-k4-b1-03");
  await page.getByRole("button", { name: "Cari kode" }).click();
  await page.waitForURL(url => url.pathname === "/b/BC-K4-B1-03");
  await page.getByRole("heading", { name: "Pohon Kenari Tua" }).waitFor();
  await page.locator('[role="status"]').filter({ hasText: /Rekaman belum tersedia/ }).waitFor();
  assert.equal(await page.locator("audio").count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  console.log("PASS: manual code, correct listening page, unpublished audio and mobile width");

  const simakanK4 = [
    ["Pohon Kenari Tua", "Buku hlm. 17 (kedua edisi)"],
    ["Lemari Rapi, Hati Senang", "Buku Umum hlm. 62 · Buku Khusus (KK) hlm. 64"],
    ["Pagi di Toko Sumber Rezeki", "Buku Umum hlm. 104 · Buku Khusus (KK) hlm. 106"],
    ["Aturan Gobak Sodor", "Buku Umum hlm. 154 · Buku Khusus (KK) hlm. 156"],
    ["Legenda Pulau Tikar", "Buku Umum hlm. 196 · Buku Khusus (KK) hlm. 200"],
    ["Surat dari Ternate", "Buku Umum hlm. 240 · Buku Khusus (KK) hlm. 244"],
  ];
  for (const [i, [judul, halaman]] of simakanK4.entries()) {
    const bab = i + 1;
    const response = await open(`/b/BC-K4-B${bab}-03`);
    assert.equal(response?.status(), 200);
    await page.getByRole("heading", { name: judul, exact: true }).waitFor();
    await page.getByText(`Bab ${bab} · Aktivitas ${bab}.2`, { exact: true }).waitFor();
    await page.getByText(halaman, { exact: true }).waitFor();
    await page.getByRole("status").filter({ hasText: /Rekaman belum tersedia/ }).waitFor();
    assert.equal(await page.locator("audio").count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }
  console.log("PASS: six printed Grade IV listening routes, both-edition folios, and honest audio status");

  for (const code of ["BC-K1-B0-01", "BC-K1-B1-09", "BC-K3-B4-06", "BC-K5-B1-01", "BC-K6-S1-01"]) {
    // Paths taken from QR graphics already printed in the SD source PDFs.
    const response = await open("/b/" + code);
    assert.equal(response?.status(), 200);
    await page.locator("code").filter({ hasText: code }).waitFor();
    if (code === "BC-K6-S1-01") {
      await page.getByRole("heading", { name: "Simulasi TKA" }).waitFor();
      await page.getByText("Semester 1", { exact: true }).waitFor();
    } else {
      await page.locator('[role="status"]').filter({ hasText: /Materi digitalnya belum tersedia/ }).waitFor();
    }
  }
  await open("/b/BC-K4-B1-10");
  await page.getByRole("heading", { name: "Contoh presentasi Felix", exact: true }).waitFor();
  await page.getByRole("status").filter({ hasText: /Video belum tersedia/ }).waitFor();
  await page.getByText(/Nama saya Felix/).waitFor();
  assert.equal(await page.locator("video, audio, iframe, input[type=file]").count(), 0);
  await page.getByRole("link", { name: "Siapkan presentasimu" }).click();
  await page.waitForURL(url => url.pathname === "/b/BC-K4-B1-11");
  await page.getByRole("heading", { name: "Rekam presentasi diri", exact: true }).waitFor();

  const kamus = await open("/b/BC-K4-B1-07");
  assert.equal(kamus?.status(), 200);
  await page.getByRole("heading", { name: "Kamus Tumbuh Besar" }).waitFor();
  const term = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: /^menepati$/ }) });
  const meaning = term.getByText(/melaksanakan yang sudah dijanjikan/);
  assert.equal(await meaning.isVisible(), false);
  await term.locator("summary").click();
  await meaning.waitFor({ state: "visible" });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  console.log("PASS: correct book glossary, interactive term and mobile width");

  for (const [code, title, detail] of [
    ["BC-K1-B1-13", "Kenali huruf vokal", "Lihat pembahasan"],
    ["BC-K2-B1-07", "Kamus kata perasaan", "senang"],
    ["BC-K3-B1-08", "Kamus persahabatan", "menepati"],
    ["BC-K4-B1-06", "Bandingkan dua catatan harian", "Lihat pembahasan"],
    ["BC-K5-B1-07", "Kamus autobiografi dan jati diri", "autobiografi"],
    ["BC-K6-B1-09", "Sunting kalimat agar efektif", "Lihat pembahasan"],
    ["BC-K1-B2-11", "Membaca suku kata di rumah", "Lihat pembahasan"],
    ["BC-K2-B2-14", "Pilih ungkapan yang tepat", "Lihat pembahasan"],
    ["BC-K3-B2-08", "Kamus musyawarah", "usul"],
    ["BC-K4-B2-06", "Kenali alat, bahan, dan takaran", "Lihat pembahasan"],
    ["BC-K5-B2-06", "Mengenali sinopsis yang menarik", "Lihat pembahasan"],
    ["BC-K6-B2-06", "Bedakan tindakan, watak, dan amanat", "Lihat pembahasan"],
  ]) {
    assert.equal((await open("/b/" + code))?.status(), 200);
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    const summary = page.locator("summary").filter({ hasText: new RegExp("^" + detail + "$") }).first();
    await summary.click();
    await page.locator("details[open]").waitFor();
    assert.equal(await page.locator('input, textarea, audio, video').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }
  console.log("PASS: 12 QR SD membuka materi, pembahasan/kamus dan lebar layar ponsel");

  for (const [code, judul] of [
    ["BC-K4-B1-11", "Rekam presentasi diri"],
    ["BC-K4-B1-12", "Deskripsi Diriku"],
    ["BC-K4-B1-13", "Kapsul Waktu"],
    ["BC-K4-B1-14", "Jurnal Membaca"],
  ]) {
    assert.equal((await open("/b/" + code))?.status(), 200);
    await page.getByRole("heading", { name: judul, exact: true }).waitFor();
    const section = page.getByRole("region", { name: "Langkah kegiatan" });
    assert.equal(await section.getByRole("listitem").count(), 3);
    assert.equal(await page.locator('form, input, textarea, audio, video, a[href^="/murid/karya"]').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    assert.equal(await section.getByRole("heading", { name: "Apresiasi karya teman" }).count(), code === "BC-K4-B1-12" ? 1 : 0);
  }
  console.log("PASS: 4 QR karya/refleksi, tanpa isian atau tautan unggahan publik");

  const attemptRequests = [];
  const observeAttempt = request => {
    if (/^\/(api\/kompetensi|kompetisi)(\/|$)/.test(new URL(request.url()).pathname)) {
      attemptRequests.push(request.url());
    }
  };
  page.on("request", observeAttempt);
  for (const [code, judul] of [
    ["BC-K6-B1-15", "Menemukan bukti dalam teks informasi"],
    ["BC-K6-B2-15", "Menyimpulkan watak dari tindakan"],
    ["BC-K6-B3-15", "Menangkap ajakan dalam pidato"],
    ["BC-K6-B4-15", "Membedakan kutipan dalam wawancara"],
    ["BC-K6-B5-15", "Menimbang alasan dalam teks pendapat"],
    ["BC-K6-B6-15", "Membaca data dalam laporan"],
    ["BC-K6-S1-01", "Membedakan bukti dan dugaan"],
    ["BC-K6-S2-01", "Membandingkan laporan dan usulan"],
  ]) {
    assert.equal((await open("/b/" + code))?.status(), 200);
    await page.getByRole("heading", { name: "Simulasi TKA", exact: true }).waitFor();
    const latihan = page.getByRole("region", { name: judul });
    await latihan.getByRole("status").filter({ hasText: /Simulasi daring untuk kode ini belum tersedia/ }).waitFor();
    await latihan.getByText("Lihat contoh jawaban", { exact: true }).click();
    await latihan.locator("details[open]").waitFor();
    assert.equal(await latihan.locator('a, form, input, textarea').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Membandingkan laporan dan usulan" }).waitFor();
  assert.deepEqual(attemptRequests, []);
  page.off("request", observeAttempt);
  console.log("PASS: 8 QR TKA menampilkan latihan baca tanpa membuka sesi");

  const gameRequests = [];
  const gameErrors = [];
  const nextScript = /\/_next\/static\/[^?]+\.js(?:\?|$)/;
  const isLocalScript = request => request.resourceType() === "script"
    && new URL(request.url()).origin === base.origin;
  const watchPageError = error => gameErrors.push(error.message);
  const watchScriptFail = request => {
    if (isLocalScript(request)) gameErrors.push(`Script failed: ${new URL(request.url()).pathname} (${request.failure()?.errorText})`);
  };
  const watchScriptResponse = response => {
    if (response.status() >= 400 && isLocalScript(response.request())) gameErrors.push(`Script HTTP ${response.status()}: ${new URL(response.url()).pathname}`);
  };
  const watchGim = req => {
    const url = new URL(req.url());
    // Chromium reports page-wide policy diagnostics to the local site. These reports
    // do not carry game state. Treat all other API and off-site requests as failures.
    const localBrowserReport = url.origin === base.origin
      && url.pathname === "/api/csp-report" && req.method() === "POST";
    // Signed-in root providers also read the member and send a presence heartbeat,
    // independently of the round. Keep the no-game-API check on everything else.
    const localMemberShell = url.origin === base.origin
      && ((url.pathname === "/api/user/me" && req.method() === "GET")
        || (url.pathname === "/api/presence/heartbeat" && req.method() === "POST"));
    if (!localBrowserReport && !localMemberShell
      && (url.origin !== base.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/arena"))) {
      gameRequests.push(url.href);
    }
  };
  for (const [code, title, answers] of [
    ["BC-K4-B1-08", "Tebak Kata: Tumbuh Besar", ["lantang", "lantang", "menepati", "pengingat", "ciri"]],
    ["BC-K4-B1-09", "Benar–Salah: Bahasa Tumbuh Besar", ["Salah", "Salah", "Benar", "Salah", "Benar"]],
  ]) {
    // Each simulated scan opens a new tab. This keeps prior navigation cancellations
    // from being attributed to the next game's scripts.
    const gamePage = await context.newPage();
    gamePage.on("pageerror", watchPageError);
    gamePage.on("requestfailed", watchScriptFail);
    gamePage.on("response", watchScriptResponse);
    gamePage.on("request", watchGim);
    try {
      const game = gamePage.getByRole("region", { name: "Ronde gim" });
      const start = game.getByRole("button", { name: "Mulai bermain" });
      const path = "/b/" + code;
      if (code === "BC-K4-B1-08") {
        let releaseScripts;
        let observeScript;
        const gate = new Promise(resolve => { releaseScripts = resolve; });
        const held = new Promise(resolve => { observeScript = resolve; });
        const holdScript = async route => {
          observeScript();
          await gate;
          await route.fallback();
        };
        await gamePage.route(nextScript, holdScript);
        let timer;
        try {
          const response = await gamePage.goto(new URL(path, base).href, { waitUntil: "commit", timeout: 90_000 });
          assert.equal(response?.status(), 200);
          assert.equal(new URL(gamePage.url()).pathname, path);
          await gamePage.getByRole("heading", { name: title, exact: true }).waitFor();
          await Promise.race([held, new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("Tidak ada skrip Next yang tertahan")), 15_000);
          })]);
          assert.equal(await start.isDisabled(), true);
          await game.getByText("Menyiapkan gim…", { exact: true }).waitFor();
        } finally {
          clearTimeout(timer);
          // Keep the handler installed until the page closes. Removing it here can race
          // the held requests as they resume. Once released, it just delegates to the context.
          releaseScripts();
        }
      } else {
        const response = await gamePage.goto(new URL(path, base).href, { waitUntil: "domcontentloaded", timeout: 90_000 });
        assert.equal(response?.status(), 200);
        assert.equal(new URL(gamePage.url()).pathname, path);
        await gamePage.getByRole("heading", { name: title, exact: true }).waitFor();
      }
      const ready = start.and(gamePage.locator("button:enabled"));
      try {
        await ready.waitFor();
        if (code === "BC-K4-B1-08") await ready.press("Enter");
        else await ready.tap();
        await game.getByText("Soal 1 dari 5", { exact: true }).waitFor();
      } catch (cause) {
        const csp = await gamePage.evaluate(() => window.bcGameScriptPolicy ?? []);
        throw new Error(`Gim ${code} gagal dimulai; galat browser: ${JSON.stringify(gameErrors)}; kebijakan skrip: ${JSON.stringify(csp)}`, { cause });
      }
      assert.equal(await game.getByText("Soal 1 dari 5", { exact: true }).count(), 1);
      assert.equal(await game.getByText("Menyiapkan gim…", { exact: true }).count(), 0);
      const progress = game.getByRole("progressbar", { name: "Kemajuan ronde" });
      assert.equal(await progress.getAttribute("aria-valuenow"), "0");
      if (code === "BC-K4-B1-08") await gamePage.screenshot({ path: visualDir + "/03-gim.png" });
      for (const [i, answer] of answers.entries()) {
        await game.getByText(`Soal ${i + 1} dari 5`, { exact: true }).waitFor();
        const choice = game.getByRole("button", { name: answer, exact: true });
        if (i === 0) await choice.press("Space");
        else if (i === 1) await choice.tap();
        else await choice.click();
        await game.getByRole("status").getByText(i === 0 ? "Belum tepat." : "Tepat.", { exact: true }).waitFor();
        assert.equal(await choice.getAttribute("aria-disabled"), "true");
        assert.equal(await progress.getAttribute("aria-valuenow"), String(i + 1));
        await game.getByRole("button", { name: i === 4 ? "Lihat hasil" : "Soal berikutnya" }).click();
      }
      await game.getByText("4 dari 5 jawaban tepat.", { exact: true }).waitFor();
      if (code === "BC-K4-B1-08") await gamePage.screenshot({ path: visualDir + "/04-hasil-gim.png" });
      await game.getByRole("button", { name: "Main lagi" }).click();
      await game.getByText("Soal 1 dari 5", { exact: true }).waitFor();
      assert.equal(await game.getByRole("status").innerText(), "");
      assert.ok(await gamePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
      console.log(`PASS: ${code} mulai, 5 soal, umpan balik, hasil, dan main lagi`);
    } finally {
      gamePage.off("request", watchGim);
      gamePage.off("pageerror", watchPageError);
      gamePage.off("requestfailed", watchScriptFail);
      gamePage.off("response", watchScriptResponse);
      await gamePage.close();
    }
  }
  assert.deepEqual(gameErrors, []);
  assert.deepEqual(gameRequests, []);
  console.log("PASS: 2 QR gim siap setelah skrip dimuat; mulai lewat Enter/sentuh, umpan balik dan ulang ronde");

  await open("/b/BC-K6-B6-99");
  await page.getByRole("heading", { name: "Kode belum ditemukan" }).waitFor();
  await page.getByRole("link", { name: "Masukkan kode lagi" }).click();
  await page.getByRole("heading", { name: "Buku Interaktif SD" }).waitFor();
  await page.getByLabel("Kode dari buku").fill("kode salah");
  await page.getByRole("button", { name: "Cari kode" }).click();
  await page.locator('[role="alert"]').filter({ hasText: /Periksa penulisan kode/ }).waitFor();
  console.log("PASS: five decoded QR paths, semester route, and invalid-code recovery");
  await context.clearCookies();
  await page.goto(new URL("/b/BC-K4-B1-08", base).href, { waitUntil: "domcontentloaded" });
  await page.waitForURL(url => url.pathname === "/login");
  assert.equal(new URL(page.url()).searchParams.get("next"), "/b/BC-K4-B1-08");
  console.log("PASS: QR yang sama kembali meminta login setelah sesi dihapus");

  await fixture.close();
  fixture = undefined;
  fixture = await createBukuSessionFixture(base, { provisioned: false });
  allowFixtureSignIn = true;
  await page.getByRole("heading", { name: "Masuk untuk lanjut belajar" }).waitFor();
  await page.locator("#email").fill(fixture.email);
  await page.locator("#password").fill(fixture.password);
  await page.getByRole("button", { name: "Masuk Sekarang", exact: true }).click();
  try {
    await page.waitForURL(url => url.pathname === "/auth/pilih-peran" && url.searchParams.get("next") === "/b/BC-K4-B1-08");
  } catch (cause) {
    const issues = await page.getByRole("alert").allTextContents();
    const current = new URL(page.url());
    throw new Error(`Murid baru belum tiba di profil: ${current.pathname}; pesan layar: ${JSON.stringify(issues)}`, { cause });
  }
  await page.getByRole("heading", { name: "Lengkapi profil untuk lanjut", exact: true }).waitFor();
  const pupil = page.getByRole("radio", { name: /Murid/ });
  await pupil.click();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await page.getByText("Persetujuan wali belum terverifikasi.", { exact: true }).waitFor();
  assert.equal(await fixture.profileCount(), 0);
  const blocked = await context.request.get(new URL("/b/BC-K4-B1-08", base).href, { maxRedirects: 0 });
  assert.doesNotMatch(await blocked.text(), /Tebak Kata: Tumbuh Besar|Mulai bermain/);
  console.log("PASS: murid baru menuju profil; tanpa persetujuan, konten dan profil belum terbuka");

  // Record already-approved guardian evidence in the throwaway database.
  // This is not a test of a real guardian, external email, or the guardian UI.
  await fixture.simulateGuardianGrant();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await page.waitForURL(url => url.pathname === "/b/BC-K4-B1-08");
  await page.getByRole("heading", { name: "Tebak Kata: Tumbuh Besar", exact: true }).waitFor();
  assert.equal(await fixture.profileCount(), 1);
  const repeated = await context.request.post(new URL("/api/auth/complete-role", base).href, {
    data: { role: "MURID", next: "/b/BC-K4-B1-08" },
  });
  assert.equal(repeated.status(), 200);
  assert.equal((await repeated.json()).redirect, "/b/BC-K4-B1-08");
  assert.equal(await fixture.profileCount(), 1);
  allowFixtureSignIn = false;
  console.log("PASS: bukti persetujuan sintetis, profil dibuat sekali, kembali ke kode QR asli");
} finally {
  await browser.close();
  await fixture?.close();
}
