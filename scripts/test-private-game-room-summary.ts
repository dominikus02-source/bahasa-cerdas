/** Isolated synthetic PostgreSQL/HTTP fixture, never a real room or school. */
import assert from "node:assert/strict"
import type { Prisma } from "@prisma/client"
import { db } from "../lib/db"
import { readPrivateRoomSummary } from "../lib/game/private-room-summary"
import { currentSchoolYear } from "../lib/katastra/private-leaderboard"
import { E2E_SESSION_COOKIE, signE2eSession } from "../lib/auth/e2e-local"

const url = new URL(process.env.DATABASE_URL ?? "postgresql://invalid/")
assert.equal(url.hostname,"127.0.0.1")
assert.equal(url.pathname,"/room_privacy")
assert.equal(process.env.DIRECT_URL,process.env.DATABASE_URL)
assert.ok(!process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL_POOLED===process.env.DATABASE_URL)
assert.equal(process.env.NODE_ENV === "production",false)
assert.equal(process.env.ROOM_PRIVACY_TEST,"1")
let passes=0
const pass=(name:string)=>{passes++;console.log("PASS",name)}
type Role="MURID"|"GURU"|"ADMIN"|"UMUM"

async function main() {
  assert.equal(await db.user.count(),0)
  let touched=0
  type Store=Pick<Prisma.TransactionClient,"user"|"groupMember"|"arenaJuniorAkun"|"gameRoom">
  const mock={
    user:{findUnique:async()=>({role:"MURID",isFounder:false})},
    groupMember:{findMany:async()=>[]},
    arenaJuniorAkun:{findUnique:async()=>null},
    gameRoom:{findFirst:async()=>{touched++;throw Error("Unauthorized room lookup")}},
  } as unknown as Store
  assert.equal((await readPrivateRoomSummary(null,"ABC234",new Date(),mock)).status,401)
  assert.equal((await readPrivateRoomSummary({id:"x",role:"UMUM",isFounder:false},"ABC234",new Date(),mock)).status,403)
  assert.equal((await readPrivateRoomSummary({id:"x",role:"MURID",isFounder:false},"ABC234",new Date(),mock)).status,403)
  assert.equal((await readPrivateRoomSummary({id:"x",role:"GURU",isFounder:false},"INVALID",new Date(),mock)).status,404)
  assert.equal(touched,0)
  pass("anon/wrong role/no class/invalid code do not query room")

  const make=(id:string,role:Role)=>db.user.create({data:{id,role,supabaseId:"e2e-local-"+id,
    email:id+"@e2e.bahasacerdas.local",fullName:"PRIVATE-NAME-"+id,avatar:"PRIVATE-AVATAR-"+id}})
  const host=await make("host","GURU"), learner=await make("learner","MURID"), peer=await make("peer","MURID")
  const outsider=await make("outsider","MURID"), junior=await make("junior","MURID"), unknown=await make("unknown","MURID")
  const otherTeacher=await make("other-teacher","GURU"), admin=await make("admin","ADMIN"), umum=await make("umum","UMUM")
  const dedicated=await make("dedicated","MURID"), ambiguous=await make("ambiguous","MURID")
  const year=currentSchoolYear()
  const class7=await db.group.create({data:{id:"class7",name:"PRIVATE-CLASS7",grade:"VII",tahunAjaran:year,accessCode:"FIXTURE7",teacherId:host.id}})
  const class3=await db.group.create({data:{id:"class3",name:"PRIVATE-CLASS3",grade:"III",tahunAjaran:year,accessCode:"FIXTURE3",teacherId:host.id}})
  for(const [u,g] of [[learner,class7],[peer,class7],[outsider,class7],[junior,class3],[dedicated,class7],[ambiguous,class7],[ambiguous,class3]]) {
    await db.groupMember.create({data:{userId:u.id,groupId:g.id}})
  }
  await db.arenaJuniorAkun.create({data:{userId:dedicated.id,emailSintetis:"fixture@junior.bahasacerdas.local",dibuatOlehId:host.id}})
  const room=await db.gameRoom.create({data:{id:"private-room1",code:"ABC234",name:"PRIVATE-ROOM-TITLE",hostId:host.id,groupId:class7.id,
    gameType:"KUIS_BATTLE",status:"WAITING",questionCount:10,timePerQuestion:20,questionIds:["PRIVATE-QUESTION-ID"]}})
  const otherRoom=await db.gameRoom.create({data:{id:"private-room2",code:"DEF567",name:"PRIVATE-OTHER-TITLE",hostId:otherTeacher.id,
    questionIds:["PRIVATE-OTHER-QUESTION"]}})
  for(const [u,score] of [[learner,123],[peer,99999],[junior,999],[unknown,555],[dedicated,432],[ambiguous,543]] as const) {
    await db.gameSession.create({data:{roomId:room.id,userId:u.id,playerName:"PRIVATE-PLAYER-"+u.id,
      avatarUrl:"PRIVATE-SESSION-AVATAR-"+u.id,score,correct:2,wrong:1,streak:1,maxStreak:2,answerTimes:[987654]}})
  }
  await db.gameSession.create({data:{roomId:otherRoom.id,userId:outsider.id,playerName:"PRIVATE-OTHER-LEARNER"}})

  const self=await readPrivateRoomSummary(learner,room.code)
  assert.equal(self.status,200)
  assert.deepEqual(self.body,{room:{code:"ABC234",isHost:false,status:"WAITING",gameType:"KUIS_BATTLE",questionCount:10,timePerQuestion:20,currentQuestion:0,
    mySession:{score:123,correct:2,wrong:1,streak:1,maxStreak:2}}})
  const body=JSON.stringify(self.body)
  for(const secret of ["PRIVATE-","99999","peer","learner","answerTimes","hostId","groupId","questionIds","sessions","avatarUrl","private-room1","987654"]) assert.ok(!body.includes(secret))
  const owner=await readPrivateRoomSummary(host,room.code)
  assert.equal(owner.status,200)
  assert.deepEqual(owner.body,{room:{code:"ABC234",isHost:true,status:"WAITING",gameType:"KUIS_BATTLE",questionCount:10,timePerQuestion:20,currentQuestion:0,mySession:null}})
  pass("current eligible participant receives only own stats, host receives metadata only; no names/avatars/peer/session IDs/answerTimes")

  for(const u of [junior,unknown,dedicated,ambiguous,umum]) assert.equal((await readPrivateRoomSummary(u,room.code)).status,403,u.id)
  for(const u of [outsider,otherTeacher,admin]) {
    const result=await readPrivateRoomSummary(u,room.code)
    assert.equal(result.status,404,u.id)
    assert.deepEqual(result,await readPrivateRoomSummary(u,"GHJ789"))
  }
  assert.equal((await readPrivateRoomSummary(learner,otherRoom.code)).status,404)
  pass("known code without registered participant or host gives same 404 as absent; Junior/unknown/conflict/UMUM denied even with synthetic old sessions")

  if(process.env.ROOM_PRIVACY_HTTP_URL) {
    const base=new URL(process.env.ROOM_PRIVACY_HTTP_URL);assert.equal(base.protocol,"http:");assert.equal(base.hostname,"127.0.0.1")
    const fetchRoom=(u:typeof learner|null,path="ABC234",query="") => fetch(new URL("/api/game/room/"+path+query,base),{
      headers:u?{Cookie:E2E_SESSION_COOKIE+"="+signE2eSession(u.supabaseId)}:{},redirect:"manual",
    })
    const anon=await fetchRoom(null)
    assert.equal(anon.status,401)
    assert.ok(anon.headers.get("cache-control")?.includes("no-store"))
    const peerDenied=await fetchRoom(outsider)
    assert.equal(peerDenied.status,404)
    assert.deepEqual(await peerDenied.json(),await (await fetchRoom(outsider,"GHJ789")).json())
    for(const u of [junior,unknown,dedicated,ambiguous,umum]) assert.equal((await fetchRoom(u)).status,403)
    assert.equal((await fetchRoom(learner,"ABC234","?code=DEF567")).status,404)
    assert.equal((await fetchRoom(learner,"ABC234","?code=ABC234&code=DEF567")).status,404)
    const authorized=await fetchRoom(learner,"abc234","?code=ABC234&userId=peer")
    assert.equal(authorized.status,200)
    assert.deepEqual(await authorized.json(),self.body)
    assert.ok(authorized.headers.get("cache-control")?.includes("private"))
    assert.ok(authorized.headers.get("cache-control")?.includes("no-store"))
    const hostRes=await fetchRoom(host)
    assert.equal(hostRes.status,200)
    assert.deepEqual(await hostRes.json(),owner.body)
    pass("actual Next HTTP anon401, unrelated404, Junior403, path/query mismatch404, matching legacy path and own data200/no-store")
  }
  console.log(`PASS_TOTAL=${passes}`)
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect())
