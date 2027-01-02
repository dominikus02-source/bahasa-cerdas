import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, writeFile, rm, symlink, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { createHash } from "node:crypto"
import { readPlaygroundArt, playgroundArtReady, readJuniorBrandArt, juniorBrandArtReady } from "../lib/arena-junior/playground-art"

const hash=(v:Buffer|string)=>createHash("sha256").update(v).digest("hex")
const founder={id:"fixture-founder",isFounder:true}
const fake=Buffer.from("RIFFxxxxWEBPtest") // Synthetic format check, not actual illustrated content.
test("art pack requires private pin + verified founder + dedicated flag; all sixteen private art assets exact",async t=>{
 const root=await mkdtemp(path.join(tmpdir(),"bc-playground-art-"))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const assets:Record<string,unknown>={}
 for(const prefix of ["d03c","d03d","d03e"]) for(let i=1;i<=(prefix==="d03e"?8:4);i++){
  const id=prefix+"000000000000000000000000000"+i
  assert.equal(id.length,32)
  const file=id+".webp"; await writeFile(path.join(root,file),fake)
  assets[id]={kind:"frame",file,mime:"image/webp",bytes:fake.length,sha256:hash(fake)}
 }
 const manifest=JSON.stringify({version:1,assets});await writeFile(path.join(root,"manifest.json"),manifest)
 const env={ARENA_JUNIOR_PLAYGROUND_ART_ENABLED:"true",ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED:"true",ARENA_JUNIOR_PLAYGROUND_ART_ROOT:root,ARENA_JUNIOR_PLAYGROUND_ART_MANIFEST_SHA256:hash(manifest)}
 assert.equal(await playgroundArtReady(founder,env),true)
 for(const name of ["cerdas","kata","baca","tulis","dengar-scene","bicara-scene","baca-scene","tulis-scene","grade-momo","grade-suku","grade-rara","grade-rima","grade-loka","grade-pijar","grade-aksa","hero-play"])assert.deepEqual((await readPlaygroundArt(founder,name,env))?.bytes,fake)
 for(const u of [null,{id:"fixture-guru",isFounder:false},{id:"fixture-murid",isFounder:false},{id:"",isFounder:true}])assert.equal(await readPlaygroundArt(u,"cerdas",env),null)
 for(const name of ["raka","nara","../manifest.json","d03c0000000000000000000000000001","constructor","unknown"])assert.equal(await readPlaygroundArt(founder,name,env),null)
 assert.equal(await readPlaygroundArt(founder,"cerdas",{...env,ARENA_JUNIOR_PLAYGROUND_ART_ENABLED:"false"}),null)
 assert.equal(await readPlaygroundArt(founder,"cerdas",{...env,ARENA_JUNIOR_FOUNDER_PREVIEW_ENABLED:"false"}),null)
 assert.equal(await readPlaygroundArt(founder,"cerdas",{...env,ARENA_JUNIOR_PLAYGROUND_ART_MANIFEST_SHA256:""}),null)
 const asset=path.join(root,"d03c0000000000000000000000000001.webp")
 await writeFile(asset,Buffer.from("RIFFxxxxWEBPfail"))
 assert.equal(await playgroundArtReady(founder,env),false)
 await rm(asset);await symlink(path.join(root,"d03c0000000000000000000000000002.webp"),asset)
 assert.equal(await readPlaygroundArt(founder,"cerdas",env),null)
})
test("native private art route never uses optimizer or opens pupil access",async()=>{
 const route=await readFile("app/api/arena-junior/pratinjau/art/[asset]/route.ts","utf8")
 const page=await readFile("app/junior/pratinjau/page.tsx","utf8")
 assert.match(route,/await getUser\(\)/)
 assert.match(route,/readPlaygroundArt\(user,asset\)/)
 assert.match(route,/private, no-store/)
 assert.match(page,/await playgroundArtReady\(user\)/)
 assert.match(page,/href="\/junior\/nalar"/)
 assert.doesNotMatch(page,/href="\/nalar"/)
 assert.match(page,/tanpa rekaman, penilaian otomatis, atau penyimpanan jawaban/)
})

test("public brand art separate flag, distinct pin, exact image subset; never learner media",async t=>{
 const root=await mkdtemp(path.join(tmpdir(),"bc-junior-brand-"))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const assets:Record<string,unknown>={}
 for(const [prefix,n] of [["d03c",4],["d03d",4],["d03e",8],["d03f",2]] as const) for(let i=1;i<=n;i++){
  const id=prefix+"000000000000000000000000000"+i
  const file=id+".webp";await writeFile(path.join(root,file),fake)
  assets[id]={kind:"frame",file,mime:"image/webp",bytes:fake.length,sha256:hash(fake)}
 }
 const manifest=JSON.stringify({version:1,assets});await writeFile(path.join(root,"manifest.json"),manifest)
 const env={ARENA_JUNIOR_BRAND_ART_ENABLED:"true",ARENA_JUNIOR_BRAND_ART_ROOT:root,ARENA_JUNIOR_BRAND_ART_MANIFEST_SHA256:hash(manifest)}
 assert.equal(await juniorBrandArtReady(env),true)
 assert.deepEqual((await readJuniorBrandArt("register-guru",env))?.bytes,fake)
 assert.equal(await readJuniorBrandArt("hero-play",{...env,ARENA_JUNIOR_BRAND_ART_ENABLED:"false"}),null)
 assert.equal(await readJuniorBrandArt("hero-play",{...env,ARENA_JUNIOR_BRAND_ART_MANIFEST_SHA256:""}),null)
 assert.equal(await readJuniorBrandArt("manifest.json",env),null)
 const alien="d1110000000000000000000000000001"
 assets[alien]={kind:"frame",file:alien+".webp",mime:"image/webp",bytes:fake.length,sha256:hash(fake)}
 await writeFile(path.join(root,alien+".webp"),fake)
 const badManifest=JSON.stringify({version:1,assets});await writeFile(path.join(root,"manifest.json"),badManifest)
 assert.equal(await readJuniorBrandArt("hero-play",{...env,ARENA_JUNIOR_BRAND_ART_MANIFEST_SHA256:hash(badManifest)}),null)
})
