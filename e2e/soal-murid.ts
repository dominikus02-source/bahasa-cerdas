/**
 * Uji peramban: guru menyusun 4 jenis soal, mengirim ke kelas,
 * murid menjawab, nilai murid dan guru sama.
 * Basis data wajib localhost. Cuplikan layar di e2e/artifacts dan /opt/cursor/artifacts.
 */
import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { PrismaClient } from "@prisma/client";
import type { Browser, Page } from "puppeteer-core";

const require = createRequire(import.meta.url);
const puppeteer = require("./.tools/node_modules/puppeteer-core") as typeof import("puppeteer-core");

const basis = process.env.E2E_BASE ?? "http://127.0.0.1:3017";
const sandi = process.env.E2E_LOCAL_PASSWORD ?? "";
const guruEmail = "guru.e2e@e2e.bahasacerdas.local";
const muridEmail = "murid.e2e@e2e.bahasacerdas.local";
const db = new PrismaClient();

function pastikanLokal() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`ABORT basis data bukan lokal: ${host || "kosong"}`);
  }
  if (process.env.E2E_LOCAL_AUTH !== "1") throw new Error("E2E_LOCAL_AUTH wajib 1");
}

async function simpan(page: Page, nama: string) {
  await page.evaluate(() => document.querySelector("nextjs-portal")?.remove());
  const tujuan = `/opt/cursor/artifacts/${nama}.png`;
  await page.screenshot({ path: tujuan, fullPage: true });
  await copyFile(tujuan, `e2e/artifacts/${nama}.png`).catch(async () => {
    await mkdir("e2e/artifacts", { recursive: true });
    await copyFile(tujuan, `e2e/artifacts/${nama}.png`);
  });
  const muat = await page.evaluate(() => ({
    lebar: document.documentElement.scrollWidth,
    klien: document.documentElement.clientWidth,
    teks: document.body.innerText,
  }));
  const terpotong = await page.evaluate((batas) => [...document.querySelectorAll("body *")]
    .filter((el) => [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim().length > 0))
    .filter((el) => el.getBoundingClientRect().right > batas + 1)
    .slice(0, 6)
    .map((el) => (el.textContent ?? "").trim().slice(0, 60)), muat.klien);
  if (terpotong.length > 0) throw new Error(`Teks terpotong di ${nama}: ${terpotong.join(" | ")}`);
  for (const asing of ["Deadline", "Assign", "Zoom", "Google Meet", "Submit", "Loading"]) {
    if (muat.teks.includes(asing)) throw new Error(`Salinan Inggris "${asing}" di ${nama}`);
  }
  console.log("  layar", nama);
}

async function klik(page: Page, label: string) {
  const ketemu = await page.evaluate((cari) => {
    const semua = [...document.querySelectorAll("button, a, [role='button']")];
    const pas = semua
      .map((el) => el as HTMLElement)
      .filter((el) => {
        const teks = `${el.innerText} ${el.getAttribute("aria-label") ?? ""}`.replace(/\s+/g, " ").trim();
        return teks.includes(cari);
      });
    const el = pas.sort((a, b) => a.innerText.length - b.innerText.length)[0];
    el?.click();
    return Boolean(el);
  }, label);
  if (!ketemu) {
    const daftar = await page.evaluate(() => [...document.querySelectorAll("button")].map((el) => (el as HTMLElement).innerText.replace(/\s+/g, " ").trim()).filter(Boolean));
    throw new Error(`Tombol tidak ada: ${label}. Yang ada: ${daftar.join(" | ")}`);
  }
}

async function isi(page: Page, label: string, nilai: string) {
  await page.waitForSelector(`[aria-label="${label}"]`, { timeout: 5000 }).catch(() => null);
  const ketemu = await page.evaluate((cari, teks) => {
    const el = document.querySelector(`[aria-label="${cari}"]`) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) return false;
    const penyetel = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
    penyetel?.call(el, teks);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, label, nilai);
  if (!ketemu) throw new Error(`Kolom tidak ada: ${label}`);
}

async function masuk(page: Page, email: string) {
  await page.goto(`${basis}/login`, { waitUntil: "networkidle0", timeout: 60000 });
  await page.type("#email", email);
  await page.type("#password", sandi);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 60000 }).catch(() => null),
    klik(page, "Masuk Sekarang"),
  ]);
  await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 20000 });
}

