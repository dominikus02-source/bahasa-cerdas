// Focused actual helper replay; no browser, accounts, network or real classes.
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";
const helper=readFileSync(new URL("../lib/classroom/membership-list.ts",import.meta.url),"utf8");
const exports={};
runInNewContext(ts.transpileModule(helper,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date,fetch});
const {loadClassMemberships}=exports;
const plain=value=>JSON.parse(JSON.stringify(value));
const card={id:"synthetic",role:"anggota",joinedAt:"2026-12-24T00:00:00Z",group:{id:"class-qa",name:"QA class",grade:"4"}};
const withPeers={...card,group:{...card.group,members:[{user:{id:"peer",fullName:"QA secret"}}],accessCode:"private"}};
const denied="Persetujuan orang tua atau wali yang berlaku diperlukan untuk menggunakan akun murid ini.";
const fetchResponse=(status,body)=>async(path,init)=>{
 assert.equal(path,"/api/group/memberships");assert.equal(init.cache,"no-store");
 return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
};
test("consent refusal is explicit failure, not an empty list or leaked nested membership",async()=>{
 const r=await loadClassMemberships(fetchResponse(403,{code:"STUDENT_CONSENT_REQUIRED",error:denied,memberships:[{user:{fullName:"QA secret"}}]}));
 assert.deepEqual(plain(r),{ok:false,error:denied});
});
test("authorized empty and nonempty lists both success",async()=>{
 assert.deepEqual(plain(await loadClassMemberships(fetchResponse(200,{memberships:[]}))),{ok:true,memberships:[]});
 assert.deepEqual(plain(await loadClassMemberships(fetchResponse(200,{memberships:[withPeers]}))),{ok:true,memberships:[card]});
});
test("non-consent errors and malformed success fail truthfully",async()=>{
 for(const [status,body] of [[404,{}],[500,{memberships:[]}],[403,{error:"private details"}],[200,{}],[200,{memberships:null}],[200,{memberships:[null]}],[200,{memberships:[{id:"synthetic"}]}],[200,null]]){
  const r=await loadClassMemberships(fetchResponse(status,body));
  assert.equal(r.ok,false);assert.equal(r.error,"Belum dapat memuat kelas. Coba lagi.");
 }
 const network=await loadClassMemberships(async()=>{throw Error("network");});
 const malformed=await loadClassMemberships(async()=>new Response("bad JSON",{status:200}));
 assert.equal(network.ok,false);assert.equal(malformed.ok,false);
});
test("manual retry obtains fresh response, no inferred consent grant or cached result",async()=>{
 let requests=0;
 const fresh=async(path,init)=>{requests++;return fetchResponse(requests===1?403:200,requests===1?{code:"STUDENT_CONSENT_REQUIRED",error:denied}:{memberships:[withPeers]})(path,init);};
 assert.deepEqual(plain(await loadClassMemberships(fresh)),{ok:false,error:denied});
 assert.deepEqual(plain(await loadClassMemberships(fresh)),{ok:true,memberships:[card]});
 assert.equal(requests,2);
});

