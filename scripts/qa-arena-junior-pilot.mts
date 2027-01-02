/** End-to-end candidate QA. ONLY a disposable localhost DB and existing dev fixture authentication. */
import assert from "node:assert/strict"
import { PrismaClient, type ArenaJuniorGrade, type Role } from "@prisma/client"
import { chromium } from "playwright"
import { mkdirSync } from "node:fs"
import curriculum from "../data/arena-junior/curriculum-map.json"
import { SOAL_TK } from "../data/arena-junior/soal-tk"
import { SOAL_K1 } from "../data/arena-junior/soal-k1"
import { tahunAjaranAktual } from "../lib/arena-junior/kurikulum"
import { acakOpsi, benihPercobaan, type Soal } from "../lib/arena-junior/soal"

const databaseUrl = process.env.DATABASE_URL || ""
const database = new URL(databaseUrl)
const base = process.env.QA_BASE || "http://127.0.0.1:3169"
const password = process.env.E2E_LOCAL_PASSWORD || ""
if (database.hostname !== "127.0.0.1" || database.port !== "55691" || database.pathname !== "/junior_ui" ||
  databaseUrl !== process.env.DIRECT_URL || process.env.DATABASE_URL_POOLED || process.env.E2E_LOCAL_AUTH !== "1" ||
  process.env.NODE_ENV === "production" || !password || base !== "http://127.0.0.1:3169") throw Error("Disposable fixture only")
const out = process.env.QA_OUT || "/tmp/arena-junior-qa"
mkdirSync(out, {recursive:true})
const db = new PrismaClient()
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/chromium", args:["--no-sandbox"] })
let checks = 0
function check(label: string, good: unknown) { assert.ok(good,label); console.log("PASS", label); checks++ }

