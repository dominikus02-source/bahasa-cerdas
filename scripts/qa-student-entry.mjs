/** Rendered UX regression: real pages, local endpoints intercepted, no accounts or emails. */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const origin = new URL(process.env.QA_BASE ?? "http://127.0.0.1:3100");
if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("Local QA only.");
const out = process.env.QA_OUT ?? "qa-output/student-entry";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ viewport: { width: 360, height: 760 }, serviceWorkers: "block" });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const checkWidth = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
const fakeEmail = "murid.qa@example.test";
let createCalls = 0;
let googleIntentCalls = 0;
let recoveryCalls = 0;

try {
  await page.route("**/api/user/me?fresh=1", (route) => route.fulfill({ json: { success: true, user: null } }));
  await page.route("**/api/auth/create-user", async (route) => {
    createCalls++;
    const body = route.request().postDataJSON();
    assert.equal(body.email, fakeEmail);
    assert.equal(body.role, "MURID");
    await route.fulfill({ status: 202, json: { code: "EMAIL_CONFIRMATION_REQUIRED" } });
  });
  await page.route("**/api/auth/role-intent", async (route) => {
    googleIntentCalls++;
    assert.equal(route.request().postDataJSON().role, "MURID");
    // End safely before contacting any external identity provider.
    await route.fulfill({ status: 503, json: { error: "Belum bisa melanjutkan ke Google." } });
  });
  await page.route("**/api/auth/forgot-password", async (route) => {
    recoveryCalls++;
    assert.equal(route.request().postDataJSON().email, fakeEmail);
    await route.fulfill({ status: 200, json: { message: "Cek email untuk pemulihan." } });
  });

  const roleOptionsLoaded = page.waitForResponse("**/api/auth/role-options");
  await page.goto(new URL("/register?next=%2Fmurid%2Fberanda", origin).href, { waitUntil: "domcontentloaded" });
  await roleOptionsLoaded;
  const continueButton = page.getByRole("button", { name: "Lanjut", exact: true });
  assert.equal(await continueButton.isDisabled(), true);
  await page.getByRole("radio", { name: /^Murid/ }).click();
  await continueButton.click();
  assert.equal(await page.getByRole("button", { name: "Daftar dengan Google", exact: true }).isVisible(), true);
  assert.equal(await page.locator("#school").isVisible(), false);
  await page.getByRole("button", { name: "Daftar dengan Google", exact: true }).click();
  await page.getByRole("alert").getByText("Belum bisa melanjutkan ke Google.").waitFor();
  assert.equal(googleIntentCalls, 1);
  await page.getByRole("button", { name: "Tinjau data" }).click();
  await page.getByRole("alert").getByText(/Isi nama lengkap/).waitFor();
  assert.equal(await page.locator("#fullName").getAttribute("aria-invalid"), "true");
  assert.equal(createCalls, 0);

  await page.locator("#fullName").fill("Murid QA");
  await page.locator("#email").fill("muridqa");
  await page.locator("#password").fill("KataSandiUji09!");
  await page.getByRole("button", { name: "Tinjau data" }).click();
  await page.getByRole("alert").getByText(/Isi alamat email/).waitFor();
  await page.locator("#email").fill(fakeEmail.toUpperCase());
  await page.getByRole("button", { name: "Tinjau data" }).click();
  await page.getByText("Pastikan data kamu sudah benar sebelum membuat akun.").waitFor();
  assert.equal(await page.getByRole("navigation", { name: "Langkah pendaftaran" }).locator('[aria-current="step"]').getAttribute("aria-label"), "3. Konfirmasi Data");
  await checkWidth();
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.getByRole("heading", { name: "Periksa email" }).waitFor();
  assert.equal(createCalls, 1);
  assert.equal(await page.getByText(fakeEmail, { exact: true }).isVisible(), true);
  await checkWidth();
  await page.screenshot({ path: out + "/periksa-email.png" });

  const guestHref = await page.getByRole("link", { name: "Mulai belajar dulu" }).getAttribute("href");
  assert.equal(guestHref, "/belajar-dulu?cek_email=1&next=%2Fmurid%2Fberanda");
  await page.getByRole("button", { name: "Perbaiki alamat email" }).click();
  assert.equal(await page.locator("#password").inputValue(), "");

  // A separate anonymous browser proves the route works without signup cookies.
  // Relax CSP only on the local Next dev fixture: React's debug eval can emit
  // noise. The site's CSP and deployment settings are unchanged.
  const guestContext = await browser.newContext({
    viewport: { width: 360, height: 760 }, serviceWorkers: "block", bypassCSP: true,
  });
  const guest = await guestContext.newPage();
  const guestWrites = [];
  guest.on("request", (r) => {
    const target = new URL(r.url());
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) {
      guestWrites.push(r.method() + " " + (target.origin === origin.origin ? "" : "[off-origin] ") + target.pathname);
    }
  });
  await guest.goto(new URL(guestHref, origin).href);
  await guest.getByRole("heading", { name: "Belajar dulu" }).waitFor();
  assert.equal(await guest.getByText("Konfirmasi email setelah belajar", { exact: true }).isVisible(), true);
  assert.equal(await guest.getByRole("link", { name: "Sudah konfirmasi? Masuk" }).getAttribute("href"), "/login?next=%2Fmurid%2Fberanda");
  await guest.getByRole("button", { name: "Setiap pagi, Lia membaca buku.", exact: true }).click();
  await guest.getByText("Benar!", { exact: true }).waitFor();
  await guest.getByRole("button", { name: "Soal berikutnya" }).click();
  await guest.getByRole("button", { name: "Teliti", exact: true }).click();
  await guest.getByRole("button", { name: "Soal berikutnya" }).click();
  await guest.getByRole("button", { name: "Rani meminjam dua buku.", exact: true }).click();
  await guest.getByText("Belum tepat", { exact: true }).waitFor();
  await guest.getByRole("button", { name: "Lihat hasil latihan" }).click();
  await guest.getByText("Kamu menjawab benar 2 dari 3 soal.", { exact: true }).waitFor();
  await guest.screenshot({ path: out + "/belajar-dulu.png" });
  await guest.getByRole("button", { name: "Coba lagi" }).click();
  await guest.getByRole("heading", { name: "Latihan 1 dari 3" }).waitFor();
  assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.deepEqual(guestWrites, []);
  assert.equal((await guestContext.cookies()).some((c) => c.name.includes("auth-token")), false);
  await guestContext.close();

  // Verify the server-rendered form cannot perform a native GET or accept
  // a password before clients on a slow connection have attached handlers.
  const noJs = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: "block" });
  try {
    const cold = await noJs.newPage();
    for (const route of ["/login", "/arena/login?bc_app=1"]) {
      await cold.goto(new URL(route, origin).href);
      assert.equal(await cold.locator('form').getAttribute("method"), "post");
      assert.equal(await cold.getByLabel("Email", { exact: true }).isDisabled(), true);
      assert.equal(await cold.getByLabel("Kata Sandi", { exact: true }).isDisabled(), true);
      assert.equal(await cold.getByRole("button", { name: "Masuk", exact: true }).isDisabled(), true);
    }
  } finally { await noJs.close(); }
  await page.goto(new URL("/login", origin).href, { waitUntil: "domcontentloaded" });
  assert.equal(await page.getByRole("link", { name: "Coba latihan tanpa akun" }).getAttribute("href"), "/belajar-dulu");
  assert.equal(await page.getByRole("link", { name: "Daftar", exact: true }).getAttribute("href"), "/register");
  await page.getByRole("button", { name: "Lanjutkan dengan Google", exact: true }).waitFor();
  const brandPanel = page.getByRole("complementary", { name: "Pintu Kata" });
  assert.equal(await brandPanel.isVisible(), true);
  const art = brandPanel.locator("[data-bc-login-art]");
  const artFile = () => art.evaluate((el) => getComputedStyle(el).backgroundImage);
  assert.match(await artFile(), /pintu-kata-192\.webp/);
  await page.setViewportSize({ width: 1140, height: 800 });
  assert.match(await artFile(), /pintu-kata-832\.webp/);
  const [brandBox, formBox] = await Promise.all([brandPanel.boundingBox(), page.locator('[data-bc-login="panel"]').boundingBox()]);
  assert.ok(brandBox && formBox && brandBox.x + brandBox.width < formBox.x);
  await checkWidth();
  await page.screenshot({ path: out + "/masuk-desktop.png" });
  await page.setViewportSize({ width: 360, height: 760 });
  await page.getByLabel("Email", { exact: true }).fill("nama-saja");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.getByRole("alert").getByText(/bukan nama pengguna/).waitFor();
  assert.equal(new URL(page.url()).searchParams.has("password"), false);
  await page.getByLabel("Email", { exact: true }).fill(fakeEmail);
  await page.getByRole("button", { name: "Lupa kata sandi?" }).click();
  await page.getByRole("status").getByText("Cek email untuk pemulihan.").waitFor();
  assert.equal(recoveryCalls, 1);
  await checkWidth();
  await page.screenshot({ path: out + "/masuk.png" });
  const android = await browser.newContext({ viewport: { width: 320, height: 740 },
    isMobile: true, hasTouch: true, serviceWorkers: "block", reducedMotion: "reduce" });
  try {
    const arena = await android.newPage();
    await arena.route("**/api/user/me?fresh=1", (route) => route.fulfill({ json: { success: true, user: null } }));
    await arena.goto(new URL("/arena/login?bc_app=1", origin).href);
    await arena.waitForFunction(() => document.querySelector('a[href="/arena/register?bc_app=1"]'));
    assert.equal(await arena.getByRole("link", { name: "Daftar", exact: true }).getAttribute("href"), "/arena/register?bc_app=1");
    assert.equal(await arena.getByRole("button", { name: "Masuk", exact: true }).isVisible(), true);
    assert.equal(await arena.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  } finally {
    await android.close();
  }

  const next = "/jumpa?room=UJI-JUMPA&invite=UjiCaseSensitive";
  const registerPath = "/register?next=" + encodeURIComponent(next);
  await page.goto(new URL("/login?next=" + encodeURIComponent(next), origin).href);
  await page.waitForFunction((expected) => [...document.querySelectorAll("a")].some(a => a.getAttribute("href") === expected), registerPath);
  assert.equal(await page.getByRole("link", { name: "Daftar", exact: true }).getAttribute("href"), registerPath);

  console.log("PASS: rendered 360 px signup, guest practice without session/writes, email correction, Google intent, login validation and recovery.");
} finally {
  await browser.close();
}