async function benih() {
  const lama = await db.user.findMany({ where: { email: { in: [guruEmail, muridEmail] } }, select: { id: true } });
  const ids = lama.map((user) => user.id);
  if (ids.length > 0) {
    await db.quizAnswer.deleteMany({ where: { submission: { userId: { in: ids } } } });
    await db.quizSubmission.deleteMany({ where: { userId: { in: ids } } });
    const kuis = await db.quiz.findMany({ where: { creatorId: { in: ids } }, select: { id: true } });
    const kuisId = kuis.map((item) => item.id);
    if (kuisId.length > 0) {
      await db.quizAnswer.deleteMany({ where: { quizQuestion: { quizId: { in: kuisId } } } });
      await db.quizSubmission.deleteMany({ where: { assignment: { quizId: { in: kuisId } } } });
      await db.quizAssignment.deleteMany({ where: { quizId: { in: kuisId } } });
      await db.quizQuestion.deleteMany({ where: { quizId: { in: kuisId } } });
      await db.quiz.deleteMany({ where: { id: { in: kuisId } } });
    }
    await db.soal.deleteMany({ where: { uploaderId: { in: ids } } });
    await db.soalSet.deleteMany({ where: { creatorId: { in: ids } } });
    await db.group.deleteMany({ where: { teacherId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  const guru = await db.user.create({
    data: { email: guruEmail, supabaseId: "e2e-local-guru", fullName: "Guru Uji", role: "GURU", onboarded: true, emailConfirmed: true },
  });
  const murid = await db.user.create({
    data: { email: muridEmail, supabaseId: "e2e-local-murid", fullName: "Murid Uji", role: "MURID", onboarded: true, emailConfirmed: true },
  });
  const kelas = await db.group.create({
    data: { name: "Kelas Uji", grade: "7", accessCode: "E2E7UJ", teacherId: guru.id, members: { create: { userId: murid.id } } },
  });
  return { guru, murid, kelas };
}

async function susun(page: Page) {
  await page.goto(`${basis}/guru/soal`, { waitUntil: "networkidle0" });
  await klik(page, "Mulai buat soal");
  await page.waitForSelector("#email, input[aria-label='Judul paket'], input[placeholder='Misalnya latihan puisi']");
  const judul = await page.$("input[placeholder='Misalnya latihan puisi']");
  await judul?.click({ clickCount: 3 });
  await judul?.type("Latihan empat jenis");
  await klik(page, "Ketik sendiri");

  await klik(page, "Jenis");
  await klik(page, "Pilihan ganda");
  const pertanyaan = await page.$("textarea");
  await pertanyaan?.click({ clickCount: 3 });
  await pertanyaan?.type("Manakah kata baku?");
  await isi(page, "Pilihan 1", "Apotek");
  await isi(page, "Pilihan 2", "Apotik");
  await isi(page, "Pilihan 3", "Apotekk");
  await isi(page, "Pilihan 4", "Apotikk");
  await klik(page, "Jadikan pilihan 1 sebagai kunci");
  await simpan(page, "e2e-editor-pilihan-360");
  await klik(page, "Tambah soal");

  await klik(page, "Jenis");
  await klik(page, "Benar-salah");
  const berita = await page.$("textarea");
  await berita?.click({ clickCount: 3 });
  await berita?.type("Kalimat berita diakhiri titik.");
  await klik(page, "Kunci Benar");
  await simpan(page, "e2e-editor-benar-360");
  await klik(page, "Tambah soal");

  await klik(page, "Jenis");
  await klik(page, "Menjodohkan");
  const jodoh = await page.$("textarea");
  await jodoh?.click({ clickCount: 3 });
  await jodoh?.type("Jodohkan istilah dengan maknanya.");
  await klik(page, "Tambah pasangan");
  await page.waitForSelector('[aria-label="Kiri pasangan 3"]');
  const pasangan = [
    ["Sinonim", "Persamaan makna"],
    ["Antonim", "Lawan makna"],
    ["Homonim", "Sama bunyi"],
  ];
  for (let i = 0; i < pasangan.length; i += 1) {
    await isi(page, `Kiri pasangan ${i + 1}`, pasangan[i][0]);
    await isi(page, `Kanan pasangan ${i + 1}`, pasangan[i][1]);
  }
  await simpan(page, "e2e-editor-jodoh-360");
  await klik(page, "Tambah soal");

  await klik(page, "Jenis");
  await klik(page, "Isian singkat");
  const singkat = await page.$("textarea");
  await singkat?.click({ clickCount: 3 });
  await singkat?.type("Sinonim kata indah.");
  await isi(page, "Jawaban 1", "cantik");
  await simpan(page, "e2e-editor-isian-360");
  await klik(page, "Tambah soal");

  await klik(page, "Lanjut tinjau");
  await page.waitForFunction(() => document.body.innerText.includes("Kunci jawaban"));
  await klik(page, "Simpan");
  await page.waitForFunction(() => document.body.innerText.includes("Kirim ke Kelas"), { timeout: 20000 });
  await klik(page, "Tugas");
  await Promise.all([
    page.waitForFunction(() => location.pathname.includes("/assign"), { timeout: 20000 }),
    klik(page, "Lanjut ke kelas"),
  ]);
  await page.waitForFunction(() => document.body.innerText.includes("Kelas Uji"));
  const grup = await page.evaluate(async () => {
    const res = await fetch("/api/group");
    const data = await res.json();
    return { status: res.status, nama: (data.groups ?? []).map((item: { name?: string }) => item.name) };
  });
  if (grup.status !== 200 || !grup.nama.includes("Kelas Uji")) throw new Error("Kelas uji tidak termuat");
  await page.locator("button::-p-text(Kelas Uji)").click();
  await page.waitForSelector("button[aria-pressed='true']");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((el) => el.textContent?.includes("Kirim ke 1 kelas")));
  await klik(page, "Kirim ke 1 kelas");
  await page.waitForFunction(() => document.body.innerText.includes("Berhasil dikirim"), { timeout: 20000 });
  const quizId = new URL(page.url()).pathname.split("/")[3] ?? "";
  if (!quizId) throw new Error("id kuis tidak terbaca");
  return quizId;
}

async function jawab(page: Page, tugasId: string) {
  await page.setViewport({ width: 360, height: 900, deviceScaleFactor: 2 });
  await page.goto(`${basis}/murid/tugasku/${tugasId}/take`, { waitUntil: "networkidle0" });
  for (let langkah = 0; langkah < 4; langkah += 1) {
    await page.waitForFunction(() => document.body.innerText.includes("Soal"));
    const teks = await page.evaluate(() => document.body.innerText);
    if (teks.includes("kata baku")) await klik(page, "Apotik");
    if (teks.includes("diakhiri titik")) await klik(page, "Benar");
    if (teks.includes("Sinonim kata indah")) {
      await Promise.all([
        page.waitForResponse((res) => res.url().includes("/api/murid/quiz/") && res.request().method() === "POST"),
        page.evaluate(() => {
        const el = document.querySelector("label input") as HTMLInputElement | null;
        if (!el) return;
        const penyetel = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        const jejak = (el as HTMLInputElement & { _valueTracker?: { setValue: (nilai: string) => void } })._valueTracker;
        jejak?.setValue("");
        penyetel?.call(el, "  CANTIK ");
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }),
      ]);
    }
    if (teks.includes("Pilih pasangan")) {
      await simpan(page, "e2e-murid-menjodohkan-360");
      await Promise.all([
        Promise.all([0, 1, 2].map(() => page.waitForResponse((res) => res.url().includes("/api/murid/quiz/") && res.request().method() === "POST"))),
        page.evaluate(() => {
        const peta: Record<string, string> = {
          Sinonim: "Persamaan makna",
          Antonim: "Lawan makna",
          Homonim: "Sama bunyi",
        };
        for (const label of document.querySelectorAll("label")) {
          const nama = label.querySelector("span")?.textContent?.trim() ?? "";
          const pilih = label.querySelector("select");
          const nilai = peta[nama];
          if (!pilih || !nilai) continue;
          const penyetel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
          const jejak = (pilih as HTMLSelectElement & { _valueTracker?: { setValue: (nilai: string) => void } })._valueTracker;
          jejak?.setValue("");
          penyetel?.call(pilih, nilai);
          pilih.dispatchEvent(new Event("input", { bubbles: true }));
          pilih.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }),
      ]);
    }
    const lanjut = await page.evaluate(() => [...document.querySelectorAll("button")].some((el) => el.textContent?.includes("Selanjutnya")));
    if (lanjut) await klik(page, "Selanjutnya");
    else break;
  }
  await klik(page, "Kumpulkan");
  await klik(page, "Ya, Kumpulkan");
  await page.waitForFunction(() => document.body.innerText.includes("Kuis Selesai"), { timeout: 20000 });
  await simpan(page, "e2e-murid-hasil-360");
  const hasil = await page.evaluate(() => document.body.innerText);
  if (!hasil.includes("75%")) throw new Error(`Nilai murid bukan 75%: ${hasil.slice(0, 400)}`);
  if (!/3\s*\n\s*Benar/.test(hasil) || !/1\s*\n\s*Salah/.test(hasil)) {
    throw new Error(`Rincian benar/salah tidak cocok: ${hasil.slice(0, 500)}`);
  }
  await klik(page, "Lihat Detail Jawaban");
  await page.waitForFunction(() => document.body.innerText.includes("Hasil Kuis"));
  await simpan(page, "e2e-murid-rincian-360");
}

async function utama() {
  pastikanLokal();
  await mkdir("e2e/artifacts", { recursive: true });
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await benih();
  const browser: Browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const ruangGuru = await browser.createBrowserContext();
    const guru = await ruangGuru.newPage();
    await guru.setViewport({ width: 360, height: 900, deviceScaleFactor: 2 });
    await masuk(guru, guruEmail);
    const quizId = await susun(guru);
    const tugas = await db.quizAssignment.findFirst({ where: { quizId }, select: { id: true } });
    if (!tugas) throw new Error("Penugasan tidak tersimpan");

    const ruangMurid = await browser.createBrowserContext();
    const murid = await ruangMurid.newPage();
    await masuk(murid, muridEmail);
    await jawab(murid, tugas.id);

    await guru.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
    await guru.goto(`${basis}/guru/kuis/${quizId}/results`, { waitUntil: "networkidle0" });
    await guru.waitForFunction(() => document.body.innerText.includes("75%"), { timeout: 20000 });
    await simpan(guru, "e2e-guru-hasil");
    const guruTeks = await guru.evaluate(() => document.body.innerText);
    if (!guruTeks.includes("75%")) throw new Error("Nilai guru tidak 75%");
    console.log("LULUS nilai 75% di murid dan guru");
  } finally {
    await browser.close();
    await db.$disconnect();
  }
}

utama().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
