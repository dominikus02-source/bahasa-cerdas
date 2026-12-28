// Actual teacher UI components in development-only fixture; every API intercepted.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const base="http://127.0.0.1:3100";
const out="qa-output/android-visual/p13-teacher-practice";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const mk=(id,name,extras={})=>({userId:id,fullName:name,avatar:null,status:"ASSIGNED",score:null,praktikUrl:null,praktikFileName:null,praktikFileType:null,praktikFileSize:null,praktikNilai:null,praktikCatatan:null,praktikDinilai:false,praktikRekap:null,praktikStatus:"BELUM_KIRIM",submittedAt:null,isLate:false,...extras});
const fixture=(params)=>base+"/qa-fixture/frame?"+new URLSearchParams({theme:"light",app:"1",...params});
try{
  for(const [width,height] of [[360,800],[1280,900]]){
    const page=await browser.newPage({serviceWorkers:"block",viewport:{width,height}});
    const errors=[]; page.on("pageerror",e=>errors.push(e.message));
    const writes=[];
    const rows=[
      mk("legacy","Murid Lama QA"),
      mk("pending","Murid Kirim QA",{status:"IN_PROGRESS",praktikStatus:"MENUNGGU_NILAI",praktikUrl:"https://example.invalid/qa-work"}),
      mk("offline","Murid Nihil QA",{status:"COMPLETED",score:0,praktikStatus:"DINILAI",praktikDinilai:true,praktikNilai:0,praktikCatatan:"Catatan QA",praktikRekap:"pending"}),
    ];
    let mode="pending";
    await page.route("**/api/**",async route=>{
      const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
      if(path==="/api/guru/penugasan"&&method==="GET")return route.fulfill({json:{data:[{id:"task-a",judul:"Praktik QA",jenis:"PRAKTIK",groupName:"Kelas A QA",unitTitle:"Bab QA",totalMurid:3,selesai:1,praktikMasuk:1,praktikBelumDinilai:1,tenggat:null}]}});
      if(/^\/api\/guru\/penugasan\/task-[ab]$/.test(path)&&method==="GET"){
        const scope=path.endsWith("a")?"a":"b";
        return route.fulfill({json:{data:{id:"task-"+scope,groupId:"class-"+scope,judul:scope==="a"?"Praktik QA":"Praktik Kelas B QA",jenis:"PRAKTIK",unitTitle:"Bab QA",groupName:"Kelas "+scope.toUpperCase()+" QA",tenggat:null,murid:scope==="a"?rows:[mk("other","Murid B QA")]}}});
      }
      if(path==="/api/guru/penugasan/task-a/nilai-praktik"&&method==="POST"){
        const body=req.postDataJSON(); writes.push(body);
        const target=rows.find(r=>r.userId===body.userId);
        assert.ok(target);
        if(mode==="superseded-repair"){
          assert.deepEqual(body,{userId:"offline",syncOnly:true});
          target.praktikCatatan="Catatan baru QA";
          mode="pending";
          return route.fulfill({status:409,json:{success:false,status:"superseded",data:{userId:target.userId,nilai:0,catatan:target.praktikCatatan,dinilai:true}}});
        }
        if(mode==="decimal"){
          assert.deepEqual(body,{userId:"pending",nilai:40.5,catatan:"decimal QA"});
          Object.assign(target,{status:"COMPLETED",score:41,praktikNilai:41,praktikCatatan:"decimal QA",praktikRekap:"synced"});
          mode="pending";
          return route.fulfill({status:200,json:{success:true,status:"saved_synced",data:{userId:target.userId,nilai:41,catatan:"decimal QA",dinilai:true,rekap:"synced"}}});
        }
        if(mode==="superseded-edit"){
          assert.deepEqual(body,{userId:"pending",nilai:40,catatan:"draf 40"});
          Object.assign(target,{status:"COMPLETED",score:85,praktikNilai:85,praktikCatatan:"nilai terbaru QA",praktikRekap:"synced"});
          mode="pending";
          return route.fulfill({status:409,json:{success:false,status:"superseded",data:{userId:target.userId,nilai:85,catatan:target.praktikCatatan,dinilai:true}}});
        }
        if(body.syncOnly===true) {
          assert.deepEqual(Object.keys(body).sort(),["syncOnly","userId"]);
          target.praktikRekap="synced";
        } else {
          assert.equal(body.nilai,0);assert.equal(target.userId,"pending");
          Object.assign(target,{status:"COMPLETED",score:0,praktikNilai:0,praktikDinilai:true,praktikStatus:"DINILAI",praktikCatatan:body.catatan,praktikRekap:"pending"});
        }
        if(mode==="lost"){mode="pending";return route.abort();}
        const done=target.praktikRekap==="synced";
        return route.fulfill({status:done?200:202,json:{success:true,status:done?"saved_synced":"saved_sync_pending",data:{userId:target.userId,nilai:target.praktikNilai,catatan:target.praktikCatatan,dinilai:true,rekap:target.praktikRekap}}});
      }
      if(path.startsWith("/api/guru/kelasku/"))return route.fulfill({json:{}});
      // Browser CSP reports are diagnostic, not class writes. Strict same local endpoint/type.
      if(path==="/api/csp-report"&&req.url()===base+"/api/csp-report"&&method==="POST"&&req.headers()["content-type"]?.split(";")[0].trim()==="application/csp-report")return route.fulfill({status:204});
      if(method!=="GET")throw Error("Unexpected QA write "+method+" "+path);
      return route.fulfill({json:{}});
    });
    await page.goto(fixture({view:"page",route:"/guru/tugas-murid"}),{waitUntil:"domcontentloaded",timeout:120000});
    const taskCard=page.getByRole("button",{name:/^Kelas A QA · PRAKTIK/});
    await taskCard.waitFor({timeout:60000});
    assert.match(await taskCard.innerText(),/1\/3 dinilai/);
    await taskCard.click();
    await page.getByText("Menunggu penilaian",{exact:true}).waitFor();
    assert.equal(await page.getByText("Belum mengumpulkan",{exact:true}).count(),1);
    assert.equal(await page.getByText("Nilai praktik 0 · tanpa berkas",{exact:true}).isVisible(),true);
    assert.equal(await page.getByText(/Nilai latihan 100/).count(),0);
    // Only the offline card is already graded/sync pending; pending pupil has not saved yet.
    const sync=page.getByRole("button",{name:"Sinkronkan rekap",exact:true});
    mode="superseded-repair";
    await sync.click();
    await page.getByText("Nilai berubah karena penyuntingan lain; tinjau nilai terbaru.",{exact:true}).waitFor();
    assert.equal(await page.getByText("Nilai praktik tersimpan dan rekap terverifikasi.",{exact:true}).count(),0);
    assert.equal(await page.getByRole("button",{name:"Sinkronkan rekap",exact:true}).count(),0);
    assert.deepEqual(writes,[{userId:"offline",syncOnly:true}]);
    await page.getByRole("button",{name:"Periksa nilai",exact:true}).click();
    await page.getByRole("button",{name:"Sinkronkan rekap",exact:true}).waitFor();
    assert.equal(writes.length,1,"readback not a write");
    await page.getByRole("button",{name:"Sinkronkan rekap",exact:true}).click();
    await page.getByText("Nilai praktik tersimpan dan rekap terverifikasi.",{exact:true}).waitFor();
    assert.deepEqual(writes,[{userId:"offline",syncOnly:true},{userId:"offline",syncOnly:true}]);
    await page.screenshot({path:out+"/"+width+"-guru.png",fullPage:true});

    await page.goto(fixture({view:"practice-review"}),{waitUntil:"domcontentloaded",timeout:120000});
    await page.getByRole("heading",{name:"Praktik QA",exact:true}).waitFor({timeout:60000});
    await page.getByText("Murid Nihil QA",{exact:true}).waitFor();
    assert.match(await page.getByText(/siswa mengumpulkan/).innerText(),/1\s*\/\s*3 siswa mengumpulkan\s*·\s*1 dinilai/);
    await page.getByRole("button",{name:"Sudah",exact:true}).click();
    assert.equal(await page.getByRole("button",{name:/Murid Kirim QA/}).isVisible(),true);
    assert.equal(await page.getByRole("button",{name:/Murid Nihil QA/}).count(),0,"offline grade is not an attachment");
    await page.getByRole("button",{name:"Belum",exact:true}).click();
    assert.equal(await page.getByRole("button",{name:/Murid Nihil QA/}).isVisible(),true);
    await page.getByRole("button",{name:"Semua",exact:true}).click();
    await page.getByRole("button",{name:/Murid Kirim QA/}).click();
    const dialog=page.getByRole("dialog",{name:"Nilai pengumpulan"});
    await dialog.getByLabel("Nilai",{exact:true}).fill("0");
    await dialog.getByLabel("Catatan guru",{exact:true}).fill("QA nilai nol");
    mode="lost";
    await dialog.getByRole("button",{name:"Simpan Penilaian",exact:true}).click();
    await dialog.getByRole("button",{name:"Periksa nilai tersimpan",exact:true}).waitFor();
    assert.equal(await dialog.getByRole("button",{name:"Simpan Penilaian",exact:true}).isDisabled(),true);
    await dialog.getByRole("button",{name:"Periksa nilai tersimpan",exact:true}).click();
    await dialog.getByRole("button",{name:"Sinkronkan rekap",exact:true}).waitFor();
    assert.equal(await dialog.getByLabel("Nilai",{exact:true}).inputValue(),"0");
    assert.equal(writes.length,3,"readback must not regrade");
    await dialog.getByRole("button",{name:"Sinkronkan rekap",exact:true}).click();
    await dialog.waitFor({state:"hidden"});
    assert.deepEqual(writes,[{userId:"offline",syncOnly:true},{userId:"offline",syncOnly:true},{userId:"pending",nilai:0,catatan:"QA nilai nol"},{userId:"pending",syncOnly:true}]);
    await page.getByRole("button",{name:/Murid Kirim QA/}).click();
    await dialog.getByLabel("Nilai",{exact:true}).fill("40");
    await dialog.getByLabel("Catatan guru",{exact:true}).fill("draf 40");
    mode="superseded-edit";
    await dialog.getByRole("button",{name:"Simpan Penilaian",exact:true}).click();
    await dialog.getByText("Nilai berubah karena penyuntingan lain; tinjau nilai terbaru.",{exact:true}).waitFor();
    assert.equal(await dialog.getByLabel("Nilai",{exact:true}).inputValue(),"40","do not silently replace teacher's draft");
    assert.equal(await dialog.getByRole("button",{name:"Simpan Penilaian",exact:true}).isDisabled(),true);
    assert.equal(await dialog.getByText(/Nilai tersimpan/).count(),0);
    await dialog.getByRole("button",{name:"Periksa nilai tersimpan",exact:true}).click();
    await dialog.getByText("Sudah dinilai · 85",{exact:true}).waitFor();
    assert.equal(await dialog.getByLabel("Nilai",{exact:true}).inputValue(),"85");
    assert.equal(writes.length,5,"superseded draft never auto-resubmitted");
    await dialog.getByLabel("Nilai",{exact:true}).fill("101");
    assert.equal(await dialog.getByRole("button",{name:"Simpan Penilaian",exact:true}).isDisabled(),true);
    await dialog.getByLabel("Nilai",{exact:true}).fill("40.5");
    await dialog.getByLabel("Catatan guru",{exact:true}).fill("decimal QA");
    mode="decimal";
    await dialog.getByRole("button",{name:"Simpan Penilaian",exact:true}).click();
    await dialog.waitFor({state:"hidden"});
    await page.getByText("Sudah dinilai · 41",{exact:true}).waitFor();
    assert.equal(writes.length,6);
    await page.getByRole("button",{name:"Ganti kelas QA",exact:true}).click();
    await page.getByRole("button",{name:/Murid B QA/}).waitFor();
    assert.equal(await page.getByText("Murid Kirim QA",{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
    await page.screenshot({path:out+"/"+width+"-scope.png",fullPage:true});
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log("P13 teacher practice UI PASS: truthful status, filter, zero, pending readback, sync-only, class switch");
}finally{await browser.close();}
