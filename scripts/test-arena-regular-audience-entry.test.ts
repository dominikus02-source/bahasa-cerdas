import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  regularEntryPlan, ARENA_SAFE_VERIFICATION_PATH, needsSafeRegularShell, shouldRouteLegacyJuniorHome,
} from "../lib/arena/regular-audience-entry";
import { resolveAudienceLane, GAME_AUDIENCE, type PolicyGates, type TrustedActor } from "../lib/arena/audience-policy";
import { isAudienceCatalogItem, isAudienceGameLink } from "../lib/arena/regular-catalog-filter";

const gates: PolicyGates = { audienceCurationEnabled:true,juniorReleaseReady:true };
const off = {...gates,audienceCurationEnabled:false};
const ids = Object.keys(GAME_AUDIENCE).filter(id=>id!=="nalar");
const student = (grade:string): TrustedActor => ({
  role:"MURID",isFounder:false,
  school:{verified:true,designatedClassId:"a",currentTermId:"x",guardianConsentVerified:true,memberships:[{classId:"a",grade,termId:"x",active:true}]},
});

test("off/no complete migration flags leaves each hub/route unchanged including alias",()=>{
  for(const actor of [student("I"),student("VII"),null,{role:"GURU",isFounder:false},{role:"ADMIN",isFounder:true},{role:"UMUM",isFounder:false}]) {
    assert.deepEqual(regularEntryPlan(actor,off,{registryIds:ids}),{kind:"existing"});
    for(const gameId of [...ids,"kata-play","bad"]) assert.deepEqual(regularEntryPlan(actor,off,{gameId}),{kind:"existing"});
  }
});
test("current unsupported designated class/term adapter (no school evidence) fails safely on all direct routes",()=>{
  const actor={role:"MURID",isFounder:false};
  for(const gameId of [...ids,"kata-play",undefined]) assert.deepEqual(regularEntryPlan(actor,gates,{gameId,registryIds:ids}),{kind:"redirect",to:ARENA_SAFE_VERIFICATION_PATH});
  assert.equal(needsSafeRegularShell(resolveAudienceLane(actor,gates)),true);
});
test("synthetic verified TK–VI student never enters regular hub or direct game including legacy alias",()=>{
  for(const grade of ["TK","I","II","III","IV","V","VI"]) {
    const actor=student(grade);
    assert.equal(needsSafeRegularShell(resolveAudienceLane(actor,gates)),true);
    for(const gameId of [...ids,"kata-play",undefined]) assert.deepEqual(regularEntryPlan(actor,gates,{gameId,registryIds:ids}),{kind:"redirect",to:ARENA_SAFE_VERIFICATION_PATH});
  }
});
test("synthetic verified VII–XII sees same registry subset as direct route; BK and RPG excluded",()=>{
  for(const grade of ["VII","VIII","IX","X","XI","XII"]) {
    const actor=student(grade);
    const p=regularEntryPlan(actor,gates,{registryIds:ids});
    assert.equal(p.kind,"catalog");
    if(p.kind!=="catalog") throw Error("catalog missing");
    const expected=ids.filter(id=>id!=="bermain-kata"&&id!=="rpg");
    assert.deepEqual(p.allowedGameIds,expected);
    assert.equal(p.allowedGameIds.length,12);
    assert.equal(needsSafeRegularShell(resolveAudienceLane(actor,gates)),false);
    for(const gameId of [...ids,"kata-play"]) {
      assert.equal(regularEntryPlan(actor,gates,{gameId}).kind,p.allowedGameIds.includes(gameId)?"existing":"redirect");
    }
  }
});
test("missing/ambiguous/unknown/stale membership never falls through to regular; guard remains in /arena TWA",()=>{
  const a=student("VII");
  const invalid=[
    {...a.school!,verified:false}, {...a.school!,currentTermId:null}, {...a.school!,designatedClassId:null},
    {...a.school!,memberships:[{...a.school!.memberships[0],grade:"SMA"}]},
    {...a.school!,memberships:[...a.school!.memberships,{classId:"b",grade:"VI",termId:"x",active:true}]},
    {...a.school!,memberships:[{...a.school!.memberships[0],termId:"old"}]},
  ];
  for(const school of invalid) assert.deepEqual(regularEntryPlan({...a,school},gates,{gameId:"menara"}),{kind:"redirect",to:ARENA_SAFE_VERIFICATION_PATH});
  assert.ok(ARENA_SAFE_VERIFICATION_PATH.startsWith("/arena/"));
});
test("founder/GURU existing review and UMUM solo allowlist remain independent when active",()=>{
  for(const actor of [{role:"ADMIN",isFounder:true},{role:"MURID",isFounder:true},{role:"GURU",isFounder:false}]) for(const gameId of [...ids,undefined]) assert.deepEqual(regularEntryPlan(actor,gates,{gameId,registryIds:ids}),{kind:"existing"});
  const umum={role:"UMUM",isFounder:false}; const existing=["bermain-kata","menara"];
  for(const gameId of [undefined,"bermain-kata","kata-play","menara"]) assert.deepEqual(regularEntryPlan(umum,gates,{gameId,umumAllowlistedGameIds:existing}),{kind:"existing"});
  assert.deepEqual(regularEntryPlan(umum,gates,{gameId:"kuis-tempur",umumAllowlistedGameIds:existing}),{kind:"redirect",to:"/umum"});
  assert.deepEqual(regularEntryPlan(null,gates,{gameId:"menara"}),{kind:"redirect",to:"/arena/login"});
});
test("filtered cards, hero candidates, recent and promo links share allowed IDs; empty never falls back",()=>{
  const allowed=["menara","kuis-tempur"];
  assert.equal(isAudienceCatalogItem("bermain-kata",allowed),false);
  assert.equal(isAudienceGameLink("/arena/game/bermain-kata",allowed),false);
  assert.equal(isAudienceGameLink("/arena/game/kata-play?x=1",allowed),false);
  assert.equal(isAudienceGameLink("/arena/game/kuis-tempur",allowed),true);
  assert.equal(isAudienceGameLink("/arena/player",allowed),true);
  assert.equal(isAudienceCatalogItem("menara",[]),false);
  assert.equal(isAudienceCatalogItem("bermain-kata",undefined),true);
});
test("each real direct page and alias calls common server guard; legacy client engines are byte-identical",()=>{
  const pages=[...ids,"kata-play","rpg/preview"];
  for(const id of pages) {
    const src=readFileSync(new URL("../app/arena/game/"+id+"/page.tsx",import.meta.url),"utf8");
    assert.ok(!src.startsWith('"use client"'),id+" lacks server wrapper");
    assert.ok(src.includes('await enforceRegularGamePage("'+id.split("/")[0]+'"'),id+" guard missing");
  }
  for(const [id,client] of [["adu-cepat","AduCepatClient"],["misi-kata","MisiKataClient"],["tantang","TantangClient"]]) {
    const old=execFileSync("git",["show","d02f6057:app/arena/game/"+id+"/page.tsx"],{encoding:"utf8"});
    const moved=readFileSync(new URL("../app/arena/game/"+id+"/"+client+".tsx",import.meta.url),"utf8");
    assert.equal(old,moved,id+" engine logic changed");
  }
});
test("hub, homepage, hard shell guard wired and server facts not supplied by URL",()=>{
  const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  for(const p of ["app/arena/game/page.tsx","app/arena/page.tsx"]) assert.ok(read(p).includes("await regularCatalogFor(user)"));
  assert.ok(read("components/arena/ArenaHomepage.tsx").includes("isAudienceCatalogItem(game.id, props.allowedGameIds)"));
  const hub=read("components/arena/game-hub/GameHubClient.tsx");
  assert.ok(hub.includes("isAudienceCatalogItem(g.id, allowedGameIds)"));
  assert.ok(hub.includes("isAudienceGameLink(slide.href, allowedGameIds)"));
  assert.ok(read("app/arena/layout.tsx").includes("redirect(ARENA_SAFE_VERIFICATION_PATH)"));
  const server=read("lib/arena/regular-audience-server.ts");
  assert.ok(server.includes('import "server-only"'));
  assert.ok(server.includes("getUser()"));
  assert.ok(server.includes("return undefined;"));
  assert.ok(!server.includes("searchParams")&&!server.includes("localStorage"));
});

