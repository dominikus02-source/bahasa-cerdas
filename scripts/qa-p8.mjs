import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = "http://127.0.0.1:3100";
const out = "qa-output/android-visual/p8";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 360, height: 840 } });
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  const item = { id: "qa", jenis: "MATERI", judul: "Sudut pandang dalam cerita pendek", groupName: "Kelas VII", unitTitle: "Cerita", tenggat: null, submission: { status: "IN_PROGRESS" } };
  const data = {
    "/api/player/premium/status": { plan: "MURID_PREMIUM" },
    "/api/player/mentor": { data: { headline: "Temukan kata yang tepat", diagnosis: "Mari berlatih kosakata.", reason: "Kamu sedang berlatih memilih kata.", doNow: "Baca satu paragraf.", makeThis: "Tuliskan dua kata yang sepadan.", practiceSkill: "VOCABULARY", ctaHref: "//outside.invalid", ctaLabel: "Tautan uji" } },
    "/api/user/me": { user: { id: "qa", fullName: "Pengguna Uji", role: "MURID" } },
    "/api/player/profile": { profile: { streak: 3, weeklyXp: 40, coin: 120, rank: "BRONZE", level: 1, xp: 10 } },
    "/api/murid/dashboard/summary": { success: true, totalTugas: 1, tugas: [item], materi: [], pengumuman: [] },
    "/api/player/adaptive-practice": { mode: "PREVIEW", actionType: "DIAGNOSTIC" },
    "/api/murid/tugas": { available: [], inProgress: [], completed: [] },
    "/api/murid/penugasan": { data: [item, { ...item, id: "baru", judul: "Teks laporan", submission: null }] },
    "/api/group": { success: true, groups: [] },
    "/api/guru/penugasan": { success: true, data: [] },
    "/api/guru/bank-soal": { success: true, themes: [] },
  };
  let requests = 0;
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/player/mentor") {
      if (route.request().method() === "POST") requests++;
      else return route.fulfill({ json: { data: { kind: "PRACTICE", skill: "READING", title: "Latih membaca", explanation: "3 dari 5 jawaban terakhir yang dinilai sudah tepat.", action: "Coba bacaan baru." } } });
    }
    return route.fulfill({ json: data[path] ?? {} });
  });
  const unit = "/api/jalur-cerdas/unit-qa";
  const questions = [
    {id:"a",tipe:"pilihan_ganda",soal:"Pilih kata kerja.",opsi:["Membaca","Buku"]},
    {id:"b",tipe:"benar_salah",soal:"Meja adalah kata benda."},
    {id:"c",tipe:"isi_blank",soal:"Lawan kata besar adalah …"},
  ];
  data[unit] = {unit:{title:"Uji",level:{level:2}},questions};
  const writes = [];
  await page.route("**/api/jalur-cerdas/unit-qa/*", route => {
    const request = route.request();
    writes.push(request.method());
    if (request.method() === "PATCH") return route.fulfill({json:{earnedXp:0,progress:{completed:false}}});
    const id = request.postDataJSON().questionId;
    return route.fulfill({json:{correct:id==="b",correctAnswer:({a:0,b:"Benar",c:"kecil"})[id],explanation:"Penjelasan contoh."}});
  });
  await page.goto(base + "/qa-fixture/frame?view=jalur-correction&theme=light", {timeout:120000});
  const click = name => page.getByRole("button",{name}).click();
  await click(/Buku/);
  await click("Lanjutkan");
  await click("Benar");
  await click("Lanjutkan");
  await page.getByLabel("Jawabanmu").fill("besar");
  await click("Kirim jawaban");
  await click("Lihat hasil");
  await page.getByText("1 dari 3 jawaban benar.").waitFor();
  await click("Membaca");
  await page.getByText("Sekarang tepat!").waitFor();
  await click("Tinjau soal berikutnya");
  await page.getByLabel("Jawaban baru").fill("Kecil");
  await click("Periksa jawaban");
  await click("Selesaikan tinjauan");
  await page.getByText(/2 dari 2 jawaban sudah tepat/).waitFor();
  assert.deepEqual(writes, ["POST","POST","POST","PATCH"]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({path:out+"/p12-koreksi.png", fullPage:true});
  await click("Ulangi latihan");
  await page.getByText("Pilih kata kerja.").waitFor();
  assert.equal(await page.getByText("Perbaiki jawaban").count(),0);
  for (const [route, marker] of [
    ["/murid/mentor", "Buat rencana"], ["/murid/beranda", item.judul],
    ["/arena/tugas", item.judul], ["/guru/tugas-murid", "Tugas Murid"],
    ["/guru/bank-soal", "Bank Soal"], ["/guru/kelasku", "Kelasku"],
  ]) {
    const url = new URL("/qa-fixture/frame", base);
    url.search = new URLSearchParams({ view: "page", route, theme: "light", app: "1" }).toString();
    if (route === "/arena/tugas") url.searchParams.set("fokus", "book-qa");
    await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.getByText(marker, { exact: true }).first().waitFor({ timeout: 60000 });
    if (route === "/murid/mentor") {
      await page.getByText("Latih membaca", { exact: true }).waitFor();
      assert.equal(requests, 0);
      await page.getByRole("button", { name: "Buat rencana" }).click();
      await page.getByText("Kosakata", { exact: true }).first().waitFor();
      await page.getByText("Beri aku petunjuk", { exact: true }).click();
      await page.getByText(/Bayangkan ekspresi/).waitFor();
      assert.equal(await page.getByRole("link", { name: "Buka Jalur Cerdas" }).getAttribute("href"), "/arena/jalur-cerdas");
      await page.getByRole("button", {name:"Kecewa", exact:true}).click();
      await page.getByText("Coba periksa lagi.", {exact:true}).waitFor();
      await page.getByRole("button", {name:"Antusias",exact:true}).click();
      await page.getByText("Tepat!", {exact:true}).waitFor();
      assert.equal(requests, 1);
    }
    if (route === "/murid/beranda") {
      const focus = page.getByRole("region", { name: "Jalur Cerdas", exact: true }).getByLabel("Fokus latihan mandiri");
      await focus.selectOption("LITERATURE");
      await page.getByText("Pilihanmu tersimpan di perangkat ini.").waitFor();
      assert.equal(await page.getByRole("region", { name: "Jalur Cerdas", exact: true }).getByRole("link", { name: "Tanya NARA", exact: true }).getAttribute("href"), "/arena/ai?fokus=LITERATURE");
      assert.equal(await page.getByRole("link", { name: "Tulis di KARYA" }).getAttribute("href"), "/murid/karya/tulis?type=PUISI&fokus=LITERATURE");
      await page.reload();
      await page.getByText(/Tulis puisi empat baris/).waitFor();
      assert.equal(await focus.inputValue(), "LITERATURE");
      await focus.selectOption("");
      await page.getByText(/Temukan gagasan utama sebuah bacaan/).waitFor();
      assert.equal(await page.getByRole("link", { name: /Sudut pandang/ }).getAttribute("href"), "/arena/tugas?fokus=book-qa");
    }
    if (route === "/arena/tugas") {
      await page.getByText("Pilihan dari beranda").waitFor();
      assert.equal(await page.getByRole("link", { name: /Sudut pandang/ }).getAttribute("href"), "/arena/tugas/qa/kerjakan");
      await page.getByText("Tersedia", {exact:false}).first().click();
      assert.equal(await page.getByText(item.judul).count(), 0);
      await page.getByText("Dikerjakan", {exact:false}).first().click();
      await page.getByText(item.judul).waitFor();
    }
    if (route === "/guru/kelasku") {
      await page.getByText("Belum ada kelas", {exact:true}).waitFor();
      assert.equal(await page.getByRole("button", { name: "Buat Kelas" }).count(), 1);
    }
    if (route === "/guru/bank-soal") await page.getByPlaceholder("Cari tema atau materi").waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const width of [320,360,430,1440]) {
      await page.setViewportSize({width, height:920});
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
      await page.screenshot({ path: out + route.replaceAll("/", "-").replace(/^-/, "/") + "-" + width + ".png", animations: "disabled" });
      assert.equal(await page.locator("[data-qa-page-error]").count(), 0, route);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + " " + width);
    }
    assert.deepEqual(errors, []);
    console.log("PASS P8", route);
  }
} finally { await browser.close(); }
