// Actual Gabung Kelas page through existing dev-only fixture. Synthetic API data.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdirSync} from "node:fs";
const base="http://127.0.0.1:3100";
const out="qa-output/android-visual/p15-membership-ux";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const denied="Persetujuan orang tua atau wali yang berlaku diperlukan untuk menggunakan akun murid ini.";
const card={id:"fixture-membership",role:"anggota",joinedAt:"2026-12-24T00:00:00Z",group:{id:"fixture-class",name:"Kelas QA Sintetis",grade:"4",members:[{user:{id:"fixture-peer",fullName:"Tidak perlu ditampilkan QA"}}]}};
const fixture=theme=>base+"/qa-fixture/frame?"+new URLSearchParams({view:"page",route:"/murid/gabung-kelas",theme,app:"1"});
try{
 for(const [width,height,theme] of [[360,800,"light"],[1280,900,"dark"]]){
  const page=await browser.newPage({serviceWorkers:"block",viewport:{width,height}});
  let mode="allowed",pendingResolve,joinCalls=0,joinedEvents=0,requests=0;
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/api/**",async route=>{
   const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
   if(path==="/api/group/memberships"&&method==="GET"){
    requests++;
    if(mode==="delayed"){
      await new Promise(resolve=>{pendingResolve=resolve;});
      return route.fulfill({json:{memberships:[card]}});
    }
    if(mode==="denied")return route.fulfill({status:403,json:{code:"STUDENT_CONSENT_REQUIRED",error:denied}});
    if(mode==="error")return route.fulfill({status:500,json:{error:"synthetic private failure"}});
    return route.fulfill({json:{memberships:mode==="empty"?[]:[card]}});
   }
   if(path==="/api/group/join"&&method==="POST"){
    joinCalls++;assert.equal(req.postDataJSON().accessCode,"PILOTQA1");
    return route.fulfill({status:403,json:{code:"STUDENT_CONSENT_REQUIRED",error:denied}});
   }
   if(method==="POST" && /gcs_student_joined/.test(req.postData()||""))joinedEvents++;
   return route.fulfill({json:{}});
  });
  await page.goto(fixture(theme),{waitUntil:"domcontentloaded",timeout:120000});
  await page.getByRole("heading",{name:"Gabung Kelas",exact:true}).waitFor({timeout:60000});
  await page.getByText(card.group.name,{exact:true}).waitFor();
  assert.equal(await page.getByText("Tidak perlu ditampilkan QA",{exact:true}).count(),0);
  const code=page.getByLabel("Kode Akses Kelas",{exact:true});
  const join=page.getByRole("button",{name:"Gabung Kelas",exact:true});
  await code.fill("PILOTQA1");
  await join.click();
  await page.getByRole("button",{name:"Coba Lagi",exact:true}).waitFor();
  assert.equal(await page.getByRole("alert").filter({hasText:denied}).count(),2);
  assert.equal(await code.inputValue(),"PILOTQA1");
  assert.equal(await page.getByText(card.group.name,{exact:true}).count(),0);
  assert.equal(await page.getByText("Belum ada kelas yang diikuti.",{exact:true}).count(),0);
  assert.equal(await page.getByText("Berhasil bergabung!",{exact:true}).count(),0);
  await page.screenshot({path:out+"/"+width+"-denied.png",fullPage:true});
  mode="empty";
  await page.getByRole("button",{name:"Coba Lagi",exact:true}).click();
  await page.getByText("Belum ada kelas yang diikuti.",{exact:true}).waitFor();
  assert.equal(joinCalls,1,"retry list must not re-submit join");
  assert.equal(await code.inputValue(),"PILOTQA1");
  // Unknown failure is neither proof of revoked consent nor empty enrollment.
  mode="error";
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByText("Belum dapat memuat kelas. Coba lagi.",{exact:true}).waitFor();
  assert.equal(await page.getByText("synthetic private failure",{exact:true}).count(),0);
  assert.equal(await page.getByText("Belum ada kelas yang diikuti.",{exact:true}).count(),0);
  mode="allowed"; await page.getByRole("button",{name:"Coba Lagi",exact:true}).click();
  await page.getByText(card.group.name,{exact:true}).waitFor();
  // A response issued before later explicit consent refusal must never restore a card.
  mode="delayed";
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByText("Memuat kelas saya...",{exact:true}).waitFor();
  await code.fill("PILOTQA1");
  await join.click();
  await page.getByRole("button",{name:"Coba Lagi",exact:true}).waitFor();
  assert.ok(pendingResolve);pendingResolve();await page.waitForTimeout(150);
  assert.equal(await page.getByText(card.group.name,{exact:true}).count(),0);
  assert.equal(await page.getByText("Belum ada kelas yang diikuti.",{exact:true}).count(),0);
  assert.equal(await code.inputValue(),"PILOTQA1");
  assert.equal(joinCalls,2);assert.equal(joinedEvents,0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
  await page.screenshot({path:out+"/"+width+"-late-denial.png",fullPage:true});
  assert.deepEqual(errors,[]);
  await page.close();
  console.log("P15 membership UI synthetic PASS",width,height,theme,"GET requests",requests);
 }
}finally{await browser.close();}
