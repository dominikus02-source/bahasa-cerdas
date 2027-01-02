// Synthetic local browser contract. Run only against the disposable DB below.
import assert from "node:assert/strict";
import { PrismaClient, type Role } from "@prisma/client";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { request as httpRequest } from "node:http";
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
  console.log("Fixture accounts ready");
  const anon=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const page=await anon.newPage();page.setDefaultTimeout(60000);
  const errors:string[]=[];page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE_ERROR",e.message)});
  page.on("console",m=>{if(m.type()==="error")console.log("BROWSER_CONSOLE",m.text())});
  console.log("Open Junior landing");
  const result=await page.goto(base,{waitUntil:"domcontentloaded",timeout:120000});
  await page.getByRole("heading",{name:"Belajar Bahasa Jadi Seru!"}).waitFor();
  check("Junior exact Host root renders dedicated landing",result?.status()===200 && page.url()===base+"/");
  for(const [width,height] of [[320,740],[390,844],[844,390],[820,1180],[1180,820],[1440,900]]) {
    await page.setViewportSize({width,height}); await page.waitForTimeout(150);
    const metrics=await page.evaluate(async()=>{
      for (const im of [...document.images]) {try{await im.decode()}catch{}}
      return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,broken:[...document.images].filter(im=>im.naturalWidth===0).length,buttons:[...document.querySelectorAll("a.ui-btn")].every(el=>el.getBoundingClientRect().height>=44)};
    });
    check("landing "+width+"x"+height+" no overflow/assets/buttons",metrics.overflow<=1&&metrics.broken===0&&metrics.buttons);
    await page.screenshot({path:output+"/landing-"+width+"x"+height+".png",fullPage:true});
  }
  check("landing contains Playgroup, TK and all SD grade bands",await page.getByText("Playgroup",{exact:true}).isVisible()&&await page.getByText("TK A / TK B",{exact:true}).isVisible()&&await page.getByText("SD kelas I–II",{exact:true}).isVisible()&&await page.getByText("SD kelas III–IV",{exact:true}).isVisible()&&await page.getByText("SD kelas V–VI",{exact:true}).isVisible());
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
  await safe("/guru/game",404);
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
    await p.goto(base+"/junior/pratinjau",{waitUntil:"domcontentloaded"});
    await p.waitForURL(u=>["/junior-website/akses","/junior-website/masuk"].includes(u.pathname),{timeout:60000});
    check("nonfounder direct protected path denied "+key, (await p.getByRole("heading",{name:"Ayo jelajah kata!"}).count())===0);
    await ctx.close();
  }
  check("no landing/founder browser page exceptions",errors.length===0);
  check("no progress writes",await db.arenaJuniorProgress.count()===0);
  console.log("TOTAL",checks);
} finally {await browser.close();await db.$disconnect()}