try {
  assert.equal(await db.user.count(), 0)
  assert.equal(await db.arenaJuniorLesson.count(),0)
  const users = await Promise.all(([
    ["founder", "GURU", true], ["teacher", "GURU", false], ["student", "MURID", false], ["admin", "ADMIN", false], ["tk-child", "MURID", false],
  ] as [string,Role,boolean][]).map(([key,role,isFounder]) => db.user.create({data:{supabaseId:"e2e-local-junior-"+key,email:key+"@e2e.bahasacerdas.local",fullName:"Uji "+key,emailConfirmed:true,onboarded:true,isFounder,role}})))
  const founder=users[0]
  const seed: Record<string,Soal[]> = {}
  for (const stage of curriculum.stages.slice(0,6)) {
    const grade=(stage.gradeBand==="TK"?"TK":"K"+stage.gradeBand.slice(-1)) as ArenaJuniorGrade
    for (const unit of stage.units) for (const lesson of unit.lessons) {
      const bank=(grade==="TK"?SOAL_TK:grade==="K1"?SOAL_K1:null)?.[unit.title]
      const soal=bank?.slice((lesson.order-1)*5,lesson.order*5)
      const row=await db.arenaJuniorLesson.create({data:{grade,stageOrder:stage.order,stageTitle:stage.title,unitOrder:unit.order,unitTitle:unit.title,lessonOrder:lesson.order,title:lesson.title,estimatedMinutes:lesson.estimatedMinutes,lessonType:lesson.lessonType,questionCount:lesson.questionCount,characterHint:lesson.characterHint,sourceKey:lesson.id,...(soal?.length?{content:{versi:1,soal}}:{})}})
      if(soal?.length) seed[row.id]=soal
    }
  }
  check("fixture seeded canonical 108 lessons, 33 with original bank content",Object.keys(seed).length===33 && await db.arenaJuniorLesson.count()===108)
  const cold=await browser.newContext()
  const coldPage=await cold.newPage()
  await coldPage.goto(base+"/junior/pratinjau",{waitUntil:"domcontentloaded",timeout:120000})
  await coldPage.waitForURL(url=>url.pathname==="/login"&&url.searchParams.get("next")==="/junior/pratinjau",{timeout:60000})
  check("cold auth redirects to login with safe return",new URL(coldPage.url()).searchParams.get("next")==="/junior/pratinjau")
  await cold.close()
  const login=async (ctx:Awaited<ReturnType<typeof browser.newContext>>, email:string) => {
    const response=await ctx.request.post(base+"/api/e2e/masuk",{data:{email,password}})
    check("actual local fixture auth "+email.split("@")[0],response.status()===200)
  }
  const anon=await browser.newContext()
  const id=Object.keys(seed)[0]
  check("anonymous preview submit denied",(await anon.request.post(base+"/api/arena-junior/pratinjau/pelajaran/"+id+"/submit",{data:{}})).status()===404)
  await anon.close()
  for (const user of users.slice(1)) {
    const ctx=await browser.newContext()
    await login(ctx,user.email)
    const r=await ctx.request.get(base+"/junior/pratinjau",{maxRedirects:0})
    const text=r.status()===200?await r.text():""
    check("nonfounder can't see candidate "+user.role, !text.includes("Ayo kenali dunia!") && !text.includes("Buka pilot NALAR") && !text.includes("Coba Bermain Kata") && (r.status()===200 || r.status()===404 || (r.status()>=300&&r.status()<400)))
    const submit=await ctx.request.post(base+"/api/arena-junior/pratinjau/pelajaran/"+id+"/submit",{data:{}})
    check("nonfounder candidate grading denied "+user.role,submit.status()===404)
    const game=await ctx.request.get(base+"/junior/pratinjau/bermain-kata?jenjang=K1",{maxRedirects:0})
    check("nonfounder game candidate denied "+user.role,(game.status()===200&&!((await game.text()).includes("Pratinjau pendiri · Kelas I."))) ||game.status()===404 || (game.status()>=300&&game.status()<400))
    await ctx.close()
  }
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  await login(ctx,founder.email)
  const page=await ctx.newPage()
  page.setDefaultTimeout(45000)
  const errs: string[]=[]
  page.on("pageerror",error=>errs.push(error.message))
  const r=await page.goto(base+"/junior?jenjang=K1",{waitUntil:"domcontentloaded",timeout:120000})
  await page.getByRole("heading",{name:"Ayo belajar kata!"}).waitFor()
  check("canonical /junior founder redirects staging candidate; grade preserved",r?.status()===200&&page.url().includes("/junior/pratinjau?jenjang=K1"))
  check("actual-ready rows and grade-aware 40-level NALAR",await page.getByText("15 siap dicoba").isVisible()&&await page.getByRole("link",{name:"Buka pilot NALAR"}).isVisible())
  check("Junior NALAR uses only its own old founder route",await page.getByRole("link",{name:"Buka pilot NALAR"}).getAttribute("href")==="/junior/nalar")
  check("playground skills visible and guided practice explicit",await page.getByRole("heading",{name:"Pilih petualangan"}).isVisible()&&await page.getByText("Praktik sederhana, tanpa rekaman, penilaian otomatis, atau penyimpanan jawaban.").isVisible())
  if(process.env.ARENA_JUNIOR_PLAYGROUND_ART_ENABLED==="true"){
    const privateImages=page.locator('img[src^="/api/arena-junior/pratinjau/art/"]')
    await privateImages.first().waitFor()
    await page.waitForFunction(()=>[...document.querySelectorAll('img[src^="/api/arena-junior/pratinjau/art/"]')].filter(el=>(el as HTMLImageElement).loading!=="lazy").every(el=>(el as HTMLImageElement).naturalWidth>0))
    check("private generated art is present and decoded",await privateImages.count()>=7)
    for(const scene of ["dengar-scene","bicara-scene","baca-scene","tulis-scene"]){
      const url=base+"/api/arena-junior/pratinjau/art/"+scene
      const image=page.locator('img[src$="/'+scene+'"]')
      await image.scrollIntoViewIfNeeded(); await image.evaluate(async el=>{await (el as HTMLImageElement).decode()})
      const response=await ctx.request.get(url)
      check("distinct skill scene loaded: "+scene,await image.count()===1&&response.status()===200&&response.headers()["cache-control"]?.includes("no-store")&&(await fetch(url)).status===404)
    }
    for(const buddy of ["grade-momo","grade-suku","grade-rara","grade-rima","grade-loka","grade-pijar","grade-aksa","hero-play"]){
      const path="/api/arena-junior/pratinjau/art/"+buddy
      const image=page.locator('img[src="'+path+'"]')
      await image.scrollIntoViewIfNeeded(); await image.evaluate(async el=>{await (el as HTMLImageElement).decode()})
      check("protected grade art: "+buddy,await image.count()===1&&(await ctx.request.get(base+path)).status()===200&&(await fetch(base+path)).status===404)
    }
    const anonArt=await fetch(base+"/api/arena-junior/pratinjau/art/cerdas")
    check("private art anonymous denied",anonArt.status===404)
    const art=await ctx.request.get(base+"/api/arena-junior/pratinjau/art/cerdas")
    check("founder private art route native 200 no-store",art.status()===200&&art.headers()["cache-control"]?.includes("no-store")&&art.headers()["content-type"]==="image/webp")
    check("unknown private path denied",(await ctx.request.get(base+"/api/arena-junior/pratinjau/art/manifest.json")).status()===404)
    await page.getByRole("button",{name:"Sapa sahabat Junior"}).click()
    check("grade buddy responds to a tap with a greeting",await page.getByRole("status").filter({hasText:"Halo, aku Suku!"}).isVisible())
    await page.emulateMedia({reducedMotion:"reduce"})
    check("reduced motion disables mascot animation",await page.getByRole("button",{name:"Sapa sahabat Junior"}).evaluate(el=>getComputedStyle(el).animationName==="none"))
    await page.emulateMedia({reducedMotion:"no-preference"})
  }
  const shots=[[320,740],[390,844],[844,390],[820,1180],[1180,820],[1440,900]]
  for(const [width,height] of shots){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    const metrics=await page.evaluate(async()=>{
      for(const pic of [...document.images]) if(!pic.complete) {pic.loading="eager";try{await pic.decode()}catch{}}
      const controls=[...document.querySelectorAll("main a, main summary, main button")].filter(el => {const r=el.getBoundingClientRect();return r.height>0&&r.width>0})
      const rects=controls.map(el=>({h:el.getBoundingClientRect().height,w:el.getBoundingClientRect().width}))
      return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,minHit:Math.min(...rects.map(r=>r.h)),broken:[...document.images].filter(im=>im.complete&&im.naturalWidth===0).length}
    })
    check(`responsive ${width}×${height}: no overflow, all controls >=44px, images loaded`,metrics.overflow<=1 && metrics.minHit>=44 && metrics.broken===0)
    await page.screenshot({path:`${out}/junior-${width}x${height}.png`,fullPage:true})
  }
  await page.setViewportSize({width:390,height:844})
  for(const grade of ["K2","K3","K4","K5","K6","TK"]){
    const url=base+"/junior/pratinjau?jenjang="+grade
    const resp=await page.goto(url,{waitUntil:"domcontentloaded"})
    await page.getByRole("heading",{name:({TK:"Ayo kenali dunia!",K1:"Ayo belajar kata!",K2:"Ayo susun kata!",K3:"Ayo baca cerita!",K4:"Ayo pahami bacaan!",K5:"Ayo berpikir!",K6:"Ayo buat karya!"} as Record<string,string>)[grade]}).waitFor()
    await page.getByRole("heading",{name:"NALAR",exact:true}).waitFor()
    check("grade home "+grade,resp?.status()===200)
    check("verified active grade roster "+grade,await page.locator('nav[aria-label="Pilih jenjang pratinjau"] a[aria-current="page"][data-grade="'+grade+'"]').count()===1)
    const eligible=["K2","K3","K4"].includes(grade)
    if(eligible) await page.getByRole("link",{name:"Buka pilot NALAR"}).waitFor()
    check("NALAR age restriction "+grade,(await page.getByRole("link",{name:"Buka pilot NALAR"}).count()===1)===eligible)
    if(grade==="TK"){
      check("PAUD adult accompaniment and no game link",await page.getByText("Ditemani orang dewasa").isVisible()&&await page.getByRole("link",{name:"Coba Bermain Kata"}).count()===0)
      await page.screenshot({path:out+"/junior-PAUD.png",fullPage:true})
    } else if(grade==="K6") {
      check("empty DB grade displays planned, never ready",await page.getByText("0 siap dicoba").isVisible()&&await page.getByText("Peta kurikulum, belum tersedia").isVisible())
    }
  }
  const gameTk=await ctx.request.get(base+"/junior/pratinjau/bermain-kata?jenjang=TK",{maxRedirects:0})
  check("PAUD direct text-only game path denied",gameTk.status()===404||(gameTk.status()===200&&!((await gameTk.text()).includes("Pratinjau pendiri · PAUD / TK."))))
  await page.goto(base+"/junior/pratinjau?jenjang=K1")
  await page.getByRole("link",{name:"Coba Bermain Kata"}).click()
  await page.waitForURL(url=>url.pathname.endsWith("/bermain-kata")&&url.searchParams.get("jenjang")==="K1")
  await page.getByRole("heading",{name:"Bermain Kata"}).waitFor()
  await page.getByRole("button",{name:/Kata Rumpang/}).waitFor()
  check("candidate gameplay uses legible system font", !(await page.locator("main").evaluate(el=>getComputedStyle(el).fontFamily)).includes("Elegant Bloom"))
  check("Bermain Kata actual candidate route; K1 only foundational two mechanics",page.url().includes("/bermain-kata?jenjang=K1")&&await page.getByRole("button",{name:/Kata Rumpang/}).isVisible()&&await page.getByRole("button",{name:/Makna Kata/}).count()===0)
  await page.getByRole("button",{name:/Kata Rumpang/}).click()
  for(let i=0;i<8;i++){
    const right=page.getByRole("button",{name:i===7?"Lihat hasil":"Soal berikutnya"})
    const option=page.getByRole("button",{name:/^[A-Z]$/}).filter({visible:true}).locator("xpath=self::button[not(@disabled)]").first()
    for(let j=0;j<5;j++){
      await right.or(option).first().waitFor({state:"visible"})
      if(await right.isVisible()) break
      await option.click()
    }
    await right.waitFor({state:"visible"})
    await right.click()
    await right.waitFor({state:"hidden"})
  }
  check("game all eight questions reach result",await page.getByRole("heading",{name:/dari 8 kata/}).isVisible())
  check("preview game stores no local BK data",(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("bk_")))).length===0)
  await page.screenshot({path:out+"/junior-bermain-hasil.png",fullPage:true})
  await page.getByRole("button",{name:"Pilih permainan"}).click()
  await page.getByRole("link",{name:"Arena Junior"}).click()
  await page.waitForURL(url=>url.pathname==="/junior/pratinjau"&&url.searchParams.get("jenjang")==="K1")
  check("game return keeps original grade",page.url().includes("pratinjau?jenjang=K1"))
  await page.goto(base+"/junior/pratinjau?jenjang=TK")
  await page.getByRole("link",{name:"Coba pelajaran"}).click()
  await page.getByText("Huruf apa ini?").waitFor()
  const activeId=decodeURIComponent(page.url().split("/").pop()!)
  const soal=acakOpsi(seed[activeId],benihPercobaan(founder.id,activeId,1))
  check("lesson uses legible system font and >=44px back control",!(await page.locator("h1").evaluate(el=>getComputedStyle(el).fontFamily)).includes("Elegant Bloom")&&((await page.getByRole("link",{name:"Keluar dari pelajaran"}).boundingBox())?.height??0)>=44)
  check("real lesson entry renders server-sanitized assessment", !((await page.content()).includes("Ini huruf A, seperti pada kata AYAM.")))
  for(let i=0;i<soal.length;i++){
    const option=soal[i].opsi.findIndex(o=>o.id===soal[i].jawaban)
    await page.locator("button[aria-pressed]").nth(option).click()
    if(i===0){
      await page.waitForTimeout(300)
      check("lesson does not auto-advance on tap",await page.getByRole("progressbar").getAttribute("aria-valuenow")==="1")
      await page.screenshot({path:out+"/junior-pelajaran.png",fullPage:true})
    }
    if(i===soal.length-1) {
      const responsePromise=page.waitForResponse(response=>response.url().includes("/api/arena-junior/pratinjau/pelajaran/")&&response.request().method()==="POST")
      await page.getByRole("button",{name:"Periksa jawaban",exact:true}).click()
      const response=await responsePromise
      const result=await response.json()
      check("server assessed the private fixture correctly; no XP",response.status()===200&&result.nilai===100&&result.xpDiberikan===0&&result.pratinjau===true)
    } else await page.getByRole("button",{name:"Lanjut",exact:true}).click()
  }
  await page.getByRole("heading",{name:"Latihan selesai!"}).waitFor()
  check("PAUD guided completion: no numeric score, stars, or rewards displayed",await page.getByText("Tinjau jawaban bersama pendamping.").isVisible()&&await page.getByText("Tidak ada skor, bintang, XP, atau data yang disimpan.").isVisible()&&await page.getByText(/Benar 5 dari 5 soal/).count()===0&&await page.locator('[aria-label$="bintang"]').count()===0)
  await page.screenshot({path:out+"/junior-pelajaran-hasil.png",fullPage:true})
  check("no progress rows and no founder XP mutation",await db.arenaJuniorProgress.count()===0&&(await db.user.findUnique({where:{id:founder.id}}))?.xp===0)
  const invalid=await ctx.request.post(base+"/api/arena-junior/pratinjau/pelajaran/"+activeId+"/submit",{data:{percobaan:1,jawaban:{}}})
  check("empty answer payload denied",invalid.status()===400)
  await page.getByRole("link",{name:"Kembali ke jalur"}).click()
  await page.waitForURL(url=>url.pathname==="/junior/pratinjau"&&url.searchParams.get("jenjang")==="TK")
  check("lesson return preserves PAUD grade",page.url().includes("jenjang=TK"))
  // Verify the future pupil shell rules on existing local-only legacy routes.
  const teacher=users.find(u=>u.email.startsWith("teacher@"))!
  const student=users.find(u=>u.email.startsWith("student@"))!
  const tkChild=users.find(u=>u.email.startsWith("tk-child@"))!
  for(const [child,grade,code] of [[student,"I","UI-K1"],[tkChild,"TK","UI-TK"]] as const){
    const group=await db.group.create({data:{name:"Fixture "+grade,grade,tahunAjaran:tahunAjaranAktual(),accessCode:code,teacherId:teacher.id}})
    await db.groupMember.create({data:{groupId:group.id,userId:child.id}})
    const childCtx=await browser.newContext({viewport:{width:390,height:844},isMobile:true})
    await login(childCtx,child.email)
    const childPage=await childCtx.newPage()
    await childPage.goto(base+"/junior?jenjang=K6")
    await childPage.getByRole("heading",{name:grade==="TK"?"Belajar bersama pendamping":"Ayo jelajahi bahasa"}).waitFor()
    check("pupil cannot override verified current grade: "+grade,await childPage.locator("nav[aria-label='Pilih jenjang pratinjau']").count()===0&&await childPage.getByText(grade==="TK"?"PAUD/TK · prabaca bersama pendamping":"SD I–III · dasar literasi").isVisible())
    check("child UI no payment or regular Arena game links "+grade,await childPage.locator('a[href^="/murid/premium"],a[href^="/arena/game"]').count()===0)
    if(grade==="TK") check("actual TK shell no scored lesson CTA",await childPage.locator('a[href^="/junior/pelajaran/"]').count()===0)
    await childCtx.close()
  }

  // Media UI: empty fixture audio is a test signal only (not authored voice or content);
  // two original repo pictures are copied to the disposable local private mount.
  if(process.env.ARENA_JUNIOR_MEDIA_ENABLED==="true"){
    const audioId="a".repeat(32), frame1="b".repeat(32), frame2="c".repeat(32)
    const common={perintah:"Pilih satu jawaban uji.",opsi:[{id:"a",label:"A"},{id:"b",label:"B"}],jawaban:"a"} as const
    const listening=await db.arenaJuniorLesson.update({where:{grade_stageOrder_unitOrder_lessonOrder:{grade:"K1",stageOrder:2,unitOrder:5,lessonOrder:1}}, data:{title:"Uji audio internal",content:{versi:1,soal:Array.from({length:5},(_,i)=>({...common,id:"audio-"+i,tipe:"simak-audio",audioClipId:audioId}))}}})
    const story=await db.arenaJuniorLesson.update({where:{grade_stageOrder_unitOrder_lessonOrder:{grade:"K2",stageOrder:3,unitOrder:5,lessonOrder:2}},data:{title:"Uji storyboard internal",content:{versi:1,soal:Array.from({length:5},(_,i)=>({...common,id:"story-"+i,tipe:"cerita-gambar",storyboardFrameIds:[frame1,frame2]}))}}})
    const responses:number[]=[]
    page.on("response", response=>{if(response.url().includes("/media/")) responses.push(response.status())})
    await page.goto(base+"/junior/pratinjau/pelajaran/"+listening.id)
    await page.getByRole("button",{name:"Dengarkan",exact:true}).waitFor()
    check("audio answers disabled before playback",await page.locator("button[aria-pressed]").first().isDisabled())
    await page.getByRole("button",{name:"Dengarkan",exact:true}).evaluate((button:HTMLButtonElement)=>{button.click();button.click()})
    await page.getByText("Suara sudah selesai. Pilih jawaban.").waitFor()
    check("actual audio ended -> options unlocked (double tap safe)",await page.locator("button[aria-pressed]").first().isEnabled()&&responses.some(s=>s===200||s===206))
    await page.getByRole("button",{name:"Putar lagi",exact:true}).click()
    check("audio replay disables answer controls until finished",await page.locator("button[aria-pressed]").first().isDisabled())
    await page.getByText("Suara sudah selesai. Pilih jawaban.").waitFor()
    await page.locator("button[aria-pressed]").first().click()
    await page.getByRole("button",{name:"Lanjut",exact:true}).click()
    await page.getByRole("button",{name:"Dengarkan",exact:true}).waitFor()
    check("new question resets listening ready gate",await page.locator("button[aria-pressed]").first().isDisabled())
    await page.getByRole("button",{name:"Dengarkan",exact:true}).click()
    await page.getByRole("link",{name:"Keluar dari pelajaran"}).click()
    await page.waitForURL(url=>url.pathname==="/junior/pratinjau")
    check("audio unmounted on exit",await page.locator("audio").count()===0)

    await page.goto(base+"/junior/pratinjau/pelajaran/"+story.id)
    await page.getByRole("region",{name:"Cerita dalam gambar"}).waitFor()
    await page.locator("button[aria-pressed]").first().waitFor()
    await page.waitForFunction(()=>[...document.querySelectorAll('button[aria-pressed]')].every(el=>!(el as HTMLButtonElement).disabled))
    check("both protected storyboard images decode before enabling answers",await page.getByRole("region",{name:"Cerita dalam gambar"}).locator("img").evaluateAll(images=>images.length===2&&images.every(image=>(image as HTMLImageElement).naturalWidth>0)))
    await page.route("**/media/"+frame2+"?*",route=>route.abort())
    await page.reload({waitUntil:"domcontentloaded"})
    await page.getByText("Gambar belum lengkap. Tugas ini belum dapat dinilai.").waitFor()
    check("missing storyboard frame blocks answers",await page.locator("button[aria-pressed]").first().isDisabled())
    await page.unroute("**/media/"+frame2+"?*")
    await page.getByRole("button",{name:"Coba lagi",exact:true}).click()
    await page.waitForFunction(()=>[...document.querySelectorAll('button[aria-pressed]')].every(el=>!(el as HTMLButtonElement).disabled))
    check("retry loads verified frame and enables answers",await page.getByRole("region",{name:"Cerita dalam gambar"}).locator("img").evaluateAll(images=>images.length===2&&images.every(image=>(image as HTMLImageElement).naturalWidth>0)))
    // The same protected fixture frames, now as answer choices (not actual authored content).
    const options=await db.arenaJuniorLesson.update({where:{grade_stageOrder_unitOrder_lessonOrder:{grade:"K1",stageOrder:2,unitOrder:1,lessonOrder:1}},data:{title:"Uji gambar pilihan internal",content:{versi:1,soal:Array.from({length:5},(_,i)=>({id:"choice-"+i,tipe:"pilih-gambar",perintah:"Pilih gambar.",opsi:[{id:"a",imageMediaId:frame1},{id:"b",imageMediaId:frame2}],jawaban:"a"}))}}})
    await page.goto(base+"/junior/pratinjau/pelajaran/"+options.id)
    await page.locator("button[aria-pressed]").first().waitFor()
    await page.waitForFunction(()=>[...document.querySelectorAll('button[aria-pressed]')].length===2&&[...document.querySelectorAll('button[aria-pressed]')].every(el=>!(el as HTMLButtonElement).disabled))
    check("protected answer images decode and unlock only after both load",await page.locator("button[aria-pressed] img").evaluateAll(images=>images.length===2&&images.every(el=>(el as HTMLImageElement).naturalWidth>0)))
    await page.route("**/media/"+frame2+"?*",route=>route.abort())
    await page.reload({waitUntil:"domcontentloaded"})
    await page.getByText("Gambar belum tersedia.",{exact:true}).waitFor()
    await page.getByRole("button",{name:"Muat ulang gambar",exact:true}).waitFor()
    check("missing protected choice blocks EVERY answer, external retry remains enabled",(await page.locator('button[aria-pressed]').evaluateAll(buttons=>buttons.length===2&&buttons.every(button=>(button as HTMLButtonElement).disabled)))&&await page.getByRole("button",{name:"Muat ulang gambar",exact:true}).isEnabled())
    await page.unroute("**/media/"+frame2+"?*")
    await page.getByRole("button",{name:"Muat ulang gambar",exact:true}).click()
    await page.waitForFunction(()=>[...document.querySelectorAll('button[aria-pressed]')].length===2&&[...document.querySelectorAll('button[aria-pressed]')].every(el=>!(el as HTMLButtonElement).disabled))
    check("protected choice retry restores all images",await page.locator("button[aria-pressed] img").evaluateAll(images=>images.length===2&&images.every(el=>(el as HTMLImageElement).naturalWidth>0)))
    await page.locator("button[aria-pressed]").first().click()
    await page.getByRole("button",{name:"Lanjut",exact:true}).click()
    await page.waitForFunction(()=>document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")==="2")
    check("protected choice can proceed after actual load",await page.getByRole("progressbar").getAttribute("aria-valuenow")==="2")
    check("media previews do not create learner progress",await db.arenaJuniorProgress.count()===0)
  }
  await page.goto(base+"/guru/beranda",{waitUntil:"domcontentloaded"})
  await page.getByRole("link",{name:/Pratinjau pendiri Arena Junior/}).waitFor()
  check("founder canonical dashboard discovers Arena Junior",await page.getByRole("link",{name:/Pratinjau pendiri Arena Junior/}).isVisible())
  check("browser page exceptions absent",errs.length===0)
  await ctx.close()
  console.log("RESULT "+checks+" checks passed")
} finally {
  await browser.close()
  await db.$disconnect()
}
