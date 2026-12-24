import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = "http://127.0.0.1:3100";
const output = "qa-output/android-visual/p11-teacher";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 360, height: 840 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const member = { id: "murid-qa", fullName: "Murid Uji", avatar: null, email: null, xp: 0, level: 1, streak: 0, league: null, lastActiveAt: null, attendanceNumber: "01" };
  const signal = { learnerId: member.id, reason: "RECENT_DIFFICULTY", skill: "READING", label: "Membaca", correct: 2, attempts: 10, lastPracticedAt: "2026-12-23T01:00:00Z" };
  const followup = { examined: 1, learnersWithEvidence: 1, learnersWithRecentEvidence: 1, followups: [signal] };
  const group = { id: "kelas-qa", name: "Kelas Uji", grade: "VII", accessCode: "TEST", isActive: true, memberCount: 1 };
  const detail = { stats: { totalMurid: 1, tugasAktif: 0, pengumuman: 0, nilaiRata: null, progressMurid: 0 }, members: [member], tugasQuiz: [], tugasPenugasan: [], pengumuman: [], materis: [], ringkasanPenugasan: [], ringkasanQuiz: [] };
  const skills = [{ skill: "READING", label: "Membaca", attempts: 10, accuracy: 20, learnersMeasured: 1, category: "WEAK" }];
  let individual = 0;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    let data = {};
    if (url.pathname === "/api/group") data = { groups: [group] };
    if (url.pathname === "/api/guru/kelasku/kelas-qa") data = detail;
    if (url.pathname === "/api/guru/kelasku/kelas-qa/insight") {
      if (url.searchParams.has("muridId")) {
        assert.equal(url.searchParams.get("muridId"), member.id);
        individual++;
        data = { mode: "MURID", followup, skills: [{ ...skills[0], accuracy: 0.2 }] };
      } else data = { mode: "KELAS", followup, skills, totalMurid: 1, muridDenganEvidence: 1 };
    }
    await route.fulfill({ json: data });
  });
  const url = new URL("/qa-fixture/frame", base);
  url.search = new URLSearchParams({ view: "page", route: "/guru/kelasku", theme: "light", app: "1" }).toString();
  await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.getByRole("button", { name: "Nilai kelas Kelas Uji" }).click({ timeout: 60000 });
  await page.getByText("Pendampingan latihan", { exact: true }).waitFor();
  await page.getByText(/2 dari 10 jawaban terakhir benar/).waitFor();
  await page.getByRole("button", { name: "Lihat latihan", exact: true }).click();
  await page.getByText("Saran pendampingan", { exact: true }).waitFor();
  assert.ok(individual >= 1);
  // Wait for the real 20-second background refresh. Individual selection must survive.
  const countBeforeRefresh = individual;
  await page.waitForResponse(response => new URL(response.url()).pathname === "/api/guru/kelasku/kelas-qa", { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.getByText("Saran pendampingan", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Lihat hasil latihan").inputValue(), member.id);
  assert.equal(individual, countBeforeRefresh);
  await page.getByRole("button", { name: "Kembali ke ringkasan kelas", exact: true }).click();
  await page.getByText("Pendampingan latihan", { exact: true }).waitFor();
  for (const width of [320, 360, 430, 1440]) {
    await page.setViewportSize({ width, height: 920 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "overflow " + width);
    assert.equal(await page.locator("[data-qa-page-error]").count(), 0);
    await page.screenshot({ path: output + "/" + width + ".png", animations: "disabled" });
  }
  assert.deepEqual(errors, []);
  console.log("PASS P11 teacher: followup summary, individual selection, background refresh, back, responsive layout");
} finally { await browser.close(); }
