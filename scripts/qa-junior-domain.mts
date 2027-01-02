// Synthetic local browser contract. Run only against the disposable DB below.
import assert from "node:assert/strict";
import { PrismaClient, type Role } from "@prisma/client";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { currentJuniorSchoolYear } from "../lib/arena-junior/domain";
import { E2E_SESSION_COOKIE, signE2eSession } from "../lib/auth/e2e-local";

const dbUrl = process.env.DATABASE_URL || "";
const d = new URL(dbUrl);
const base = "http://junior.localhost:3176";
if (d.hostname !== "127.0.0.1" || d.port !== "55697" || d.pathname !== "/junior_domain" || dbUrl !== process.env.DIRECT_URL || process.env.E2E_LOCAL_AUTH !== "1" || process.env.NODE_ENV === "production") throw Error("Disposable fixture only");
const password = process.env.E2E_LOCAL_PASSWORD || "";
assert.ok(password);
const db = new PrismaClient();
console.log("QA launch");
const browser = await chromium.launch({executablePath:"/tmp/chromium",args:["--no-sandbox","--disable-dev-shm-usage","--host-resolver-rules=MAP junior.localhost 127.0.0.1"]});
console.log("Browser launched");
const output="/tmp/junior-domain-qa";mkdirSync(output,{recursive:true});
let checks=0;
function check(label:string,ok:unknown){assert.ok(ok,label);console.log("PASS",label);checks++}
try {
  assert.equal(await db.user.count(),0);
  console.log("DB fixture empty");
  for(const [key,role,isFounder] of [["founder","GURU",true],["teacher","GURU",false],["admin","ADMIN",false],["student","MURID",false],["public","UMUM",false]] as [string,Role,boolean][])
    await db.user.create({data:{supabaseId:"e2e-local-junior-domain-"+key,email:key+"@e2e.bahasacerdas.local",fullName:"Uji "+key,emailConfirmed:true,onboarded:true,role,isFounder}});
  const teacherEnabled=process.env.JUNIOR_TEACHER_HOME_ENABLED==="1";
  const brandEnabled=process.env.ARENA_JUNIOR_BRAND_ART_ENABLED==="true";
  let foreignId="";
  if(teacherEnabled){
    const teacher=await db.user.findUniqueOrThrow({where:{supabaseId:"e2e-local-junior-domain-teacher"}});
    const founder=await db.user.findUniqueOrThrow({where:{supabaseId:"e2e-local-junior-domain-founder"}});
    const year=currentJuniorSchoolYear();
    for(const [name,grade,tahunAjaran,accessCode,isActive] of [["Kelas Uji I","I",year,"FixtureOwn1",true],["SMP Uji","VII",year,"FixtureOwn2",true],["Kelas Lama","VI","2000/2001","FixtureOwn3",true],["Kelas Nonaktif","II",year,"FixtureOwn4",false]] as const)
      await db.group.create({data:{name,grade,tahunAjaran,accessCode,isActive,teacherId:teacher.id}});
    foreignId=(await db.group.create({data:{name:"Kelas Guru Lain",grade:"I",tahunAjaran:year,accessCode:"FixtureForeign1",teacherId:founder.id}})).id;
  }
  console.log("Fixture accounts ready");
  const anon=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const page=await anon.newPage();page.setDefaultTimeout(60000);
  const errors:string[]=[];page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE_ERROR",e.message)});
  page.on("console",m=>{if(m.type()==="error")console.log("BROWSER_CONSOLE",m.text())});
  console.log("Open Junior landing");
  const result=await page.goto(base,{waitUntil:"domcontentloaded",timeout:120000});
  await page.getByRole("heading",{name:"Serunya belajar bahasa!"}).waitFor();
  check("Junior exact Host root renders dedicated landing",result?.status()===200 && page.url()===base+"/");
  check("landing Nunito and light headings",await page.evaluate(async()=>{await document.fonts.ready;const h=document.querySelector("h1");return !!h&&getComputedStyle(h).fontWeight==="650"&&[...document.fonts].some(f=>f.family.includes("Nunito Variable")&&f.status==="loaded")}));
  for(const [width,height] of [[320,740],[390,844],[844,390],[820,1180],[1180,820],[1440,900]]) {
    await page.setViewportSize({width,height}); await page.waitForTimeout(150);
    const metrics=await page.evaluate(async()=>{
      for (const im of [...document.images]) {try{await im.decode()}catch{}}
      return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,broken:[...document.images].filter(im=>im.naturalWidth===0).length,buttons:[...document.querySelectorAll("a.ui-btn")].every(el=>el.getBoundingClientRect().height>=44)};
    });
    check("landing "+width+"x"+height+" no overflow/assets/buttons",metrics.overflow<=1&&metrics.broken===0&&metrics.buttons);
    await page.screenshot({path:output+"/landing-"+width+"x"+height+".png",fullPage:true});
  }
  check("landing contains PAUD and all seven grade companions",await page.getByText("PAUD / TK",{exact:true}).isVisible()&&await page.getByText("Kelas I",{exact:true}).isVisible()&&await page.getByText("Kelas VI",{exact:true}).isVisible()&&await page.locator("details").count()>=7);
  // Node DNS does not resolve junior.localhost inside the execution sandbox;
  // Chromium resolves via host-resolver-rules. For raw HTTP checks preserve the
  // exact allowed Host while dialing only the disposable loopback TCP port.
  const hostRequest=(path:string,init:RequestInit={})=>new Promise<{status:number;headers:Headers}>((resolve,reject)=>{
    const body = typeof init.body === "string" ? init.body : undefined;
    const req=httpRequest({hostname:"127.0.0.1",port:3176,path,method:init.method??"GET",headers:{"Host":"junior.localhost:3176",...(body?{"Content-Length":Buffer.byteLength(body)}:{}),...((init.headers??{}) as Record<string,string>)}},res=>{
      const out=new Headers();for(const [key,value] of Object.entries(res.headers)) if(typeof value==="string")out.set(key,value);else if(value)out.set(key,value.join(","));
      res.resume();res.on("end",()=>resolve({status:res.statusCode??0,headers:out}));
    });req.on("error",reject);req.end(body);
  });
  const safe=async (url:string, expected:number)=>check(url+" denied", (await hostRequest(url)).status===expected);
  await safe("/api/admin/users",404); await safe("/api/user/me",404); await safe("/register",404); await safe("/auth/callback?code=fake",404);
  await safe("/guru/game",404); await safe("/api/arena-junior/brand/hero-play",brandEnabled?200:404); await safe("/api/arena-junior/brand/manifest.json",404);
  await page.goto(base+"/junior-website/daftar"); await page.getByRole("heading",{name:"Selamat datang di Junior!"}).waitFor(); check("registration guidance uses existing adult registration and guardian flow",await page.getByRole("link",{name:"Daftar Guru di BahasaCerdas"}).getAttribute("href")==="https://www.bahasacerdas.com/register?role=guru"&&await page.getByRole("link",{name:"Masuk bersama pendamping"}).isVisible());
  await page.goto(base);
  check("external image optimizer denied",(await hostRequest("/_next/image?url=https%3A%2F%2Fexample.org%2Ffoo.png&w=640&q=75")).status===404);
  const legacy=await hostRequest("/login?next=https://evil.example");
  check("login ignores external next",legacy.status===307&&legacy.headers.get("location")===base+"/junior-website/masuk");
  const spoof=await hostRequest("/junior-website",{headers:{"Host":"127.0.0.1:3176","x-forwarded-host":"junior.bahasacerdas.com"}});
  check("forwarded host spoof cannot access dedicated landing",spoof.status===404);
  check("cross-origin mutation blocked",(await hostRequest("/api/e2e/masuk",{method:"POST",headers:{Origin:"https://www.bahasacerdas.com","Content-Type":"application/json"},body:JSON.stringify({email:"founder@e2e.bahasacerdas.local",password})})).status===404);
  check("residual legacy parent-domain session fail closed",(await hostRequest("/",{headers:{Cookie:"sb-main-auth-token=fixture-legacy"}})).status===409);
  check("bearer denied",(await hostRequest("/junior",{headers:{Authorization:"Bearer synthetic"}})).status===404);
  await page.goto(base+"/junior/pratinjau");await page.waitForURL(u=>u.pathname==="/junior-website/masuk");
  await page.getByRole("heading",{name:"Masuk ke Junior"}).waitFor();
  check("cold protected entry returns fixed login",await page.getByRole("heading",{name:"Masuk ke Junior"}).isVisible());
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>{const b=document.querySelector("form button");return b instanceof HTMLButtonElement&&!b.disabled});
  await page.screenshot({path:output+"/login-390x844.png",fullPage:true});
  await page.getByRole("textbox",{name:"Email"}).fill("founder@e2e.bahasacerdas.local");
  await page.locator("input[type=password]").fill(password);
  await page.getByRole("button",{name:"Masuk",exact:true}).click();
  await page.waitForURL(u=>u.pathname==="/junior/pratinjau",{timeout:90000});
  await page.getByText(/Pratinjau pendiri/i).first().waitFor();
  check("actual signed-local fixture founder reaches integrated canonical experience",await page.getByText(/Pratinjau pendiri/i).first().isVisible());
  if(process.env.ARENA_JUNIOR_PLAYGROUND_ART_ENABLED==="true"){
    await page.locator('img[src="/api/arena-junior/pratinjau/art/hero-play"]').first().waitFor();
    check("private illustration on exact dedicated host",await page.locator('img[src="/api/arena-junior/pratinjau/art/hero-play"]').first().evaluate(async im=>{await (im as HTMLImageElement).decode();return (im as HTMLImageElement).naturalWidth>0}));
  }
  await page.locator("summary").filter({hasText:/Uji pendiri: jenjang akun contoh/}).click();
  await page.getByRole("link",{name:/Kelas I · Suku/}).click();
  await page.getByRole("heading",{name:"Ayo belajar kata!"}).waitFor();
  check("Nunito bundled font loaded on Junior",await page.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].some(f=>f.family.includes("Nunito Variable")&&f.status==="loaded")&&getComputedStyle(document.querySelector("main")!).fontFamily.includes("Nunito Variable")}));
  await page.getByRole("link",{name:/Buku & Aktivitas/}).click();
  await page.getByRole("heading",{name:"Rak buku Junior"}).waitFor();
  check("book entry opens same host with K1 84 exact codes",page.url().includes("/junior/pratinjau/buku?jenjang=K1")&&await page.getByText("84 dari 84 kode terdaftar").isVisible()&&await page.locator('a[href^="/junior/pratinjau/buku/BC-K1-"]').count()===12);
  await page.getByRole("link",{name:"Berikutnya"}).click();await page.waitForURL(u=>u.searchParams.get("halaman")==="2");
  await page.getByText("Halaman 2 dari 7").waitFor();
  check("book shelf pagination preserves grade",await page.getByText("Halaman 2 dari 7").isVisible());
  for(const [grade,count] of [["K2",120],["K3",122],["K4",94],["K5",102],["K6",107]] as const){
    await page.goto(base+"/junior/pratinjau/buku?jenjang="+grade,{waitUntil:"domcontentloaded"});
    await page.getByText(count+" dari "+count+" kode terdaftar").waitFor();
    await page.waitForFunction(g=>document.querySelectorAll('a[href^="/junior/pratinjau/buku/BC-'+g+'-"]').length===12,grade);
    check("exact grade book registry "+grade,await page.getByText(count+" dari "+count+" kode terdaftar").isVisible()&&await page.locator('a[href^="/junior/pratinjau/buku/BC-'+grade+'-"]').count()===12);
  }
  await page.goto(base+"/junior/pratinjau/buku?jenjang=TK",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Bersama pendamping"}).waitFor();
  check("PAUD no invented SD codes",await page.getByRole("heading",{name:"Bersama pendamping"}).isVisible()&&await page.locator('a[href^="/junior/pratinjau/buku/BC-"]').count()===0);
  await page.goto(base+"/junior/pratinjau/guru?jenjang=K1",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Halo, Guru Cerdas!"}).waitFor();
  check("founder teacher preview class and role boundary",await page.getByRole("heading",{name:"Kelasku"}).isVisible()&&await page.getByRole("link",{name:"Pratinjau Murid"}).isVisible());
  await page.getByRole("link",{name:"Tugas & materi",exact:true}).click();
  await page.getByRole("heading",{name:"Draf tugas contoh"}).waitFor();
  const save=page.getByRole("button",{name:"Simpan draf contoh"});if(await save.count()&&await save.isEnabled()){await save.click();check("teacher draft local only",await page.getByRole("button",{name:"Hapus draf"}).isVisible());await page.getByRole("button",{name:"Hapus draf"}).click();}
  await page.getByRole("link",{name:"Buku & aktivitas",exact:true}).click();await page.getByRole("link",{name:"Buka rak buku"}).waitFor();check("teacher uses canonical book metadata",await page.getByRole("link",{name:"Buka rak buku"}).isVisible());
  await page.goto(base+"/junior/pratinjau/buku?jenjang=K1",{waitUntil:"domcontentloaded"});
  await page.getByRole("textbox",{name:"Cari kode atau judul"}).fill("BC-K1-B1-01");
  await page.getByRole("button",{name:"Cari"}).click();
  await page.waitForURL(u=>u.searchParams.get("q")==="BC-K1-B1-01");
  await page.getByText("1 dari 84 kode terdaftar").waitFor({timeout:60000});
  check("search uses stable code and no other grade",await page.getByText("1 dari 84 kode terdaftar").isVisible());
  await page.getByRole("link",{name:/BC-K1-B1-01/}).click();
  await page.getByText("Soal 1 dari").first().waitFor();
  check("existing book quiz opens locally inside Junior",page.url().includes("/junior/pratinjau/buku/BC-K1-B1-01")&&await page.getByText("Soal 1 dari",{exact:false}).first().isVisible());
  await page.locator('button.bb-choice').first().click();
  await page.locator(".bb-feedback").waitFor();
  check("book quiz responds with feedback",await page.locator(".bb-feedback").isVisible());
  await page.screenshot({path:output+"/junior-buku-k1-390x844.png",fullPage:true});
  await page.goto(base+"/junior/pratinjau/buku/BC-K1-B2-02",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Media masih ditelaah"}).waitFor();
  check("audio pending safe no synthetic or scored media",await page.getByRole("heading",{name:"Media masih ditelaah"}).isVisible()&&await page.locator("audio,video").count()===0);
  await page.goto(base+"/junior/pratinjau/buku/BC-K6-S2-01",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Pilih Paket A"}).waitFor();
  check("grade VI TKA book route offers both source packages",await page.getByRole("button",{name:"Pilih Paket A"}).isVisible()&&await page.getByRole("button",{name:"Pilih Paket B"}).isVisible());
  await page.goto(base+"/junior/pratinjau/buku/BC-K7-B1-01",{waitUntil:"domcontentloaded"});
  check("SMP code not accessible from Junior",(await page.getByRole("heading",{name:/Rak buku Junior|Latihan TKA/}).count())===0);
  await page.goto(base+"/junior/pratinjau/buku?jenjang=K1",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Rak buku Junior"}).waitFor();
  await page.getByText("84 dari 84 kode terdaftar").waitFor();
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:output+"/junior-buku-rak-390x844.png",fullPage:false});
  check("mobile book shelf has no horizontal overflow",await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1440,height:900});await page.screenshot({path:output+"/junior-buku-rak-1440x900.png",fullPage:false});
  await page.setViewportSize({width:390,height:844});await page.goto(base+"/junior/pratinjau?jenjang=K1",{waitUntil:"domcontentloaded"});
  const fixtureCookie=(await anon.cookies(base)).find(c=>c.name===E2E_SESSION_COOKIE);
  assert.ok(fixtureCookie);
  const authHeaders={Cookie:fixtureCookie.name+"="+fixtureCookie.value};
  check("dedicated host refuses teacher NALAR and teacher asset route", (await hostRequest("/nalar",{headers:authHeaders})).status===404 && (await hostRequest("/api/nalar/practice/index.html",{headers:authHeaders})).status===404 && (await hostRequest("/nalar")).status===404);
  await page.screenshot({path:output+"/founder-390x844.png",fullPage:true});
  await page.goto(base+"/guru/beranda");
  await page.waitForURL(u=>u.pathname==="/junior-website/kembali");
  await page.getByRole("link",{name:"Buka dasbor pendiri"}).waitFor();
  check("founder dashboard handoff is explicit main origin",await page.getByRole("link",{name:"Buka dasbor pendiri"}).getAttribute("href")==="https://www.bahasacerdas.com/guru/beranda");
  await page.getByRole("button",{name:"Keluar dari Junior"}).click();
  await page.waitForURL(base+"/");
  await page.goto(base+"/junior");
  await page.waitForURL(u=>u.pathname==="/junior-website/masuk");
  await page.getByRole("heading",{name:"Masuk ke Junior"}).waitFor();
  check("local logout clears Junior fixture session",await page.getByRole("heading",{name:"Masuk ke Junior"}).isVisible());
  check("browser removes fixture cookie after logout",!(await anon.cookies(base)).some(c=>c.name===E2E_SESSION_COOKIE));
  await anon.close();
  for(const key of ["teacher","admin","student","public"]){
    const ctx=await browser.newContext();
    // Reuse the project's signed local fixture to test every role without
    // confusing the synthetic child login with real consent verification.
    await ctx.addCookies([{name:E2E_SESSION_COOKIE,value:signE2eSession("e2e-local-junior-domain-"+key),url:base, httpOnly:true,sameSite:"Lax",secure:false}]);
    const p=await ctx.newPage();
    if(key==="teacher"&&teacherEnabled){
      await p.goto(base+"/junior-website/akses");
      await p.waitForURL(u=>u.pathname==="/junior-website/guru");
      await p.getByText("Pilot baca-saja",{exact:true}).waitFor({timeout:60000});
      check("teacher role auto routes to actual read-only home",await p.getByText("Pilot baca-saja",{exact:true}).isVisible());
      check("teacher sees only own current junior class",await p.getByRole("link",{name:"Kelas Uji I · I",exact:true}).isVisible()&&await p.getByText(/SMP Uji|Kelas Lama|Kelas Nonaktif|Kelas Guru Lain/).count()===0);
      await p.getByRole("link",{name:"Tugas & materi",exact:true}).click();
      await p.getByRole("heading",{name:"Belum ada tugas"}).waitFor();
      check("teacher read-only tasks no synthetic result",await p.getByRole("heading",{name:"Belum ada tugas"}).isVisible());
      const denied=await p.goto(base+"/junior-website/guru?kelas="+foreignId,{waitUntil:"domcontentloaded"});
      await p.getByRole("heading",{name:"Kelas tidak tersedia"}).waitFor();
      check("foreign teacher class ID denied without revealing name",(denied?.status()===404||denied?.status()===200)&&await p.getByText("Kelas Guru Lain",{exact:true}).count()===0&&await p.getByRole("heading",{name:"Kelas tidak tersedia"}).isVisible());
      const cookie=E2E_SESSION_COOKIE+"="+signE2eSession("e2e-local-junior-domain-teacher");
      check("teacher not granted generic learner API",(await hostRequest("/api/arena-junior/kurikulum",{headers:{Cookie:cookie}})).status===401);
      check("teacher not granted private art",(await hostRequest("/api/arena-junior/pratinjau/art/hero-play",{headers:{Cookie:cookie}})).status===404);
    }
    const closedPaths=key==="teacher"&&teacherEnabled?["/junior-website/guru"]:["/junior-website/akses","/junior-website/masuk"];
    await p.goto(base+"/junior/pratinjau",{waitUntil:"domcontentloaded"});
    await p.waitForURL(u=>closedPaths.includes(u.pathname),{timeout:60000});
    check("nonfounder direct protected path denied "+key, (await p.getByRole("heading",{name:"Ayo belajar kata!"}).count())===0);
    await p.goto(base+"/junior/pratinjau/guru",{waitUntil:"domcontentloaded"});
    await p.waitForURL(u=>closedPaths.includes(u.pathname),{timeout:60000});
    check("nonfounder denied guru preview "+key,!p.url().includes("/junior/pratinjau/guru"));
    await p.goto(base+"/junior/pratinjau/buku/BC-K1-B1-01",{waitUntil:"domcontentloaded"});
    await p.waitForURL(u=>closedPaths.includes(u.pathname),{timeout:60000});
    check("nonfounder protected book route denied "+key,(await p.getByText("Soal 1 dari",{exact:false}).count())===0);
    await ctx.close();
  }
  check("no landing/founder browser page exceptions",errors.length===0);
  check("no progress writes",await db.arenaJuniorProgress.count()===0);
  console.log("TOTAL",checks);
} finally {await browser.close();await db.$disconnect()}
