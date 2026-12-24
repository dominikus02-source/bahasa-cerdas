// Actual join route + actual consent/role/provisioning helpers; in-memory deps only.
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {runInNewContext} from "node:vm";
import * as moduleApi from "node:module";
const root=new URL("../",import.meta.url), req=createRequire(import.meta.url);
let ts; try {ts=req("typescript");} catch {}
function compile(path){
 const source=readFileSync(new URL(path,root),"utf8");
 if(ts)return ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 // Offline Node24 fallback, preserve actual handler/helper bodies.
 let text=moduleApi.stripTypeScriptTypes(source,{mode:"strip"});
 const exports=[];
 text=text.replace(/import\s*\{([\s\S]*?)\}\s*from\s*"([^"]+)";/g,(_,names,path)=>"const {"+names+"}=require("+JSON.stringify(path)+");");
 text=text.replace(/export\s+(async\s+function|function|const)\s+(\w+)/g,(_,kind,name)=>{exports.push(name);return kind+" "+name;});
 return text+"\nObject.assign(exports,{"+exports.join(",")+"});";
}
const sources=Object.fromEntries(["app/api/group/join/route.ts","app/api/group/[id]/student/route.ts","app/api/group/memberships/route.ts","lib/auth/student-consent-access.ts","lib/auth/student-provisioning.ts","lib/auth/roles.ts"].map(path=>[path,compile(path)]));
function setup({status="GRANTED",expired=false,role="MURID",linked=true,auth=true,user=true,existing=false,consentError=false,validCode=true,verification=true}={}){
 const log=[]; const group={id:"class-qa",teacherId:"teacher-qa",teacher:{id:"teacher-qa",fullName:"QA synthetic"},name:"QA only",grade:"4"};
 const db={user:{findUnique:async({where})=>{assert.equal(where.supabaseId,"auth-qa");log.push("user");return user?{id:"pupil-qa",role,fullName:"QA"}:null;}},
 studentGuardianConsent:{findUnique:async({where,select})=>{assert.equal(where.studentAuthId,"auth-qa"); assert.equal(select.status,true);assert.equal(select.verifiedUntil,true);log.push("consent");if(consentError)throw Error("QA failure");return linked?{status,verifiedUntil:new Date(Date.now()+(expired?-60000:60000))}:null;}},
 group:{findUnique:async({where})=>{log.push("group");assert.equal(where.isActive,true);assert.equal(where.accessCode,"QATEST");return validCode?group:null;}},
 groupMember:{findMany:async({where,include,take})=>{log.push("memberships");assert.equal(where.userId,"pupil-qa");assert.equal(take,50);assert.equal(include.group.include.members.include.user.select.fullName,true);return existing?[{id:"old",group:{...group,members:[{user:{id:"other-qa",fullName:"QA other"}}]}}]:[];},findUnique:async({where,include})=>{log.push("membership");assert.equal(where.groupId_userId.userId,"pupil-qa");assert.equal(where.groupId_userId.groupId,"class-qa");if(!existing)return null;if(include){log.push("roster");return {id:"old",role:"anggota",group:{...group,members:[{role:"ketua",user:{id:"peer-qa",fullName:"QA peer",avatar:null}}]}};}return {id:"old"};},create:async()=>{log.push("create");return {id:"new"};},count:async()=>{log.push("count");return 1;}},
 notifikasi:{create:async()=>{log.push("notice");return {};}}};
 const mocks={
 "next/server":{NextResponse:{json:(body,init={})=>({body,status:init.status??200})}},
 "@/lib/supabase/server":{createClient:async()=>({auth:{getUser:async()=>({data:{user:auth?{id:"auth-qa"}:null}})}})},
 "@/lib/db":{db},
 "@/lib/analytics/product-event-store":{recordProductEvent:async()=>{log.push("event");},PRODUCT_EVENT_F5_FIRST_JOIN:"F5"},
 "@/lib/commission/attribution":{ensureAttributionOnClassJoin:async()=>{log.push("attribution");return {skipped:false};}},
 "@/lib/guru/risk/signals":{recordRiskSignal:async()=>{log.push("risk");}},
 };
 function load(path){const exports={};runInNewContext(sources[path],{exports,Date,process:{env:{BC_REQUIRE_STUDENT_VERIFICATION:verification?"1":"0"}},console:{error:()=>log.push("error")},require(name){if(name in mocks)return mocks[name];const local=name.replace(/^@\//,"")+".ts"; if(local in sources)return load(local);throw Error("Unexpected import "+name);}});return exports;}
 return {log,list:()=>load("app/api/group/memberships/route.ts").GET({}),get:()=>load("app/api/group/[id]/student/route.ts").GET({}, {params:Promise.resolve({id:"class-qa"})}),post:()=>load("app/api/group/join/route.ts").POST({json:async()=>{log.push("body");return {accessCode:"qatest"};}})};
}
const noAccess=["body","group","membership","create","count","event","attribution","notice","risk"];
for(const [name,opts] of [["pending",{status:"PENDING"}],["revoked",{status:"REVOKED"}],["expired",{expired:true}],["existing membership revoked",{status:"REVOKED",existing:true}]]){
 test(name+" denied before class info, no side effects",async()=>{const f=setup(opts),r=await f.post();assert.equal(r.status,403);assert.equal(r.body.code,"STUDENT_CONSENT_REQUIRED");assert.deepEqual(f.log,["user","consent"]);assert.equal("group" in r.body,false);});
}
test("consent lookup failure closed, no class reads",async()=>{const f=setup({consentError:true}),r=await f.post();assert.equal(r.status,500);assert.deepEqual(f.log,["user","consent","error"]);});
test("granted and legacy unlinked remain allowed, existing granted membership stays 409",async()=>{
 for(const opt of [{},{linked:false},{status:"REVOKED",verification:false},{role:"GURU"},{role:"ADMIN"}]){const f=setup(opt),r=await f.post();assert.equal(r.status,200);assert.equal(r.body.group.guruNama,"QA synthetic");assert.equal("teacher" in r.body.group,false);for(const k of ["create","event","attribution","notice"])assert.equal(f.log.filter(x=>x===k).length,1);}
 const f=setup({existing:true}),r=await f.post();assert.equal(r.status,409);assert.equal(r.body.group.id,"class-qa");assert.equal(f.log.includes("create"),false);
});
test("unsigned, missing user and UMUM unchanged; no class data or side effects",async()=>{for(const [opt,status] of [[{auth:false},401],[{user:false},404],[{role:"UMUM"},403]]){const f=setup(opt),r=await f.post();assert.equal(r.status,status);assert.equal("group" in r.body,false);assert.equal(f.log.some(x=>noAccess.includes(x)),false);}});
test("invalid class code with consent still 404 and no membership writes",async()=>{const f=setup({validCode:false}),r=await f.post();assert.equal(r.status,404);assert.deepEqual(f.log,["user","consent","body","group"]);});

for(const [name,opts] of [["pending",{status:"PENDING"}],["revoked",{status:"REVOKED"}],["expired",{expired:true}]]){
 test("roster "+name+" denied even with membership, no data",async()=>{const f=setup({...opts,existing:true}),r=await f.get();assert.equal(r.status,403);assert.equal(r.body.code,"STUDENT_CONSENT_REQUIRED");assert.deepEqual(f.log,["user","consent"]);assert.equal("group" in r.body,false);});
}
test("roster consent lookup failure no membership query",async()=>{const f=setup({consentError:true,existing:true}),r=await f.get();assert.equal(r.status,500);assert.deepEqual(f.log,["user","consent","error"]);});
test("roster granted and legacy members retain current data-only access",async()=>{for(const opt of [{},{linked:false},{role:"GURU"},{role:"ADMIN"}]){const f=setup({...opt,existing:true}),r=await f.get();assert.equal(r.status,200);assert.equal(r.body.group.id,"class-qa");assert.equal(r.body.ketua.user.id,"peer-qa");assert.equal(r.body.currentMemberRole,"anggota");assert.equal(f.log.includes("roster"),true);assert.equal(f.log.some(x=>["create","event","attribution","notice","risk"].includes(x)),false);}});
test("roster guest missing user and nonmember remain denied",async()=>{for(const [opt,status,log] of [[{auth:false},401,[]],[{user:false},404,["user"]],[{existing:false},403,["user","consent","membership"]]]){const f=setup(opt),r=await f.get();assert.equal(r.status,status);assert.deepEqual(f.log,log);assert.equal("group" in r.body,false);}});

for(const [name,opts] of [["pending",{status:"PENDING"}],["revoked",{status:"REVOKED"}],["expired",{expired:true}]]){
 test("membership list "+name+" denied before nested peer IDs/names",async()=>{const f=setup({...opts,existing:true}),r=await f.list();assert.equal(r.status,403);assert.equal(r.body.code,"STUDENT_CONSENT_REQUIRED");assert.deepEqual(f.log,["user","consent"]);assert.equal("memberships" in r.body,false);assert.doesNotMatch(JSON.stringify(r.body),/other-qa|QA other/);});
}
test("membership list consent lookup failure closed; no class query or side effects",async()=>{const f=setup({consentError:true,existing:true}),r=await f.list();assert.equal(r.status,500);assert.deepEqual(f.log,["user","consent"]);assert.equal("memberships" in r.body,false);});
test("membership list granted and legacy/adult existing keep exact data-only results",async()=>{for(const opt of [{},{linked:false},{role:"GURU"},{role:"ADMIN"},{status:"REVOKED",verification:false}]){const f=setup({...opt,existing:true}),r=await f.list();assert.equal(r.status,200);assert.equal(r.body.memberships[0].group.members[0].user.id,"other-qa");assert.equal(r.body.memberships[0].group.members[0].user.fullName,"QA other");assert.equal(f.log.includes("memberships"),true);assert.equal(f.log.some(x=>["create","event","attribution","notice","risk"].includes(x)),false);}});
test("membership list guest missing account and empty existing list preserve semantics",async()=>{for(const [opt,status,log] of [[{auth:false},401,[]],[{user:false},404,["user"]],[{existing:false},200,["user","consent","memberships"]]]){const f=setup(opt),r=await f.list();assert.equal(r.status,status);assert.deepEqual(f.log,log);if(status===200)assert.equal(r.body.memberships.length,0);else assert.equal("memberships" in r.body,false);}});
