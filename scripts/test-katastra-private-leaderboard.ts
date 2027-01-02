/** Disposable source-only privacy test; never query production. */
import assert from "node:assert/strict"
import type { Prisma } from "@prisma/client"
import { db } from "../lib/db"
import { readOwnKatastraLeaderboard, currentSchoolYear, currentRegularGrade } from "../lib/katastra/private-leaderboard"
import { E2E_SESSION_COOKIE, signE2eSession } from "../lib/auth/e2e-local"

const url = new URL(process.env.DATABASE_URL ?? "postgresql://invalid/")
assert.equal(url.hostname, "127.0.0.1")
assert.equal(url.pathname, "/katastra_privacy")
assert.equal(process.env.DIRECT_URL, process.env.DATABASE_URL)
assert.ok(!process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL_POOLED === process.env.DATABASE_URL)
assert.equal(process.env.NODE_ENV === "production", false)
assert.equal(process.env.KATASTRA_PRIVACY_TEST, "1")
let passes = 0
const pass = (name: string) => { passes++; console.log("PASS", name) }
const year = currentSchoolYear()
const groupMem = (grade:string,tahunAjaran:string|null,isActive=true) => ({group:{grade,tahunAjaran,isActive}})

async function main() {
  assert.equal(await db.user.count(),0,"DB fixture must be empty")
  assert.equal(currentSchoolYear(new Date("2026-06-30T16:59:59Z")), "2025/2026")
  assert.equal(currentSchoolYear(new Date("2026-06-30T17:00:00Z")), "2026/2027")
  assert.equal(currentRegularGrade([groupMem("VII",year)],year),"VII")
  assert.equal(currentRegularGrade([groupMem("VII",year),groupMem("VII",year)],year),"VII")
  assert.equal(currentRegularGrade([groupMem("VII",year),groupMem("II",year)],year),null)
  assert.equal(currentRegularGrade([groupMem("VII",year),groupMem("VIII",year)],year),null)
  assert.equal(currentRegularGrade([groupMem("VII",year),groupMem("VII",null)],year),null)
  assert.equal(currentRegularGrade([groupMem("VII",year),groupMem("II","1999/2000")],year),"VII")
  assert.equal(currentRegularGrade([groupMem("VII","1999/2000")],year),null)
  assert.equal(currentRegularGrade([groupMem("VII",year,false)],year),null)
  pass("current WIB school year, grade conflict, unknown/stale/inactive class fail closed")

  type Actor = {id:string,role:"MURID"|"GURU"|"ADMIN"|"UMUM",isFounder:boolean}
  // Traced repository adapter verifies early deny doesn't query ANY user
  // statistics, including on authenticated but ineligible class requests.
  let touches = 0, statsReads = 0
  type Store = Pick<Prisma.TransactionClient,"user"|"groupMember"|"arenaJuniorAkun">
  const mock = {
    user: { findUnique: async () => { statsReads++; throw Error("Unauthorized score read") } },
    groupMember: { findMany: async () => { touches++; return [] } },
    arenaJuniorAkun: { findUnique: async () => { touches++; return null } },
  } as unknown as Store
  for (const actor of [null,
    {id:"a",role:"UMUM",isFounder:false}, {id:"b",role:"GURU",isFounder:false},
    {id:"c",role:"ADMIN",isFounder:false}, {id:"d",role:"MURID",isFounder:true},
  ] as (Actor|null)[]) {
    const result = await readOwnKatastraLeaderboard(actor,new Date(),mock)
    assert.equal(result.status,actor ? 403 : 401)
  }
  assert.equal(touches,0)
  assert.equal(statsReads,0)
  assert.equal((await readOwnKatastraLeaderboard({id:"e",role:"MURID",isFounder:false},new Date(),mock)).status,403)
  assert.equal(statsReads,0)
  pass("anonymous, wrong role, founder and ineligible class never query user statistics")

  const make = (id:string,role:Actor["role"],xp:number,founder=false) => db.user.create({data:{
    id,supabaseId:"e2e-local-"+id,email:id+"@e2e.bahasacerdas.local",fullName:"PRIVATE-NAME-"+id,
    avatar:"PRIVATE-AVATAR-"+id,role,xp,level:3,streak:2,isFounder:founder,
  }})
  const teacher = await make("teacher","GURU",700)
  const admin = await make("admin","ADMIN",900)
  const umum = await make("umum","UMUM",910)
  const learner = await make("learner","MURID",123)
  const peer = await make("peer","MURID",99999)
  const junior = await make("junior","MURID",500)
  const unknown = await make("noclass","MURID",700)
  const stale = await make("stale","MURID",800)
  const conflict = await make("conflict","MURID",222)
  const missingYear = await make("missingyear","MURID",221)
  const dedicated = await make("dedicated","MURID",400)
  const founder = await make("founder","MURID",500,true)
  const makeGroup = (id:string,grade:string,tahunAjaran:string|null,isActive=true) => db.group.create({ data:{
    id,name:id,grade,tahunAjaran,isActive,accessCode:"FIXTURE"+id,teacherId:teacher.id,
  }})
  const gr7 = await makeGroup("class7","VII",year)
  const gr3 = await makeGroup("class3","III",year)
  const old = await makeGroup("old7","VII","1999/2000")
  const miss = await makeGroup("missing7","VII",null)
  for(const [u,g] of [[learner,gr7],[peer,gr7],[junior,gr3],[conflict,gr7],[conflict,gr3],[stale,old],[missingYear,miss],[dedicated,gr7],[founder,gr7]]) {
    await db.groupMember.create({data:{userId:u.id,groupId:g.id}})
  }
  await db.arenaJuniorAkun.create({data:{userId:dedicated.id,emailSintetis:"fixture@junior.bahasacerdas.local",dibuatOlehId:teacher.id}})

  const self = await readOwnKatastraLeaderboard(learner)
  assert.equal(self.status,200)
  assert.deepEqual(self.body,{scope:"self",rankAvailable:false,data:[{
    rank:null,name:"Kamu",avatar:null,xp:123,level:3,streak:2,league:"BRONZE",
  }]})
  const text=JSON.stringify(self.body)
  for(const disallowed of ["PRIVATE-NAME","PRIVATE-AVATAR","99999","peer","learner","fullName","userId"]) assert.ok(!text.includes(disallowed))
  pass("eligible VII learner receives exactly own metrics; no names/avatar/peer/false global rank")

  for(const u of [teacher,admin,umum,junior,unknown,stale,conflict,missingYear,dedicated,founder]) {
    const r=await readOwnKatastraLeaderboard(u)
    assert.equal(r.status,403,u.id)
    assert.ok(!("data" in r.body))
  }
  pass("real PostgreSQL roles, Junior account, absent/stale/conflicting/unknown classes denied")

  if (process.env.KATASTRA_PRIVACY_HTTP_URL) {
    const base = new URL(process.env.KATASTRA_PRIVACY_HTTP_URL)
    assert.equal(base.protocol,"http:");assert.equal(base.hostname,"127.0.0.1")
    const fetchRoute=(u:typeof learner|null,query="") => fetch(new URL("/api/katastra/leaderboard"+query,base), {
      headers:u?{Cookie:E2E_SESSION_COOKIE+"="+signE2eSession(u.supabaseId)}:{},redirect:"manual"
    })
    const anon=await fetchRoute(null,"?limit=999999&type=global")
    assert.equal(anon.status,401)
    assert.ok(anon.headers.get("cache-control")?.includes("no-store"))
    assert.ok(!("data" in await anon.json()))
    for(const u of [umum,junior,unknown,conflict,teacher,admin,stale,dedicated,missingYear]) {
      const r=await fetchRoute(u)
      assert.equal(r.status,403,u.id)
      assert.ok(!("data" in await r.json()))
      assert.ok(r.headers.get("cache-control")?.includes("private"))
    }
    const auth=await fetchRoute(learner,"?limit=999999&type=global&userId=peer&groupId=class3")
    assert.equal(auth.status,200)
    assert.ok(auth.headers.get("cache-control")?.includes("no-store"))
    assert.ok(auth.headers.get("vary")?.toLowerCase().includes("cookie"))
    assert.deepEqual(await auth.json(),self.body)
    pass("Next HTTP anonymous401/role/class403; forged params ignored; own data200 and all responses no-store")
  }
  await db.group.update({where:{id:gr7.id},data:{isActive:false}})
  assert.equal((await readOwnKatastraLeaderboard(learner)).status,403)
  pass("class deactivation removes eligibility")
  console.log(`PASS_TOTAL=${passes}`)
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect())
