// Real student UI on existing local fake-data fixture. Network is mocked;
// no real account, file upload, storage, email or production URL.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base="http://127.0.0.1:3100";
const out="qa-output/android-visual/p13-practice";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const fixture=(route,theme)=>base+"/qa-fixture/frame?"+new URLSearchParams({view:"page",route,theme,app:"1"});
try{
  for(const [width,height,theme] of [[320,720,"light"],[1280,900,"dark"]]){
    const page=await browser.newPage({serviceWorkers:"block",viewport:{width,height}});
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    let submission=null,submitCount=0,linkCount=0,workMode="normal";
    const workUrl="https://example.invalid/qa-work";
    const listRows=[
      {id:"legacy",jenis:"PRAKTIK",judul:"Praktik lama QA",unitTitle:"QA",groupName:"Kelas QA",tenggat:null,xpReward:50,coinReward:10,submission:{status:"COMPLETED",score:100}},
      {id:"pending",jenis:"PRAKTIK",judul:"Praktik terkirim QA",unitTitle:"QA",groupName:"Kelas QA",tenggat:null,xpReward:50,coinReward:10,submission:{status:"IN_PROGRESS",score:null,praktikStatus:"MENUNGGU_NILAI"}},
      {id:"graded",jenis:"PRAKTIK",judul:"Praktik dinilai QA",unitTitle:"QA",groupName:"Kelas QA",tenggat:null,xpReward:0,coinReward:0,submission:{status:"COMPLETED",score:0,praktikStatus:"DINILAI",hasFeedback:true}},
    ];
    await page.route("**/api/**",async route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      if(path==="/api/murid/penugasan/qa-1"&&req.method()==="GET"){
        return route.fulfill({json:{data:{id:"qa-1",jenis:"PRAKTIK",judul:"Praktik QA",unitTitle:"Bab QA",praktik:{petunjuk:"Tulis deskripsi QA.",tips:[]},submission}}});
      }
      if(path==="/api/murid/penugasan/qa-1/praktik"){
        assert.equal(req.method(),"POST");linkCount++;
        if(workMode==="changed"){
          assert.equal(req.postDataJSON().url,"https://example.invalid/different-work");
          return route.fulfill({status:409,json:{success:false,code:"PRAKTIK_ALREADY_GRADED",error:"Hasil praktik ini sudah dinilai. Hubungi guru sebelum mengganti karya.",data:submission}});
        }
        assert.equal(req.postDataJSON().url,workUrl);
        if(workMode==="lost"){
          submission={status:"IN_PROGRESS",score:null,praktikUrl:workUrl,praktikDinilai:true,praktikNilai:0,praktikCatatan:"Catatan QA"};
          workMode="retry";return route.abort();
        }
        if(workMode==="retry")return route.fulfill({json:{success:true,unchanged:true,data:submission}});
        submission={status:"IN_PROGRESS",score:null,praktikUrl:workUrl,praktikDinilai:false,praktikNilai:null};
        return route.fulfill({json:{success:true,unchanged:false,data:submission}});
      }
      if(path==="/api/murid/penugasan/qa-1/submit"){
        submitCount++;
        assert.ok(submission?.praktikUrl||submission?.praktikDinilai);
        return route.fulfill({json:{success:true,data:submission.praktikDinilai
          ?{score:null,total:0,correct:0,praktikStatus:"DINILAI",praktikNilai:0,praktikCatatan:"Catatan QA"}
          :{score:null,total:0,correct:0,praktikStatus:"MENUNGGU_NILAI"}}});
      }
      if(path==="/api/murid/penugasan"&&req.method()==="GET")return route.fulfill({json:{data:listRows}});
      if(path==="/api/murid/tugas")return route.fulfill({json:{available:[],inProgress:[],completed:[]}});
      if(path==="/api/upload/file")throw Error("No real or mocked file upload required for link exercise");
      return route.fulfill({json:{}});
    });

    const task=fixture("/arena/tugas/[assignId]/kerjakan",theme);
    await page.goto(task,{waitUntil:"domcontentloaded",timeout:120000});
    await page.getByText("Petunjuk Praktik",{exact:true}).waitFor({timeout:60000});
    const finish=page.getByRole("button",{name:"Lihat status praktik",exact:true});
    assert.equal(await finish.isDisabled(),true);
    assert.equal(submitCount,0);
    await page.getByLabel("Tempel link karya").fill(workUrl);
    await page.getByRole("button",{name:"Simpan Link",exact:true}).click();
    await page.getByText("Menunggu dinilai",{exact:true}).waitFor();
    assert.equal(linkCount,1);
    assert.equal(await finish.isEnabled(),true);
    await finish.click();
    await page.getByRole("heading",{name:"Hasil praktik terkirim",exact:true}).waitFor();
    assert.equal(submitCount,1);
    assert.equal(await page.getByText("Nilaimu otomatis masuk ke rekap guru.",{exact:true}).count(),0);
    await page.screenshot({path:out+"/"+width+"-pending.png",fullPage:true});

    // Explicit synthetic teacher readback, not an automatic grade.
    submission={...submission,praktikDinilai:true,praktikNilai:0,praktikCatatan:"Catatan QA"};
    await page.reload({waitUntil:"domcontentloaded"});
    await page.getByText("Sudah dinilai: 0",{exact:true}).waitFor();
    await page.getByText("Catatan guru: Catatan QA",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Lihat status praktik",exact:true}).click();
    await page.getByRole("heading",{name:"Praktik sudah dinilai",exact:true}).waitFor();
    assert.equal(await page.getByText("Nilai dari guru",{exact:true}).isVisible(),true);
    const gradeValue=page.getByText("Nilai dari guru",{exact:true}).locator("xpath=following-sibling::p[1]");
    assert.equal(await gradeValue.isVisible(),true);
    assert.equal((await gradeValue.innerText()).trim(),"0");
    assert.equal(await page.getByText("Nilaimu otomatis masuk ke rekap guru.",{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
    await page.screenshot({path:out+"/"+width+"-graded-zero.png",fullPage:true});

    // The prior link save got committed, but browser lost its response.
    // The teacher already graded it 0 before the exact retry. Canonical readback
    // must show the grade immediately without a completion call or another upload.
    submission=null;workMode="lost";
    await page.goto(task,{waitUntil:"domcontentloaded"});
    await page.getByLabel("Tempel link karya").fill(workUrl);
    await page.getByRole("button",{name:"Simpan Link",exact:true}).click();
    await page.getByText("Tautan belum berhasil disimpan. Coba lagi.",{exact:true}).waitFor();
    assert.equal(await page.getByLabel("Tempel link karya").inputValue(),workUrl);
    await page.getByRole("button",{name:"Simpan Link",exact:true}).click();
    await page.getByText("Sudah dinilai: 0",{exact:true}).waitFor();
    await page.getByText("Catatan guru: Catatan QA",{exact:true}).waitFor();
    assert.equal(await page.getByText("Menunggu dinilai",{exact:true}).count(),0);
    assert.equal(await page.getByRole("button",{name:"Simpan Link",exact:true}).count(),0);
    assert.equal(linkCount,3);
    assert.equal(submitCount,2);
    // Stale page opened before teacher grading tries a materially changed URL.
    const gradedSnapshot={...submission};
    submission={...submission,praktikDinilai:false,praktikNilai:null,praktikCatatan:null};
    await page.reload({waitUntil:"domcontentloaded"});
    await page.getByLabel("Tempel link karya").fill("https://example.invalid/different-work");
    submission=gradedSnapshot;workMode="changed";
    await page.getByRole("button",{name:"Simpan Link",exact:true}).click();
    await page.getByText("Hasil praktik ini sudah dinilai. Hubungi guru sebelum mengganti karya.",{exact:true}).waitFor();
    await page.getByText("Sudah dinilai: 0",{exact:true}).waitFor();
    assert.equal(await page.getByLabel("Tempel link karya").count(),0);
    assert.equal(linkCount,4);
    await page.screenshot({path:out+"/"+width+"-graded-retry.png",fullPage:true});

    await page.goto(fixture("/arena/tugas",theme),{waitUntil:"domcontentloaded"});
    await page.getByText("Praktik lama QA",{exact:true}).waitFor();
    const old=page.getByRole("link",{name:/Praktik lama QA/});
    assert.match(await old.innerText(),/Belum dikirim/);assert.doesNotMatch(await old.innerText(),/Nilai 100|XP|Koin/);
    await page.getByRole("button",{name:/Dikerjakan/}).click();
    const pending=page.getByRole("link",{name:/Praktik terkirim QA/});
    assert.match(await pending.innerText(),/Menunggu penilaian/);assert.doesNotMatch(await pending.innerText(),/XP|Koin/);
    await page.getByRole("button",{name:/Selesai/}).click();
    const graded=page.getByRole("link",{name:/Praktik dinilai QA/});
    assert.match(await graded.innerText(),/Nilai 0 · Catatan guru/);
    await page.screenshot({path:out+"/"+width+"-list-zero.png",fullPage:true});
    assert.deepEqual(errors,[]);
    await page.close();
    console.log("P13 real practice UI PASS",width,height,theme);
  }
}finally{await browser.close();}
