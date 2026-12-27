/** P12 rendered integration: actual Next routes, isolated local GoTrue + PostgreSQL.
 * Only disposable SMTP sink; no real Google, remote auth, production accounts or production DB.
 * Run in student-verification-integration workflow after disposable services start.
 */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createServer, request } from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, createWriteStream, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";

const databaseUrl = "postgresql://postgres:local_fixture@127.0.0.1:55432/postgres?schema=public";
assert.equal(process.env.DATABASE_URL, databaseUrl, "Disposable fixture only");
assert.equal(process.env.DIRECT_URL, databaseUrl, "Disposable fixture only");
assert.ok(!process.env.DATABASE_URL_POOLED, "Unexpected pooled database");
const web = "http://127.0.0.1:3108";
const gotrue = "http://127.0.0.1:54999";
const auth = "http://127.0.0.1:54998";
const secret = "ci-only-local-gotrue-fixture-signing-key-student-verification";
const cronSecret = "fixture-only-guardian-request-cleanup";
const qr = "/b/BC-K4-B1-08";
const out = "qa-output/p12-buku";
mkdirSync(out, { recursive: true });

function jwt(role) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ role, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  const content = header + "." + payload;
  return content + "." + createHmac("sha256", secret).update(content).digest("base64url");
}

// Supabase SDK uses /auth/v1; the isolated GoTrue container serves routes
// directly. Only loopback, auth prefix, and the fixture origin are permitted.
const proxy = createServer((req, res) => {
  const url = new URL(req.url ?? "/", auth);
  if (url.origin !== auth || !url.pathname.startsWith("/auth/v1/") || url.pathname === "/auth/v1/authorize") {
    res.writeHead(404).end(); return;
  }
  if (req.headers.origin && req.headers.origin !== web) { res.writeHead(403).end(); return; }
  const cors = { "access-control-allow-origin": web, "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "authorization,apikey,content-type,x-client-info,x-supabase-api-version", "access-control-expose-headers": "x-supabase-api-version" };
  if (req.method === "OPTIONS") { res.writeHead(204, cors).end(); return; }
  const target = new URL(url.pathname.slice("/auth/v1".length) + url.search, gotrue);
  if (target.origin !== gotrue) { res.writeHead(403).end(); return; }
  const headers = { ...req.headers, host: target.host };
  const upstream = request(target, { method: req.method, headers }, (remote) => {
    res.writeHead(remote.statusCode ?? 502, { ...remote.headers, ...cors });
    remote.pipe(res);
  });
  upstream.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(upstream);
});
await new Promise((resolve, reject) => {
  proxy.once("error", reject);
  proxy.listen(54998, "127.0.0.1", resolve);
});
const db = new PrismaClient();
const admin = createClient(auth, jwt("service_role"), { auth: { autoRefreshToken: false, persistSession: false } });
const password = "Qa-only-P12-2026!";
const teacherEmail = "p12-qr-teacher@example.test";
const studentEmail = "p12-qr-student@example.test";
const guardianEmail = "p12-qr-guardian@example.test";
const newGuardianEmail = "p12-qr-guardian-first-time@example.test";
const reviewerEmail = "p12-qr-reviewer@example.test";
let next, browser;
const ids = [];
const stage = (label) => console.log("PASS P12 rendered: " + label);

async function created(email, role) {
  const response = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(response.error);
  const id = response.data.user.id;
  ids.push(id);
  if (role) await db.user.create({ data: { supabaseId: id, email, role, fullName: "Synthetic P12", onboarded: true, emailConfirmed: true } });
  return id;
}

async function context() {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: "block", bypassCSP: true });
  // Local dev CSP otherwise blocks loopback provider. No production policy changed.
  // Enforce a stronger network boundary: block every external browser request.
  await ctx.route("**/*", async (route) => {
    const target = new URL(route.request().url());
    if (target.origin === web || target.origin === auth) return route.continue();
    return route.abort();
  });
  return ctx;
}