// Replay exact component callback, not a rendered React tree.
const ui=readFileSync(new URL("../app/(dashboard)/murid/gabung-kelas/page.tsx",import.meta.url),"utf8");
const callback=ui.match(/const fetchGroups = useCallback\((async \(\) => \{[\s\S]*?\n  \}), \[\]\);/)[1];
function fixture(load){
 const state={loading:false,groupsError:"",memberships:[{id:"stale"}],code:"PILOTQA1"};
 const groupsRequest={current:0};
 const fetchGroups=runInNewContext("("+callback+")",{groupsRequest,loadClassMemberships:load,setLoading:v=>state.loading=v,setGroupsError:v=>state.groupsError=v,setMyGroups:v=>state.memberships=v});
 return {state,groupsRequest,fetchGroups};
}
test("exact component callback clears old list on refusal, preserves code, then retry restores normal empty",async()=>{
 let n=0;const f=fixture(async()=>++n===1?{ok:false,error:denied}:{ok:true,memberships:[]});
 await f.fetchGroups();assert.equal(f.state.groupsError,denied);assert.equal(f.state.memberships.length,0);assert.equal(f.state.code,"PILOTQA1");assert.equal(f.state.loading,false);
 await f.fetchGroups();assert.equal(f.state.groupsError,"");assert.equal(f.state.memberships.length,0);assert.equal(f.state.code,"PILOTQA1");assert.equal(n,2);
});
test("old result resolving after latest refusal cannot restore stale membership data",async()=>{
 let release;let n=0;const f=fixture(()=>++n===1?new Promise(r=>release=r):Promise.resolve({ok:false,error:denied}));
 const old=f.fetchGroups();await f.fetchGroups();release({ok:true,memberships:[{id:"old"}]});await old;
 assert.equal(f.state.groupsError,denied);assert.equal(f.state.memberships.length,0);assert.equal(f.state.code,"PILOTQA1");
});
test("source render branches separate loading, failure, empty and authorized list; non-submit retry and associated label",()=>{
 assert.match(ui,/loading \? \([\s\S]*?role="status"[\s\S]*?\) : groupsError \? \([\s\S]*?role="alert"[\s\S]*?type="button"[\s\S]*?fetchGroups\(\)[\s\S]*?\) : myGroups.length === 0/);
 assert.match(ui,/!loading && !groupsError && myGroups.length > 0/);
 assert.match(ui,/htmlFor="class-access-code"/);assert.match(ui,/id="class-access-code"/);
});

// Exact join handler's explicit consent refusal invalidates all previous list epochs.
const joinText=ui.match(/const handleJoin = (async \(e: React.FormEvent\) => \{[\s\S]*?\n  \});/)[1];
function joinFixture(response,load){
 const state={loading:true,groupsError:"",memberships:[card],code:"PILOTQA1",joining:false,error:"",success:null,tracked:0,redirected:0};
 const groupsRequest={current:0},joinRequest={current:0},redirectTimer={current:null};
 const ctx={groupsRequest,joinRequest,redirectTimer,loadClassMemberships:load,
   code:state.code,joining:false,setLoading:v=>state.loading=v,setGroupsError:v=>state.groupsError=v,setMyGroups:v=>state.memberships=v,
   setJoining:v=>state.joining=v,setError:v=>state.error=v,setSuccess:v=>state.success=v,setCode:v=>state.code=v,
   fetch:async()=>response,trackProductEvent:()=>state.tracked++,router:{push:()=>state.redirected++},berandaHref:"/murid/beranda",setTimeout:()=>{state.redirected++;return 1;}};
 const fetchGroups=runInNewContext("("+callback+")",ctx);
 const js=ts.transpileModule("const handler="+joinText+";",{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const join=runInNewContext(js+"\nhandler;",ctx);
 return {state,fetchGroups,join:()=>join({preventDefault(){}})};
}
test("join consent denial removes previously visible/late class card and retains entered code without success",async()=>{
 let release;const f=joinFixture(new Response(JSON.stringify({code:"STUDENT_CONSENT_REQUIRED",error:denied}),{status:403}),()=>new Promise(r=>release=r));
 const pending=f.fetchGroups();
 await f.join();
 assert.equal(f.state.memberships.length,0);assert.equal(f.state.groupsError,denied);assert.equal(f.state.error,denied);
 assert.equal(f.state.code,"PILOTQA1");assert.equal(f.state.success,null);assert.equal(f.state.tracked,0);assert.equal(f.state.redirected,0);
 release({ok:true,memberships:[card]});await pending;
 assert.equal(f.state.memberships.length,0);assert.equal(f.state.groupsError,denied);assert.equal(f.state.loading,false);
});
test("non-2xx malformed join body never produces success or navigation",async()=>{
 const f=joinFixture(new Response(JSON.stringify({group:{id:"class-qa",name:"QA",grade:"4"}}),{status:500}),async()=>({ok:true,memberships:[]}));
 await f.join();assert.equal(f.state.code,"PILOTQA1");assert.equal(f.state.success,null);assert.equal(f.state.tracked,0);assert.equal(f.state.redirected,0);assert.match(f.state.error,/Belum berhasil/);
});
