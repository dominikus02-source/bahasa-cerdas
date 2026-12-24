// Render real QR companion components in development-only QA fixture.
// No signed-in session, serial claim, or production data.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const out="qa-output/android-visual/p13-qr-companion";
mkdirSync(out,{recursive:true});
const CSP_REPORT_URL="http://127.0.0.1:3100/api/csp-report";
// Only the browser's report-uri diagnostic, not application API writes.
// The real POST endpoint logs reports and returns 204; no learning data changes.
const isCspDiagnostic=(method,url,contentType)=>method==="POST"&&url===CSP_REPORT_URL&&contentType?.split(";")[0].trim().toLowerCase()==="application/csp-report";
assert.equal(isCspDiagnostic("POST",CSP_REPORT_URL,"application/csp-report"),true);
assert.equal(isCspDiagnostic("POST",CSP_REPORT_URL,"application/json"),false);
assert.equal(isCspDiagnostic("POST",CSP_REPORT_URL+"?other=1","application/csp-report"),false);
assert.equal(isCspDiagnostic("POST","https://example.invalid/api/csp-report","application/csp-report"),false);
for(const method of ["POST","PATCH","PUT","DELETE"]){
  assert.equal(isCspDiagnostic(method,"http://127.0.0.1:3100/api/murid/penugasan","application/csp-report"),false);
  if(method!=="POST")assert.equal(isCspDiagnostic(method,CSP_REPORT_URL,"application/csp-report"),false);
}
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
  const page=await browser.newPage({serviceWorkers:"block",viewport:{width:320,height:740}});
  const errors=[],writes=[],cspDiagnostics=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/api/**",route=>{
    const request=route.request();
    const method=request.method(),url=request.url(),contentType=request.headers()["content-type"];
    if(isCspDiagnostic(method,url,contentType)){
      cspDiagnostics.push({method,path:"/api/csp-report",contentType});
      return route.fulfill({status:204});
    }
    if(method!=="GET")writes.push({method,url});
    return route.fulfill({json:{}});
  });
  const open=async kode=>{
    await page.goto("http://127.0.0.1:3100/qa-fixture/frame?"+new URLSearchParams({view:"qr-companion",kode,theme:"light",app:"1"}),{waitUntil:"domcontentloaded",timeout:120000});
    await page.getByRole("heading",{name:/QA pendamping buku/}).waitFor({timeout:60000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
  };
  await open("BC-K4-B1-06");
  const table=page.getByRole("table");
  assert.equal(await table.count(),1);
  assert.match(await table.innerText(),/Rabu\s+10 cm/);
  await page.getByText("Lihat pembahasan",{exact:true}).nth(1).click();
  await page.getByText(/Baris Rabu pada tabel mencatat tinggi 10 cm/).waitFor();
  await page.screenshot({path:out+"/k4-b1-06-table.png",fullPage:true});
  await open("BC-K4-B1-09");
  await page.getByRole("button",{name:"Mulai bermain",exact:true}).click();
  for(const [i,answer] of ["Benar","Salah","Benar","Salah","Benar","Benar","Salah"].entries()){
    await page.getByText("Soal "+(i+1)+" dari 7",{exact:true}).waitFor();
    await page.getByRole("button",{name:answer,exact:true}).click();
    assert.ok(await page.getByRole("status").getByText("Tepat.",{exact:true}).isVisible());
    if(i===5) await page.getByText(/bekerja, bukan berkerja/).waitFor();
    if(i===6) await page.getByText(/mengendarai sepeda/).waitFor();
    await page.getByRole("button",{name:i===6?"Lihat hasil":"Soal berikutnya",exact:true}).click();
  }
  await page.getByRole("heading",{name:"Ronde selesai",exact:true}).waitFor();
  assert.equal(await page.getByText("7 dari 7 jawaban tepat.",{exact:true}).isVisible(),true);
  await page.screenshot({path:out+"/k4-b1-09-selfcheck.png",fullPage:true});
  await open("BC-K4-B1-12");
  await page.getByText(/Periksa dua paragraf/).waitFor();
  assert.equal(await page.getByText(/lima kata sifat/).isVisible(),true);
  assert.equal(await page.getByText(/tidak menjadi nilai otomatis/).isVisible(),true);
  await page.screenshot({path:out+"/k4-b1-12-checklist.png",fullPage:true});
  assert.deepEqual(writes,[],"companion components must not write results to API");
  assert.deepEqual(errors,[]);
  await page.close();
  console.log("P13 companion browser QA PASS: table, seven self-checks, checklist; no learning/API writes; separate browser CSP diagnostics:",cspDiagnostics.length);
}finally{await browser.close();}