test("founder regular home must not follow a stale student class in active migration; old helper preserved off",()=>{
  const founder={role:"MURID",isFounder:true};
  assert.equal(shouldRouteLegacyJuniorHome(founder,off),true);
  assert.equal(shouldRouteLegacyJuniorHome(founder,gates),false);
  assert.equal(regularEntryPlan(founder,gates,{registryIds:ids}).kind,"existing");
  assert.equal(regularEntryPlan({role:"ADMIN",isFounder:false},gates,{gameId:"menara"}).kind,"redirect");
});

// The QA-only client registry must never pull the authenticated server page into
// its browser bundle. Reuse exactly the pre-guard game client presentation.
test("visual QA keeps shared game clients and actual server guards independent",()=>{
  const read=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const source=read("app/qa-fixture/client-pages.tsx"), generator=read("scripts/gen-qa-client-pages.mjs");
  const extracted=["benar-salah","bermain-kata","irama-kata","kuis-tempur","lari-kata","menara","petualangan-kata","susun-kata","tebak-kata","teka-teki-silang"];
  for(const id of extracted){
    const before=execFileSync("git",["show","d02f6057:app/arena/game/"+id+"/page.tsx"],{encoding:"utf8"});
    const shared=read(`app/arena/game/${id}/GameClient.tsx`);
    assert.equal(shared,before.replace("bg-[#F2F2F7]","bg-[var(--bc-legacy-game-canvas)]"),id+" client presentation changed");
    assert.ok(read(`app/arena/game/${id}/page.tsx`).includes('from "./GameClient"'));
  }
  assert.ok(read("app/theme/tokens.css").includes("--bc-legacy-game-canvas: #F2F2F7;"));
  for(const [id,client] of [...extracted.map(id=>[id,"GameClient"]),["adu-cepat","AduCepatClient"],["misi-kata","MisiKataClient"],["tantang","TantangClient"]]){
    assert.ok(source.includes(`import("@/app/arena/game/${id}/${client}")`),id+" visual QA mapping missing");
    assert.ok(!source.includes(`import("@/app/arena/game/${id}/page")`),id+" server module leaked into QA client graph");
    assert.ok(generator.includes(`"app/arena/game/${id}/${client}.tsx"`),id+" generator override missing");
  }
  assert.ok(source.includes('import("@/app/qa-fixture/admin-executive-page")'));
});