async function goto(page, path) {
  const response = await page.goto(web + path, { waitUntil: "domcontentloaded", timeout: 90000 });
  assert.ok(response && response.status() < 500, "Route failed: " + path + " " + response?.status());
}
async function exactLogin(page, expected) {
  await page.waitForURL((u) => u.pathname === "/login" && u.searchParams.get("next") === expected, { timeout: 30000 });
}
async function ready(page) {
  await page.waitForURL((u) => u.pathname === qr);
  await page.getByText("Kode:", { exact: false }).waitFor();
  assert.ok((await page.locator("body").innerText()).includes("BC-K4-B1-08"));
  assert.ok(!(await page.locator("body").innerText()).includes("Materi digitalnya belum tersedia"));
}
async function width(page, name) {
  for (const w of [320, 360, 768]) {
    await page.setViewportSize({ width: w, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name + " overflow at " + w);
  }
  await page.setViewportSize({ width: 360, height: 780 });
  await page.screenshot({ path: out + "/" + name + ".png", fullPage: true });
}

try {
  const teacherId = await created(teacherEmail, "GURU");
  const existingGuardianId = await created(guardianEmail);
  await created(reviewerEmail, "ADMIN");
  // generateLink is admin-only: creates a synthetic signup token without sending email.
  const invitation = await admin.auth.admin.generateLink({ type: "signup", email: studentEmail, password });
  assert.ifError(invitation.error);
  const studentId = invitation.data.user.id;
  const hashed = invitation.data.properties.hashed_token;
  ids.push(studentId);
  assert.ok(hashed);


  // Only local URLs and fixture keys are passed to Next; inherited production
  // credentials are not used. CI job has no secrets, no production services.
  const childEnv = { PATH: process.env.PATH, HOME: process.env.HOME, CI: "1", NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_URL: databaseUrl, DIRECT_URL: databaseUrl,
    NEXT_PUBLIC_SITE_URL: web, NEXT_PUBLIC_SUPABASE_URL: auth, NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("anon"),
    SUPABASE_SERVICE_ROLE_KEY: jwt("service_role"), SUPABASE_SECRET_KEY: jwt("anon"),
    BC_REQUIRE_STUDENT_VERIFICATION: "1", E2E_LOCAL_AUTH: "0", NEXT_PUBLIC_E2E_LOCAL_AUTH: "0", CRON_SECRET: cronSecret,
  };
  next = spawn("node", ["node_modules/next/dist/bin/next", "dev", "-p", "3108", "-H", "127.0.0.1"], { env: childEnv, stdio: ["ignore", "pipe", "pipe"] });
  const log = createWriteStream(out + "/next.log");
  next.stdout.pipe(log, { end: false }); next.stderr.pipe(log, { end: false });
  let alive = false;
  for (let i = 0; i < 90 && next.exitCode === null; i++) {
    try { if ((await fetch(web + "/login", { signal: AbortSignal.timeout(90000) })).ok) { alive = true; break; } } catch {}
    await sleep(1000);
  }
  assert.ok(alive, "Local Next dev unavailable");
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });

  const gc = await context();
  await gc.addInitScript(() => {
    const originalGet=Storage.prototype.getItem, originalSet=Storage.prototype.setItem;
    window.__bcSoloStorage=[];
    Storage.prototype.getItem=function(key){if(key.startsWith("bk_")) window.__bcSoloStorage.push("read:"+key); return originalGet.call(this,key);};
    Storage.prototype.setItem=function(key,value){if(key.startsWith("bk_")) window.__bcSoloStorage.push("write:"+key); return originalSet.call(this,key,value);};
  });
  const g = await gc.newPage(); g.setDefaultTimeout(45000);
  const studentPath = "/register?role=MURID&bc_app=1&next=" + encodeURIComponent(qr);
  await goto(g, studentPath);
  const guestEntry = g.getByRole("link", { name: "Mulai belajar tanpa akun", exact: true });
  await guestEntry.waitFor();
  await g.waitForFunction(() => [...document.querySelectorAll("a")].some(a => a.textContent.trim() === "Mulai belajar tanpa akun" && a.href.includes("bc_app=1") && a.href.includes("next=%2Fb%2FBC-K4-B1-08")));
  await width(g, "student-guest-entry");
  await guestEntry.click();
  await g.waitForURL(u => u.pathname === "/belajar-dulu" && u.searchParams.get("next") === qr && u.searchParams.get("bc_app") === "1");
  await g.getByText(/Hasil latihan tamu tidak disimpan/).waitFor();
  // The exact guest game uses the existing solo component, no account or persistent
  // score/album/theme and no external speech service or gameplay requests.
  const gameWrites=[];
  const collectGameWrite=(r)=>{if(["POST","PUT","PATCH","DELETE"].includes(r.method())) gameWrites.push(r.url());};
  g.on("request",collectGameWrite);
  await g.getByRole("link",{name:/Bermain Kata · Gim solo/}).click();
  await g.waitForURL(u=>u.pathname==="/belajar-dulu"&&u.searchParams.get("gim")==="bermain-kata"&&u.searchParams.get("next")===qr&&u.searchParams.get("bc_app")==="1");
  await g.getByRole("heading",{name:"Bermain Kata"}).waitFor();
  await width(g,"guest-solo");
  await g.getByRole("button",{name:/Ganti tema, sekarang/}).click();
  assert.equal(await g.getByText(/Stiker kata/).count(),0);
  await g.getByRole("button",{name:/Makna Kata/}).click();
  for(let round=0;round<8;round++){
    for(let attempt=0;attempt<4;attempt++){
      const option=g.locator('[class*="options"] button:enabled').first();
      assert.ok(await option.count() || await g.getByText(/Tepat!|Sekarang tepat!/).count());
      if(await option.count()===0) break;
      await option.click();
      if(await g.getByText(/Tepat!|Sekarang tepat!/).count()) break;
    }
    await g.getByRole("button",{name:round===7?"Lihat hasil":"Soal berikutnya"}).click();
  }
  await g.getByText(/HASIL BERMAIN/).waitFor();
  assert.deepEqual(await g.evaluate(()=>window.__bcSoloStorage),[]);
  assert.deepEqual(await g.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith("bk_"))),[]);
  assert.deepEqual(gameWrites,[]);
  assert.equal(await g.getByText(/Stiker baru/).count(),0);
  g.off("request",collectGameWrite);
  await g.getByRole("button",{name:"Pilih permainan"}).click();
  await g.getByRole("link",{name:"Ruang belajar"}).click();
  await g.waitForURL(u=>u.pathname==="/belajar-dulu"&&!u.searchParams.has("gim")&&u.searchParams.get("next")===qr&&u.searchParams.get("bc_app")==="1");
  assert.equal(await db.user.findUnique({where:{supabaseId:studentId}}), null);
  assert.ok([401,403].includes((await gc.request.post(web+"/api/auth/guardian-link-requests", {data:{studentReference:studentId}})).status()));
  await gc.close();
  stage("signed-out student registration gives immediate guest access, preserving Android and lesson target");
  const qc = await context(); const q = await qc.newPage(); q.setDefaultTimeout(45000);
  const deniedMedia = await qc.request.get(web+"/api/buku/media/BC-SMA11-CERAMAH-VIDEO",{maxRedirects:0});
  assert.ok([401,403,307,308].includes(deniedMedia.status()),"signed-out media denied");
  assert.ok(!(deniedMedia.headers()["content-type"]??"").includes("video/mp4"));
  for (const code of ["BC-SMP9-PERCOBAAN-VIDEO", "BC-SMA11-CERAMAH-VIDEO"]) {
    const path = "/b/" + code;
    await goto(q, path); await exactLogin(q, path);
    await q.waitForFunction((target) => [...document.querySelectorAll("a")].some(a => a.textContent.trim() === "Daftar" && new URL(a.href).searchParams.get("next") === target), path);
  }
  await q.getByLabel("Email", { exact: true }).fill(teacherEmail);
  await q.getByLabel("Kata Sandi", { exact: true }).fill(password);
  await q.getByRole("button", { name: "Masuk", exact: true }).click();
  await q.waitForURL(u => u.pathname === "/b/BC-SMA11-CERAMAH-VIDEO");
  await q.getByText("Cakrawala Kata · Kelas 11",{exact:true}).waitFor();
  await q.getByRole("heading",{name:"Video pendamping visual"}).waitFor();
  const range = await qc.request.get(web+"/api/buku/media/BC-SMA11-CERAMAH-VIDEO",{headers:{range:"bytes=0-99"}});
  assert.equal(range.status(),206);
  assert.equal(range.headers()["content-type"],"video/mp4");
  assert.equal((await range.body()).length,100);
  assert.match(range.headers()["content-range"],/^bytes 0-99\/\d+$/);
  assert.match(range.headers()["cache-control"],/private.*no-store/);
  const badRange = await qc.request.get(web+"/api/buku/media/BC-SMA11-CERAMAH-VIDEO",{headers:{range:"bytes=99999999-"}});
  assert.equal(badRange.status(),416);
  const noClip = await qc.request.get(web+"/api/buku/media/BC-SMA11-CERAMAH-UJI");
  assert.equal(noClip.status(),404);
  await q.locator("video").evaluate(async el=>{el.muted=true; await el.play();});
  await q.waitForFunction(()=>document.querySelector("video")?.currentTime>0);
  await q.locator("video").evaluate(el=>el.pause());
  await q.getByRole("checkbox").first().check();
  assert.equal(await q.getByRole("checkbox").first().isChecked(),true);
  await width(q,"menengah-after-password");
  // Exercise actual client UI with a standards-modeled local speech engine.
  // cancel() deliberately leaves paused unchanged. No real synthesis/voice service.
  await q.addInitScript(()=>{
    class TestUtterance{
      constructor(text){this.text=text;}
    }
    const engine=new EventTarget();
    const state={paused:false,queue:[],spoken:[],canceled:[]};
    Object.assign(engine,{
      getVoices:()=>[{lang:"id-ID",localService:false,name:"Remote"}, {lang:"id-ID",localService:true,name:"Fixture local"}],
      speak:u=>{state.queue.push(u);if(!state.paused)state.spoken.push(u.text);},
      pause:()=>{state.paused=true;},
      resume:()=>{if(state.paused){state.paused=false;for(const u of state.queue)if(!state.spoken.includes(u.text))state.spoken.push(u.text);}},
      cancel:()=>{state.canceled.push(...state.queue);state.queue=[];},
    });
    Object.defineProperty(engine,"paused",{get:()=>state.paused});
    Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:TestUtterance});
    Object.defineProperty(window,"speechSynthesis",{configurable:true,value:engine});
    window.__bookSpeechFixture=state;
  });
  await goto(q,"/b/BC-SMP7-FANTASI-MODEL");
  await q.getByRole("heading",{name:"Simakan dengan suara perangkat"}).waitFor();
  const audio=q.getByRole("region",{name:"Simakan suara perangkat"});
  await audio.getByRole("button",{name:"Bacakan"}).click();
  await q.waitForFunction(()=>window.__bookSpeechFixture.spoken.length===1);
  await audio.getByRole("button",{name:"Jeda"}).click();
  await audio.getByLabel("Edisi buku",{exact:true}).selectOption("K");
  assert.equal(await audio.getByLabel("Edisi buku",{exact:true}).inputValue(),"K");
  await audio.getByRole("button",{name:"Bacakan"}).click();
  await q.waitForFunction(()=>window.__bookSpeechFixture.spoken.length===2);
  const texts=await q.evaluate(()=>window.__bookSpeechFixture.spoken.slice());
  assert.notEqual(texts[0],texts[1],"edition changes must start different script");
  await q.evaluate(()=>window.__bookSpeechFixture.canceled[0]?.onend?.());
  assert.equal(await q.evaluate(()=>window.__bookSpeechFixture.spoken.length),2,"stale canceled callback ignored");
  await audio.getByRole("button",{name:"Jeda"}).click();
  await audio.getByRole("button",{name:"Berhenti"}).click();
  await audio.getByRole("button",{name:"Bacakan"}).click();
  await q.waitForFunction(()=>window.__bookSpeechFixture.spoken.length===3);
  assert.equal(await q.evaluate(()=>window.__bookSpeechFixture.spoken[2]),texts[1],"restart uses current edition");
  assert.equal(await q.evaluate(()=>window.__bookSpeechFixture.queue.every(u=>u.voice?.localService===true)),true);
  await audio.getByRole("button",{name:"Berhenti"}).click();
  await width(q,"buku-audio-edisi");
  await qc.close();
  stage("printed SMP/SMA QR guest entry preserves exact target; SMA real password login, media playback and edition audio UI");
  const tc = await context(); const t = await tc.newPage(); t.setDefaultTimeout(45000);
  await goto(t, qr); await exactLogin(t, qr);
  await t.waitForFunction(() => [...document.querySelectorAll("a")].some(a => a.textContent.trim()==="Daftar" && a.getAttribute("href")?.includes("next=%2Fb%2FBC-K4-B1-08")));
  assert.match(await t.getByRole("link", { name: "Daftar", exact: true }).getAttribute("href"), /next=%2Fb%2FBC-K4-B1-08/);
  await t.getByLabel("Email", { exact: true }).fill(teacherEmail);
  await t.getByLabel("Kata Sandi", { exact: true }).fill(password);
  await t.getByRole("button", { name: "Masuk", exact: true }).click();
  await ready(t); await width(t, "teacher-ready"); stage("guest QR → login exact next → existing teacher (actual password)");
  await goto(t, "/b/BC-K4-B1-03");
  await t.getByText(/Rekaman belum tersedia/).waitFor();
  await t.getByRole("heading",{name:"Simakan dengan suara perangkat"}).waitFor();
  await goto(t,"/b/BC-K1-B1-09");
  await t.getByRole("heading",{name:"Video pendamping visual"}).waitFor();
  const sdHead=await tc.request.head(web+"/api/buku/media/BC-K1-B1-09");
  assert.equal(sdHead.status(),200);
  assert.equal(sdHead.headers()["content-type"],"video/mp4");
  const directPrivatePath=await tc.request.get(web+"/assets/buku-video/BC-K1-B1-09.mp4",{maxRedirects:0});
  assert.ok(!(directPrivatePath.headers()["content-type"]??"").includes("video/mp4"));
  await width(t,"sd-visual");
  await goto(t, "/b/BC-K1-B1-01");
  await t.getByText(/Pendamping mandiri tersedia di atas|Materi digitalnya belum tersedia/).waitFor();
  await goto(t, "/b/BC-K4-B6-99");
  await t.getByRole("heading", { name: "Kode belum ditemukan" }).waitFor();
  await goto(t, "/b?kode=not-a-code");
  await t.getByRole("alert").filter({ hasText: /Periksa penulisan kode/ }).waitFor();
  await width(t, "index-invalid"); stage("recording pending, registered-unfilled, unknown, invalid code");
  for (const [code, seri, kelas] of [
    ["BC-SMP9-PERCOBAAN-VIDEO", "Jelajah Kata", 9],
    ["BC-SMA11-CERAMAH-VIDEO", "Cakrawala Kata", 11],
  ]) {
    await goto(t, "/b?kode=" + code.toLowerCase());
    await t.waitForURL(u => u.pathname === "/b/" + code);
    await t.getByText(seri + " · Kelas " + kelas, {exact:true}).waitFor();
    await t.getByRole("heading",{name:"Video pendamping visual"}).waitFor();
    await width(t, "menengah-" + kelas);
    await t.getByRole("link",{name:"Cari kode kelas " + kelas}).click();
    await t.waitForURL(u => u.pathname === "/b" && u.searchParams.get("kelas") === String(kelas));
    assert.equal(await t.locator("#filter-kelas").inputValue(),String(kelas));
    await width(t,"menengah-indeks-" + kelas);
  }
  // The same route must expose disabled controls in server HTML, not clickable
  // controls whose events can be lost before hydration on a slow handset.
  const coldActivity=await tc.request.get(web+"/b/BC-SMA11-CERAMAH-GAME");
  assert.equal(coldActivity.status(),200);
  assert.match(await coldActivity.text(),/<fieldset\b[^>]*data-aktivitas-ready="false"[^>]*disabled=""[^>]*>/,"SSR game controls must be disabled until client readiness");
  await goto(t,"/b/BC-SMA11-CERAMAH-GAME");
  const activity=t.getByRole("region",{name:"Aktivitas mandiri"});
  await activity.locator('fieldset[data-aktivitas-ready="true"]').waitFor();
  await activity.getByText(/Ronde 1 dari/).waitFor();
  assert.equal(await activity.getAttribute("aria-busy"),"false");
  const order=activity.getByRole("list",{name:"Urutan pilihan"});
  const checkOrder=activity.getByRole("button",{name:"Periksa susunan",exact:true});
  const cards=[
    "Selamat pagi. Pernahkah kalian gagal meminjam buku karena belum dikembalikan?",
    "Catatan perpustakaan menunjukkan beberapa buku belum kembali sesuai jadwal.",
    "Karena itu, mari kita kembalikan buku tepat waktu agar semua bisa membaca.",
  ];
  assert.equal(await checkOrder.isEnabled(),false);
  for (const [i,card] of cards.entries()) {
    const available=activity.getByRole("button",{name:card,exact:true});
    const selected=order.getByRole("button",{name:`${i+1}. ${card}`,exact:true});
    await available.click();
    await selected.waitFor(); // Catch a lost event at the click where it happened.
    assert.equal(await order.getByRole("button").count(),i+1);
    if(i===0){
      await selected.click();
      await order.getByText("Belum ada kartu terpilih.",{exact:true}).waitFor();
      assert.equal(await checkOrder.isEnabled(),false);
      await available.click();
      await selected.waitFor();
      assert.equal(await order.getByRole("button").count(),1);
    }
    assert.equal(await checkOrder.isEnabled(),i===cards.length-1);
  }
  await checkOrder.click();
  await activity.getByText("Tepat!",{exact:true}).waitFor();
  await width(t,"buku-gim-susun");
  await goto(t,"/b/BC-SMA12-TKA-A");
  const mock=t.getByRole("region",{name:"Latihan TKA pendamping"});
  await mock.getByText("30 soal · 75 menit",{exact:true}).waitFor();
  const writes=[];
  const listenWrites=r=>{
    if(!["POST","PUT","PATCH","DELETE"].includes(r.method()))return;
    const url=new URL(r.url());
    // The existing authenticated shell has a presence heartbeat. Permit only
    // its exact local route and pathname-only payload, not arbitrary writes.
    if(r.method()==="POST"&&url.origin===web&&url.pathname==="/api/presence/heartbeat"&&!url.search){
      try {
        const payload=r.postDataJSON();
        if(payload&&Object.keys(payload).length===1&&typeof payload.pathname==="string"&&payload.pathname==="/b/BC-SMA12-TKA-A")return;
      } catch {}
    }
    writes.push(url.origin+url.pathname);
  };
  t.on("request",listenWrites);
  await mock.getByRole("button",{name:"Mulai latihan"}).click();
  await mock.getByText("Soal 1 dari 30",{exact:true}).waitFor();
  assert.match(await mock.getByRole("timer").innerText(),/^(74:5[0-9]|75:00)$/);
  const testPackage=JSON.parse(readFileSync("lib/buku/tka-dummy-packages.json","utf8"))["BC-SMA12-TKA-A"];
  await mock.getByText("Daftar nomor soal",{exact:true}).click();
  for(const tipe of ["PG","PGK","KATEGORI"]){
    const i=testPackage.questions.findIndex(q=>q.tipe===tipe);
    const q=testPackage.questions[i];
    await mock.getByRole("button",{name:new RegExp("^Soal "+(i+1)+",")}).click();
    await mock.getByText("Soal "+(i+1)+" dari 30",{exact:true}).waitFor();
    if(tipe==="PG"||tipe==="PGK"){
      for(const jawaban of q.jawaban)await mock.getByRole(tipe==="PG"?"radio":"checkbox",{name:String.fromCharCode(65+jawaban)+". "+q.pilihan[jawaban],exact:true}).check();
    } else {
      for(let j=0;j<3;j++)await mock.getByRole("group",{name:(j+1)+". "+q.pilihan[j],exact:true}).getByRole("radio",{name:q.jawaban[j]===0?"Benar":"Salah",exact:true}).check();
    }
  }
  await mock.getByText("3 dari 30 dijawab lengkap",{exact:false}).waitFor();
  await mock.getByRole("checkbox",{name:"Ragu-ragu"}).check();
  await mock.getByRole("button",{name:"Akhiri latihan"}).click();
  await mock.getByRole("button",{name:"Lanjutkan latihan"}).click();
  await mock.getByRole("button",{name:"Akhiri latihan"}).click();
  await mock.getByRole("button",{name:"Ya, akhiri"}).click();
  await t.getByRole("heading",{name:"Latihan selesai"}).waitFor();
  await t.getByText("3 / 30 soal tepat",{exact:true}).waitFor();
  assert.deepEqual(writes,[],"book mock must not send answers or grades");
  t.off("request",listenWrites);
  await width(t,"buku-tka-mandiri");
  for(const code of ["BC-K6-S1-01","BC-K6-S2-01"]){
    await goto(t,"/b/"+code);
    const pilih=t.getByRole("region",{name:"Pilihan latihan TKA kelas VI"});
    await pilih.getByRole("button",{name:"Pilih Paket A"}).waitFor();
    await pilih.getByRole("button",{name:"Pilih Paket B"}).waitFor();
    await pilih.getByRole("button",{name:"Pilih Paket A"}).click();
    const sdMock=pilih.getByRole("region",{name:"Latihan TKA pendamping"});
    await sdMock.getByText("30 soal · 75 menit",{exact:true}).waitFor();
    await sdMock.getByRole("button",{name:"Mulai latihan"}).click();
    await sdMock.getByText("Soal 1 dari 30",{exact:true}).waitFor();
    await sdMock.getByRole("radio").first().check();
    await sdMock.getByRole("checkbox",{name:"Ragu-ragu"}).check();
    await width(t,"buku-tka-sd-"+code);
    t.once("dialog",d=>d.accept());
    await pilih.getByRole("button",{name:"Pilih paket lain"}).click();
    await pilih.getByRole("button",{name:"Pilih Paket B"}).click();
    await sdMock.getByRole("button",{name:"Mulai latihan"}).click();
    await sdMock.getByText("Soal 1 dari 30",{exact:true}).waitFor();
    assert.equal(await sdMock.getByRole("radio").first().isChecked(),false);
    assert.equal(await sdMock.getByRole("checkbox",{name:"Ragu-ragu"}).isChecked(),false);
  }
  // Regression: baseline index links navigated away even while an attempt was active.
  // The dialog event is mandatory; on the old code this expectation times out.
  async function confirmDiscard(button,accept,text,keyboard=false){
    const observed=t.waitForEvent("dialog",{timeout:10000}).then(async dialog=>{
      const actual=dialog.message();
      assert.equal(dialog.type(),"confirm");
      if(accept)await dialog.accept();else await dialog.dismiss();
      return actual;
    });
    const [,actual]=await Promise.all([keyboard?button.press("Enter"):button.click(),observed]);
    assert.equal(actual,text);
  }
  const timeSeconds=label=>{const [m,s]=label.split(":").map(Number);return m*60+s};
  const indexWarning="Kembali ke indeks? Jawaban latihan yang sedang berjalan akan terhapus.";
  // Pre-start should not warn, and the user's normal navigation is unchanged.
  await goto(t,"/b/BC-SMP9-TKA-A");
  await t.getByRole("button",{name:"Mulai latihan"}).waitFor();
  let unexpectedDialog=false;
  const rejectUnexpected=async d=>{unexpectedDialog=true;await d.dismiss()};
  t.on("dialog",rejectUnexpected);
  await t.getByRole("link",{name:"Kembali ke indeks"}).click();
  await t.waitForURL(u=>u.pathname==="/b");
  t.off("dialog",rejectUnexpected);
  assert.equal(unexpectedDialog,false,"no exit confirmation before the attempt starts");

  for(const code of ["BC-K6-S1-01","BC-K6-S2-01","BC-SMP9-TKA-A","BC-SMA12-TKA-A"]){
    await goto(t,"/b/"+code);
    const vi=code.startsWith("BC-K6-");
    const picker=t.getByRole("region",{name:"Pilihan latihan TKA kelas VI"});
    if(vi)await picker.getByRole("button",{name:"Pilih Paket A"}).click();
    const attempt=t.getByRole("region",{name:"Latihan TKA pendamping"});
    const exitWrites=[];
    const monitor=r=>{
      if(!["POST","PUT","PATCH","DELETE"].includes(r.method()))return;
      const url=new URL(r.url());
      if(r.method()==="POST"&&url.origin===web&&url.pathname==="/api/presence/heartbeat"&&!url.search){
        try {
          const body=r.postDataJSON();
          if(body&&Object.keys(body).length===1&&["/b/"+code,"/b"].includes(body.pathname))return;
        } catch {}
      }
      exitWrites.push(url.origin+url.pathname);
    };
    t.on("request",monitor);
    try{
      await attempt.getByRole("button",{name:"Mulai latihan"}).click();
      // Immediate next user event after starting, before any answer or explicit state wait.
      await confirmDiscard(t.getByRole("link",{name:"Kembali ke indeks"}),false,indexWarning,true);
      await attempt.getByText("Soal 1 dari 30",{exact:true}).waitFor();
      const marked=attempt.getByRole("radio").first();
      const flag=attempt.getByRole("checkbox",{name:"Ragu-ragu"});
      await marked.check();await flag.check();
      if(vi){
        await confirmDiscard(picker.getByRole("button",{name:"Pilih paket lain"}),false,"Kembali ke pilihan paket? Jawaban latihan saat ini akan terhapus.");
        assert.equal(await marked.isChecked(),true,"cancel package switch preserves answer");
        assert.equal(await flag.isChecked(),true,"cancel package switch preserves flag");
      }
      await attempt.getByRole("button",{name:"Berikutnya"}).click();
      await attempt.getByText("Soal 2 dari 30",{exact:true}).waitFor();
      const before=timeSeconds(await attempt.getByRole("timer").innerText());
      const link=t.getByRole("link",{name:"Kembali ke indeks"});
      if(code==="BC-K6-S1-01"){
        // Headless Chromium Ctrl+click did not emit a popup for this context.
        // Instead assert the real hydrated anchor permits browser-default navigation
        // for modifier/blank targets; a late window listener suppresses only the
        // browser's default action after the application click handlers have run.
        unexpectedDialog=false;
        t.on("dialog",rejectUnexpected);
        const nativeDefault=await link.evaluate(anchor=>{
          function probe(ctrlKey){
            let allowed=null;
            const observe=event=>{allowed=!event.defaultPrevented;event.preventDefault()};
            window.addEventListener("click",observe,{once:true});
            try{anchor.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,ctrlKey,button:0}));}
            finally{window.removeEventListener("click",observe);}
            return allowed;
          }
          const prior=anchor.getAttribute("target");
          try{
            const modified=probe(true);
            anchor.setAttribute("target","_blank");
            return {modified,blank:probe(false)};
          }finally{if(prior===null)anchor.removeAttribute("target");else anchor.setAttribute("target",prior);}
        });
        t.off("dialog",rejectUnexpected);
        assert.deepEqual(nativeDefault,{modified:true,blank:true},"native default permitted for modified/new-tab navigation");
        assert.equal(unexpectedDialog,false,"modified/new-tab navigation never prompts");
        assert.equal(new URL(t.url()).pathname,"/b/"+code);
        await attempt.getByText("Soal 2 dari 30",{exact:true}).waitFor();
      }
      await confirmDiscard(link,false,indexWarning,true);
      assert.equal(new URL(t.url()).pathname,"/b/"+code);
      await attempt.getByText("Soal 2 dari 30",{exact:true}).waitFor();
      await attempt.getByText("1 dari 30 dijawab lengkap",{exact:false}).waitFor();
      // Absolute timer remains live; wait for the next elapsed second.
      await t.waitForFunction(previous=>{
        const label=document.querySelector('[role="timer"]')?.textContent?.trim();
        if(!label)return false;
        const [m,s]=label.split(":").map(Number);return m*60+s<previous;
      },before,{timeout:5000});
      await attempt.getByRole("button",{name:"Sebelumnya"}).click();
      await attempt.getByText("Soal 1 dari 30",{exact:true}).waitFor();
      assert.equal(await marked.isChecked(),true,"cancel index exit preserves answer");
      assert.equal(await flag.isChecked(),true,"cancel index exit preserves flag");
      await width(t,"buku-tka-exit-"+code);
      // Footer link also guards an active attempt during its own end confirmation.
      await attempt.getByRole("button",{name:"Akhiri latihan"}).click();
      await attempt.getByRole("button",{name:"Ya, akhiri"}).waitFor();
      await confirmDiscard(t.getByRole("link",{name:vi?"Cari kode lain":"Cari kode kelas "+(code.startsWith("BC-SMP")?9:12)}),true,indexWarning);
      await t.waitForURL(u=>u.pathname==="/b");
      assert.deepEqual(exitWrites,[],"discard/cancel must not send answers, grades or flags");
    }finally{t.off("request",monitor)}
  }
  // After completing the attempt the ordinary index link must never warn.
  await goto(t,"/b/BC-SMA12-TKA-A");
  const doneAttempt=t.getByRole("region",{name:"Latihan TKA pendamping"});
  await doneAttempt.getByRole("button",{name:"Mulai latihan"}).click();
  await doneAttempt.getByRole("button",{name:"Akhiri latihan"}).click();
  await doneAttempt.getByRole("button",{name:"Ya, akhiri"}).click();
  // Immediate next user event after finishing; no explicit result render wait.
  unexpectedDialog=false;
  t.on("dialog",rejectUnexpected);
  await t.getByRole("link",{name:"Kembali ke indeks"}).click();
  await t.waitForURL(u=>u.pathname==="/b");
  t.off("dialog",rejectUnexpected);
  assert.equal(unexpectedDialog,false,"no exit confirmation after completion");
  stage("TKA VI/IX/XII active exit confirmation, cancel state & timer, and no attempt writes");
  await goto(t,"/b/BC-SMA11-CERAMAH-BAB");
  await t.getByRole("link",{name:"Buka Panduan Guru sesuai tema"}).waitFor();
  assert.equal(await t.getByRole("link",{name:"Buka Panduan Guru sesuai tema"}).getAttribute("href"),"/guru/panduan-guru/xi-ceramah");
  await goto(t,"/b/BC-SMA11-CERAMAH-AI");
  const nara=t.getByRole("link",{name:"Buka NARA dengan topik buku"});
  assert.equal(await nara.getAttribute("href"),"/guru/ai-bc?buku=BC-SMA11-CERAMAH-AI");
  await nara.click();
  await t.waitForURL(u=>u.pathname==="/guru/ai-bc"&&u.searchParams.get("buku")==="BC-SMA11-CERAMAH-AI");
  await t.waitForFunction(()=>[...document.querySelectorAll("textarea")].some(x=>x.value.includes("kelas 11")&&x.value.includes("BC-SMA11-CERAMAH-AI")));
  await goto(t,"/b/BC-SMP9-NOT-REGISTERED");
  await t.getByRole("heading",{name:"Kode belum ditemukan"}).waitFor();
  stage("SMP/SMA member lookup, exact source heading, honest missing media, index filter, mobile widths and unknown QR");
  assert.equal((await db.user.findUnique({where:{supabaseId:teacherId}})).role,"GURU");

  // Keep this authenticated, unrelated identity for cross-account isolation checks below.
  const sc = await context(); const s = await sc.newPage(); s.setDefaultTimeout(45000);
  const tokenParams = new URLSearchParams({ token_hash: hashed, type: "signup", next: qr });
  await goto(s, "/auth/callback?" + tokenParams);
  await s.waitForURL((u) => u.pathname === "/auth/pilih-peran" && u.searchParams.get("next") === qr, { timeout: 60000 });
  await s.getByRole("radio", { name: /^Murid/ }).click();
  await s.getByRole("button", { name: "LANJUTKAN" }).click();
  const pendingNotice = () => s.getByText("Pendaftaran diterima. Akun sementara menunggu persetujuan wali.", { exact: true }).waitFor();
  await pendingNotice();
  await s.evaluate(() => Object.defineProperty(navigator,"share",{configurable:true,value:async (data)=>{window.__guardianShare=data.text;}}));
  await s.getByRole("button",{name:"Bagikan ke orang tua"}).click();
  const shared = await s.evaluate(()=>window.__guardianShare);
  assert.ok(shared.includes("https://www.bahasacerdas.com/auth/guardian-consent") && shared.includes(studentId));
  assert.ok(!shared.includes(studentEmail));
  assert.equal(await db.user.findUnique({ where:{supabaseId:studentId} }), null);
  // Real Auth metadata is UI-only; no application User/role or access until grant.
  const pendingIdentity = await admin.auth.admin.getUserById(studentId);
  assert.ifError(pendingIdentity.error);
  assert.equal(pendingIdentity.data.user.user_metadata.bc_pending_student_registration, true);
  await s.getByRole("link", { name: "Coba latihan tanpa akun" }).click();
  await s.waitForURL((u) => u.pathname === "/belajar-dulu" && u.searchParams.get("next") === qr);
  await s.getByRole("link", { name: "Kembali ke pendaftaran" }).click();
  await s.waitForURL((u) => u.pathname === "/auth/pilih-peran" && u.searchParams.get("next") === qr);
  await pendingNotice();
  await s.reload({ waitUntil: "domcontentloaded" });
  await pendingNotice();
  assert.equal(await db.user.findUnique({ where:{supabaseId:studentId} }), null);
  await sc.clearCookies();
  await goto(s, qr); await exactLogin(s, qr);
  await s.getByLabel("Email", { exact: true }).fill(studentEmail);
  await s.getByLabel("Kata Sandi", { exact: true }).fill(password);
  await s.getByRole("button", { name: "Masuk", exact: true }).click();
  await s.waitForURL((u) => u.pathname === "/auth/pilih-peran" && u.searchParams.get("next") === qr);
  await pendingNotice();
  assert.equal(await db.user.findUnique({ where:{supabaseId:studentId} }), null);
  assert.equal((await sc.request.post(web+"/api/auth/guardian-link-requests", {data:{studentReference:existingGuardianId}})).status(), 403);
  // The real guardian submits a link request inside the app. Neither the
  // request nor the review grants access. Only the independently authenticated
  // guardian can decide on the already reviewed relationship.
  const pc = await context(); const pw = await pc.newPage();
  await goto(pw, "/auth/guardian-consent");
  await pw.getByText("Sudah punya akun? Masuk dengan kata sandi", {exact:true}).click();
  await pw.getByLabel("Alamat email").fill(guardianEmail);
  await pw.getByLabel("Kata sandi").fill(password);
  await pw.getByRole("button", { name: "Masuk sebagai wali" }).click();
  await pw.getByLabel("Kode akun murid", { exact:true }).waitFor();
  assert.equal((await (await pc.request.get(web+"/api/auth/guardian-consent")).json()).guardianReference, existingGuardianId);
  await pc.close();

  // Real first-time adult: own email -> actual GoTrue verification via a
  // captured local SMTP message -> same page without User row/password/role.
  const wc = await context(); const w = await wc.newPage(); w.setDefaultTimeout(45000);
  await w.route(gotrue+"/verify**", r => r.continue());
  await goto(w, "/auth/guardian-consent");
  assert.equal(await w.getByRole("link", {name:"Daftar dengan peran yang sesuai"}).count(), 0);
  await w.getByLabel("Email orang tua atau wali").fill(newGuardianEmail);
  await w.getByRole("button", {name:"Kirim tautan verifikasi"}).click();
  await w.getByText("Periksa email Anda", {exact:false}).waitFor();
  let captured;
  for(let i=0;i<30;i++) {
    const messages = await (await fetch("http://127.0.0.1:58025/api/v1/messages")).json();
    captured = messages.messages?.find(m => m.To?.some(t => t.Address === newGuardianEmail));
    if(captured) break;
    await sleep(500);
  }
  assert.ok(captured, "Synthetic guardian email not captured");
  const mail = await (await fetch("http://127.0.0.1:58025/api/v1/message/"+encodeURIComponent(captured.ID))).json();
  const link = [...String(mail.HTML || "").matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll("&amp;","&")).find(value=>value.startsWith(gotrue+"/verify?"));
  assert.ok(link, "Local verification link absent");
  const callback = new URL(new URL(link).searchParams.get("redirect_to"));
  assert.ok(callback.origin === web && callback.pathname === "/auth/callback" && callback.searchParams.get("guardian") === "1" && callback.searchParams.get("next") === "/auth/guardian-consent");
  await w.goto(link,{waitUntil:"domcontentloaded",timeout:90000});
  await w.waitForURL(u=>u.pathname === "/auth/guardian-consent" && !u.searchParams.has("error"));
  await w.getByLabel("Kode akun murid", {exact:true}).waitFor();
  const verified = await wc.request.get(web+"/api/auth/guardian-consent");
  assert.equal(verified.status(),200);
  const guardianId = (await verified.json()).guardianReference;
  assert.ok(guardianId && guardianId !== studentId && guardianId !== existingGuardianId);
  ids.push(guardianId);
  assert.equal(await db.user.findUnique({where:{supabaseId:guardianId}}),null);
  assert.equal((await db.studentGuardianConsent.findMany({where:{guardianAuthId:guardianId}})).length, 0);
  stage("first-time guardian email link -> verified Auth identity, no application User or consent");
  await w.getByLabel("Kode akun murid", { exact: true }).fill(studentId);
  let droppedStatusRead = false;
  await w.route("**/api/auth/guardian-link-requests", async route => {
    if (route.request().method() === "GET" && !droppedStatusRead) {
      droppedStatusRead = true;
      return route.fulfill({ status: 503, json: { error: "Synthetic lost status read" } });
    }
    return route.continue();
  });
  await w.getByRole("button", { name: "Ajukan penautan" }).click();
  await w.getByText("Permintaan diterima untuk diperiksa. Ini belum merupakan persetujuan.", { exact: true }).waitFor();
  await w.getByText("Status terbaru belum dapat dimuat. Pilih Periksa penautan, tidak perlu mengajukan kembali.", { exact: true }).waitFor();
  assert.ok(droppedStatusRead);
  assert.equal(await w.getByRole("button", { name: "Ajukan penautan" }).count(), 0);
  await w.getByRole("button", { name: "Periksa penautan" }).click();
  await w.getByText("Menunggu pemeriksaan", { exact: true }).waitFor();
  const request = await db.guardianLinkRequest.findUnique({ where: { studentAuthId_guardianAuthId: { studentAuthId: studentId, guardianAuthId: guardianId } } });
  assert.ok(request && request.status === "PENDING");
  assert.equal(await db.studentGuardianConsent.findUnique({where:{studentAuthId:studentId}}), null);
  assert.equal(await db.user.findUnique({where:{supabaseId:studentId}}), null);
  const duplicate = await wc.request.post(web + "/api/auth/guardian-link-requests", {data:{studentReference:studentId}});
  assert.equal(duplicate.status(), 202);
  assert.equal((await duplicate.json()).request.id, request.id);
  assert.equal(await db.guardianLinkRequest.count({where:{studentAuthId:studentId}}), 1);
  const ownCode = await wc.request.post(web+"/api/auth/guardian-link-requests", {data:{studentReference:guardianId}});
  assert.equal(ownCode.status(), 400);
  const unrelated = await tc.request.get(web+"/api/auth/guardian-link-requests");
  assert.equal(unrelated.status(), 200);
  assert.deepEqual((await unrelated.json()).requests, []);
  const randomReference = randomUUID();
  const randomRequest = await tc.request.post(web+"/api/auth/guardian-link-requests", {data:{studentReference:randomReference}});
  assert.equal(randomRequest.status(), 202); // generic response does not reveal whether the code belongs to any user
  const randomId = (await randomRequest.json()).request.id;
  assert.equal(await db.studentGuardianConsent.findUnique({where:{studentAuthId:randomReference}}), null);
  const denied = await wc.request.get(web + "/api/admin/guardian-link-requests");
  assert.ok([401,403].includes(denied.status()));
  const selfGrant = await wc.request.post(web + "/api/auth/guardian-consent", {data:{studentAuthId:studentId,decision:"grant",noticeVersion:"2026-11-17-v1"}});
  assert.equal(selfGrant.status(), 404);
  const ac = await context();
  const adminLogin = await ac.request.post(web+"/api/auth/login", {data:{email:reviewerEmail,password}});
  assert.equal(adminLogin.status(), 200);
  const adminList = await ac.request.get(web+"/api/admin/guardian-link-requests");
  assert.equal(adminList.status(), 200);
  assert.ok((await adminList.json()).requests.some(row => row.id === request.id));
  const review = {requestId:request.id, decision:"link", studentAuthLabel:"Synthetic P12", reviewReference:"qa-only-p12", verifiedUntil:new Date(Date.now()+3600000).toISOString(), ageChecked:true, guardianRelationshipChecked:true};
  const invalidIdentity = await ac.request.post(web+"/api/admin/guardian-link-requests", {data:{...review,requestId:randomId,guardianAuthorityChecked:true}});
  assert.equal(invalidIdentity.status(), 422);
  assert.equal(await db.studentGuardianConsent.findUnique({where:{studentAuthId:randomReference}}), null);
  const incomplete = await ac.request.post(web+"/api/admin/guardian-link-requests", {data:review});
  assert.equal(incomplete.status(), 400);
  const linked = await ac.request.post(web+"/api/admin/guardian-link-requests", {data:{...review,guardianAuthorityChecked:true}});
  assert.equal(linked.status(), 201);
  assert.equal((await db.studentGuardianConsent.findUnique({where:{studentAuthId:studentId}})).status, "PENDING");
  assert.equal(await db.user.findUnique({where:{supabaseId:studentId}}), null);
  const replay = await ac.request.post(web+"/api/admin/guardian-link-requests", {data:{...review,guardianAuthorityChecked:true}});
  assert.equal(replay.status(), 409);

  // Expire a fabricated request, then prove cleanup cannot alter actual linkage.
  await db.guardianLinkRequest.update({where:{id:randomId},data:{expiresAt:new Date(Date.now()-1000)}});
  const expiredReview = await ac.request.post(web+"/api/admin/guardian-link-requests", {data:{...review,requestId:randomId,guardianAuthorityChecked:true}});
  assert.equal(expiredReview.status(), 409);
  const unseenExpired = await tc.request.get(web+"/api/auth/guardian-link-requests");
  assert.deepEqual((await unseenExpired.json()).requests, []);
  assert.equal((await ac.request.get(web+"/api/cron/guardian-link-cleanup")).status(), 401);
  assert.equal((await ac.request.get(web+"/api/cron/guardian-link-cleanup",{headers:{Authorization:"Bearer invalid"}})).status(), 401);
  assert.ok(await db.guardianLinkRequest.findUnique({where:{id:randomId}}));
  const cleanup = await ac.request.get(web+"/api/cron/guardian-link-cleanup",{headers:{Authorization:"Bearer "+cronSecret}});
  assert.equal(cleanup.status(), 200);
  assert.equal((await cleanup.json()).removed, 1);
  assert.equal(await db.guardianLinkRequest.findUnique({where:{id:randomId}}), null);
  assert.equal((await db.guardianLinkRequest.findUnique({where:{id:request.id}})).status, "LINKED");
  assert.equal((await db.studentGuardianConsent.findUnique({where:{studentAuthId:studentId}})).status, "PENDING");
  await ac.close();
  stage("self/unauthenticated/second-account isolation, fabricated code, expiry, cron auth and bounded cleanup");
  await w.reload({waitUntil:"domcontentloaded"});
  await w.getByRole("button", {name:"Berikan persetujuan"}).waitFor();
  let dropDecisionGet = true;
  let decisionPosts = 0;
  await w.route("**/api/auth/guardian-consent", async route => {
    if (route.request().method() === "POST") { decisionPosts++; return route.continue(); }
    if (route.request().method() === "GET" && dropDecisionGet) {
      dropDecisionGet = false;
      return route.fulfill({status:503,json:{error:"Synthetic lost decision read"}});
    }
    return route.continue();
  });
  await w.getByRole("button", {name:"Berikan persetujuan"}).click();
  await w.getByText("Keputusan tersimpan.", {exact:true}).waitFor();
  await w.getByRole("button", {name:"Periksa status"}).waitFor();
  assert.ok(await w.getByRole("button", {name:"Berikan persetujuan"}).isDisabled());
  await w.getByRole("button", {name:"Periksa status"}).click();
  await w.getByText("Disetujui", {exact:true}).waitFor();
  assert.equal(decisionPosts,1);
  assert.equal((await db.studentGuardianConsent.findUnique({where:{studentAuthId:studentId}})).status, "GRANTED");
  const otherGrant = await tc.request.post(web+"/api/auth/guardian-consent",{data:{studentAuthId:studentId,decision:"grant",noticeVersion:"2026-11-17-v1"}});
  assert.equal(otherGrant.status(),404);
  await tc.close();
  await wc.close();
  stage("in-app guardian request → review checks → pending link → genuine guardian decision; no email or automatic access");
  await s.getByRole("button", { name: "Periksa persetujuan" }).click();
  await ready(s); await width(s, "student-ready");
  assert.equal((await db.user.findUnique({where:{supabaseId:studentId}})).role,"MURID");
  stage("actual GoTrue token confirmation → explicit role → pending consent denied → granted consent returns to QR");
  await db.studentGuardianConsent.update({where:{studentAuthId:studentId}, data:{status:"REVOKED",decidedAt:new Date()}});
  await goto(s, qr); await exactLogin(s, qr);
  assert.equal(await s.getByText("Kode:", { exact: false }).count(),0);
  stage("same browser session denied after guardian revocation");
  await sc.clearCookies();
  await goto(s, qr); await exactLogin(s, qr); stage("stale/missing session returns to exact QR login");
  await sc.close();

  const fc = await context(); const f = await fc.newPage();
  for (const route of ["/auth/callback", "/api/auth/callback"]) {
    await goto(f, route + "?" + new URLSearchParams({ code:"invalid-synthetic-code",next:qr }));
    await exactLogin(f, qr);
  }
  await fc.close();
  stage("actual failed OAuth exchange returns safely; no Google or real email contacted");
} finally {
  if (browser) await browser.close();
  if (next) { next.kill(); }
  await db.$disconnect();
  // Containers themselves are disposable; no real data. Remove only IDs created by fixture.
  for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => {});
  proxy.closeAllConnections();
  proxy.close();
}

