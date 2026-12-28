// Actual handler + access module in-memory regression. No network, real users or DB.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const root = new URL("../", import.meta.url);
const paths = [
  "lib/karya/access.ts", "lib/account/identity.ts", "lib/auth/student-provisioning.ts",
  "app/api/siswa/karya/route.ts", "app/api/siswa/karya/[id]/route.ts",
  "app/api/siswa/karya/[id]/like/route.ts", "app/api/siswa/karya/[id]/comment/route.ts",
  "app/api/siswa/karya/[id]/report/route.ts", "app/api/siswa/karya/count/route.ts",
  "app/api/siswa/user/[id]/karya/route.ts", "app/api/user/profile/[id]/route.ts",
  "app/api/user/profile/[id]/social/route.ts", "app/api/user/profile/[id]/follow/route.ts", "app/api/user/profile/[id]/like/route.ts",
];
const compiled = Object.fromEntries(paths.map(path => [path, ts.transpileModule(readFileSync(new URL(path, root), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText]));
const sid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12,"0")}`;
const student = (id, n) => ({ id, role:"MURID", supabaseId:sid(n), fullName:`QA FULL NAME ${id}`, nickname:`QA nickname ${id}`, avatar:"https://invalid.example/private-avatar", premiumUntil:new Date(), subscriptions:[], profile:{school:"QA PRIVATE SCHOOL", city:"QA CITY"} });
const own=student("own",1), peer=student("peer",2), other=student("other",3), revoked=student("revoked",4), expired=student("expired",5);
const teacher={id:"teacher",role:"GURU",isFounder:false,fullName:"QA Teacher",supabaseId:sid(6)};
const outsider={id:"outside",role:"GURU",isFounder:false,fullName:"QA Outsider",supabaseId:sid(7)};
const founder={id:"boss",role:"ADMIN",isFounder:true,fullName:"QA Staff"};
const groupe=[{id:"active",isActive:true,teacherId:teacher.id,members:[{role:"member",user:own},{role:"ketua",user:peer},{role:"member",user:revoked},{role:"member",user:expired}]},{id:"unrelated",isActive:true,teacherId:outsider.id,members:[{role:"member",user:other}]},{id:"closed",isActive:false,teacherId:teacher.id,members:[{role:"member",user:other}]}];
const work = user => ({id:`work-${user.id}`,userId:user.id,user,title:`QA work ${user.id}`,content:"QA story",excerpt:"QA story",createdAt:new Date(),coverImage:"https://invalid.example/qa-cover",photos:["https://invalid.example/qa-photo"],likesCount:0,viewsCount:0,comments:[{id:"comment-peer",userId:peer.id,user:peer,content:"QA comment",createdAt:new Date()},{id:"comment-other",userId:other.id,user:other,content:"QA historical comment",createdAt:new Date()}],_count:{likes:0,comments:2}});
const works=[own,peer,other,revoked,expired].map(work);
const plain = x => JSON.parse(JSON.stringify(x));
function setup(actor=own, {consentError=false, cacheError=false}={}) {
 const log=[], queries=[];
 const matches=(w,where={}) => (!where.id || (typeof where.id==="string"?w.id===where.id:!(where.id.notIn||[]).includes(w.id))) && (!where.userId || (typeof where.userId==="string"?w.userId===where.userId:where.userId.in.includes(w.userId))) && (!where.user?.role || w.user.role===where.user.role);
 const db = {
  group:{findMany:async({where})=>{log.push("group");assert.equal(where.isActive,true);const groups=groupe.filter(g=>g.isActive&&(!where.id||g.id===where.id)&&(!where.teacherId||g.teacherId===where.teacherId)&&(!where.members||g.members.some(m=>m.user.id===where.members.some.userId && where.members.some.role.in.includes(m.role))));return groups;}},
  studentGuardianConsent:{findMany:async()=>{log.push("consent");if(consentError)throw Error("QA");return [{studentAuthId:revoked.supabaseId,status:"REVOKED",verifiedUntil:new Date(Date.now()+60000)},{studentAuthId:expired.supabaseId,status:"GRANTED",verifiedUntil:new Date(Date.now()-60000)}];}},
  studentKarya:{
    findMany:async(q)=>{log.push("list");queries.push(plain(q.where));return works.filter(w=>matches(w,q.where)).slice(0,q.take??50);},
    findFirst:async(q)=>{log.push("find");queries.push(plain(q.where));const w=works.find(w=>matches(w,q.where));if(!w)return null;if(q.include?.comments?.where)return {...w,comments:w.comments.filter(c=>q.include.comments.where.userId.in.includes(c.userId))};return w;},
    create:async({data})=>{log.push("CREATE_WORK");return {...data,id:"work-new",createdAt:new Date()}}, update:async()=>{log.push("VIEW_OR_MUTATION");return {likesCount:1}}, count:async(q)=>{log.push("count");queries.push(plain(q.where));return works.filter(w=>matches(w,q.where)).length;},
    aggregate:async()=>({_sum:{likesCount:0,viewsCount:0}}),
  },
  studentKaryaLike:{findMany:async()=>[],findUnique:async()=>null,create:async()=>{log.push("LIKE");return {};}},
  studentKaryaComment:{findUnique:async()=>null,create:async({data})=>{log.push("COMMENT");return {...data,id:"new",user:actor,createdAt:new Date()};}},
  follow:{count:async()=>0,findUnique:async()=>null,findMany:async(q)=>{log.push("SOCIAL_PREVIEW");queries.push(plain(q.where));const allowed=q.where.OR?.find(x=>x.followerId||x.followingId);assert.ok(allowed);return q.where.followingId?[{follower:peer}]:[{following:peer}];}},
  profileLike:{count:async()=>0,findUnique:async()=>null},
  user:{findUnique:async({where})=>[own,peer,other,revoked,expired,teacher,outsider,founder].find(u=>u.id===where.id)||null,findMany:async()=>[]},
  $transaction:async(promises)=>Promise.all(promises),
 };
 const noOp=async()=>{};
 const mocks={
  "next/server":{NextResponse:{json:(body,init={})=>({body:plain(body),status:init.status??200,headers:init.headers??{}})},after:()=>{}},
  "@/lib/supabase/server":{getUser:async()=>{log.push("auth");return actor;}},
  "@/lib/db":{db},"@/lib/rate-limit":{rateLimitRoute:async()=>null},
  "@/lib/redis":{__esModule:true,default:{get:async()=>{log.push("CACHE");if(cacheError)throw Error("cache must not run");return works;},set:noOp,delPattern:noOp}},
  "@/lib/coins":{awardCoins:noOp,trackQuestProgress:noOp,trackDailyStreak:noOp,awardChallengeBonus:noOp,COIN_MENULIS_KARYA:10},
  "@/lib/weekly-challenge":{getWeeklyChallenge:()=>({type:"PUISI",startsAt:new Date()})},
  "@/lib/validations":{karyaSchema:{safeParse:()=>({success:true,data:{judul:"QA text",jenis:"CERPEN",konten:"QA writing"}})},sanitizeTeks:x=>x,commentSchema:{safeParse:()=>({success:true,data:{konten:"QA constructive comment"}})},sanitize:x=>x},
  "@/lib/ai-queue":{invalidateKaryaCache:noOp},"@/lib/learning-loop/activity":{recordActivity:noOp},"@/lib/learning-loop/next-action":{refreshNextAction:noOp},
  "@/lib/gamification/ranks":{RANK_META:{}},
  "@/lib/gamification/teacher-xp":{awardGuruXp:noOp,getMuridGuruIds:async()=>[],notifyGuruMurid:noOp},
  "@/lib/gamification/achievement-engine":{trackAchievement:noOp},"@/lib/nickname":{getDisplayName:u=>u.nickname||u.fullName},
 };
 function load(path){const exports={};runInNewContext(compiled[path],{exports,Date,URL,Set,Map,Promise,process:{env:{BC_REQUIRE_STUDENT_VERIFICATION:"1"}},console:{error:()=>log.push("error")},require(name){if(name in mocks)return mocks[name];const local=name.replace(/^@\//,"")+".ts";if(local in compiled)return load(local);throw Error("Unexpected import "+name);}});return exports;}
 const request=(query="",body={})=>({url:"https://qa.invalid/"+query,nextUrl:new URL("https://qa.invalid/"+query),json:async()=>body});
 const params=id=>({params:Promise.resolve({id})});
 const create=(body)=>load(paths[3]).POST(request("",body));
 const list=(q="")=>load(paths[3]).GET(request(q));
 const detail=(id="work-peer")=>load(paths[4]).GET(request(),params(id));
 const like=(id="work-peer")=>load(paths[5]).POST(request(),params(id));
 const comment=(id="work-peer")=>load(paths[6]).POST(request("",{content:"QA feedback"}),params(id));
 const report=(id="work-peer")=>load(paths[7]).POST(request(),params(id));
 const count=()=>load(paths[8]).GET(request("?type=PUISI"));
 const userWorks=id=>load(paths[9]).GET(request(),params(id));
 const profile=id=>load(paths[10]).GET(request(),params(id));
 const profileSocial=id=>load(paths[11]).GET(request(),params(id));
 const followProfile=id=>load(paths[12]).POST(request(),params(id));
 const likeProfile=id=>load(paths[13]).POST(request(),params(id));
 return {log,queries,list,detail,like,comment,report,count,userWorks,profile,create,profileSocial,followProfile,likeProfile};
}
const denied = ["list","find","count","CACHE","VIEW_OR_MUTATION","LIKE","COMMENT"];
for(const method of ["list","detail","like","comment","report","count","userWorks","profile","profileSocial"]){
 test(`guest ${method} rejected before data`,async()=>{const f=setup(null),r=await f[method]("other");assert.equal(r.status,401);assert.deepEqual(f.log,["auth"]);assert.ok(!f.log.some(x=>denied.includes(x)));});
}
test("class member and class leader can see connected works, no raw peer identity",async()=>{const f=setup(own,{cacheError:true});const r=await f.list("?scope=global");assert.equal(r.status,200);assert.deepEqual(r.body.karya.map(w=>w.userId),["own","peer"]);const p=r.body.karya.find(w=>w.userId==="peer").user;assert.equal(p.fullName,peer.nickname);assert.equal(p.avatar,null);assert.equal("profile" in p,false);assert.equal("subscriptions" in p,false);assert.equal("premiumUntil" in p,false);assert.equal(r.body.karya[1].coverImage,null);assert.deepEqual(r.body.karya[1].photos,[]);assert.equal(r.body.karya[0].coverImage,"https://invalid.example/qa-cover");assert.equal(r.headers["Cache-Control"],"private, no-store");assert.ok(!f.log.includes("CACHE"));});
test("all featured queries, school and legacy scope remain bounded; group id cannot widen",async()=>{for(const q of ["?featured=true","?scope=school","?scope=students","?groupId=active&featured=true"]){const f=setup();const r=await f.list(q);assert.equal(r.status,200);assert.ok(r.body.karya.every(w=>["own","peer"].includes(w.userId)));for(const where of f.queries){assert.ok(where.userId.in.every(id=>["own","peer","teacher"].includes(id)));}}for(const g of ["closed","unrelated"]){const f=setup();const r=await f.list("?groupId="+g);assert.equal(r.status,403);assert.ok(!f.log.includes("list"));}});
test("raw name search removed and unrelated cursor not accepted",async()=>{const f=setup();const r=await f.list("?q=QA&cursor=work-other");assert.equal(r.status,404);assert.doesNotMatch(JSON.stringify(f.queries),/fullName/);assert.ok(!f.log.includes("list"));});
test("teacher may monitor own authorized students; unrelated teacher and ordinary account denied",async()=>{const a=setup(teacher);const r=await a.list();assert.equal(r.status,200);assert.deepEqual(r.body.karya.map(w=>w.userId),["own","peer"]);assert.equal(r.body.karya[0].user.fullName,own.fullName);const b=setup(outsider);assert.equal((await b.detail("work-own")).status,404);assert.ok(!b.log.includes("VIEW_OR_MUTATION"));assert.equal((await setup({id:"adult",role:"UMUM"}).list()).status,403);});
test("founder retains authorized moderation scope",async()=>{const f=setup(founder);const r=await f.list();assert.equal(r.status,200);assert.equal(r.body.karya.length,5);});
test("known revoked and expired targets not returned; consent errors fail closed",async()=>{for(const id of ["work-revoked","work-expired","work-other"]){const f=setup();assert.equal((await f.detail(id)).status,404);assert.ok(!f.log.includes("VIEW_OR_MUTATION"));}const f=setup(own,{consentError:true});assert.equal((await f.list()).status,500);assert.ok(!f.log.includes("list"));});
test("allowed detail only then records view; historical unrelated comments excluded",async()=>{const f=setup();const r=await f.detail();assert.equal(r.status,200);assert.equal(r.body.karya.user.fullName,peer.nickname);assert.deepEqual(r.body.karya.comments.map(x=>x.id),["comment-peer"]);assert.ok(f.log.includes("VIEW_OR_MUTATION"));});
test("classroom appreciation preserved: like and constructive comment",async()=>{const f=setup();const l=await f.like();assert.equal(l.status,200);assert.equal(l.body.liked,true);const c=await f.comment();assert.equal(c.status,201);assert.ok(f.log.includes("LIKE"));assert.ok(f.log.includes("COMMENT"));});
test("unrelated cannot like, comment or report; no view or interaction writes",async()=>{for(const method of ["like","comment","report"]){const f=setup();assert.equal((await f[method]("work-other")).status,404);assert.ok(!f.log.some(x=>["LIKE","COMMENT","VIEW_OR_MUTATION"].includes(x)));}});
test("portfolio and student profile metadata both require authorized audience",async()=>{for(const method of ["userWorks","profile"]){const f=setup();assert.equal((await f[method]("other")).status,404);assert.ok(!f.log.includes("list"));const g=setup();assert.equal((await g[method]("peer")).status,200);}});
test("public share metadata is generic and has no DB lookup",()=>{const source=readFileSync(new URL("app/arena/feed/[id]/opengraph-image.tsx",root),"utf8");assert.doesNotMatch(source.replace(/^\s*\/\/.*$/gm,""),/lib\/db|studentKarya|params|fullName|excerpt/);assert.match(source,/Karya BahasaCerdas/);});

test("new writing stays available; attachment pause rejects before writes",async()=>{const f=setup();const a=await f.create({title:"QA",content:"QA",type:"CERPEN"});assert.equal(a.status,201);assert.ok(f.log.includes("CREATE_WORK"));for(const payload of [{coverImage:"https://invalid.example/pic"},{photos:["https://invalid.example/pic"]}]){const g=setup();const r=await g.create(payload);assert.equal(r.status,403);assert.ok(!g.log.includes("CREATE_WORK"));}});

test("social profile preview respects audience and masks student identity",async()=>{const f=setup();assert.equal((await f.profileSocial("other")).status,404);assert.ok(!f.log.includes("SOCIAL_PREVIEW"));const g=setup();const r=await g.profileSocial("peer");assert.equal(r.status,200);assert.equal(r.body.followers[0].displayName,peer.nickname);assert.equal(r.body.followers[0].avatar,null);for(const method of ["followProfile","likeProfile"]){const h=setup();assert.equal((await h[method]("other")).status,403);}});
