import assert from "node:assert/strict";
import test from "node:test";
import { juniorHost, juniorDomainEnabled, juniorSessionOptions, isJuniorSessionCookie, juniorPathDecision, juniorMutationAllowed, juniorStaticAllowed, classifyJuniorClass, currentJuniorSchoolYear, decideJuniorAccess } from "../lib/arena-junior/domain";

test("exact host and no suffix, port, URI, or localhost production",()=>{
  assert.equal(juniorHost("junior.bahasacerdas.com",true),true);
  for(const host of ["junior.bahasacerdas.com.evil","eviljunior.bahasacerdas.com","junior.bahasacerdas.com:443","https://junior.bahasacerdas.com","www.bahasacerdas.com","junior.localhost:3000","junior.bahasacerdas.com,foo"]) assert.equal(juniorHost(host,true),false,host);
  assert.equal(juniorHost("junior.localhost:3000",false),true);
  assert.equal(juniorHost("junior.localhost.evil",false),false);
});
test("publication default deny and migration required in production",()=>{
  assert.equal(juniorDomainEnabled({}),false);
  assert.equal(juniorDomainEnabled({NODE_ENV:"production",JUNIOR_DOMAIN_ENABLED:"1"}),false);
  assert.equal(juniorDomainEnabled({NODE_ENV:"production",JUNIOR_DOMAIN_ENABLED:"1",JUNIOR_DOMAIN_LEGACY_COOKIES_MIGRATED:"1"}),true);
  assert.equal(juniorDomainEnabled({NODE_ENV:"development",JUNIOR_DOMAIN_ENABLED:"1"}),true);
});
test("host-only distinct SSR storage namespace",()=>{
  const host="junior.bahasacerdas.com";
  assert.deepEqual(juniorSessionOptions(host),{name:"__Host-bc-junior-auth",secure:true,path:"/",sameSite:"lax"});
  assert.equal(isJuniorSessionCookie("__Host-bc-junior-auth.0",host),true);
  assert.equal(isJuniorSessionCookie("sb-main-auth-token",host),false);
  assert.equal(isJuniorSessionCookie("__Host-bc-junior-authx",host),false);
  assert.equal(juniorSessionOptions("www.bahasacerdas.com"),undefined);
});
test("path allowlist: no regular UI, generic user API, signup, OAuth, callback or admin endpoints",()=>{
  assert.equal(juniorPathDecision("/",false),"landing");
  for(const p of ["/junior","/junior/pratinjau","/junior/pratinjau/bermain-kata","/junior/pratinjau/buku","/junior/pratinjau/guru","/junior-website/daftar","/junior-website/guru","/api/arena-junior/brand/hero-play","/junior/pratinjau/buku/BC-K6-S2-01","/junior/pelajaran/cuid","/api/arena-junior/pelajaran/cuid/submit","/api/arena-junior/pelajaran/cuid/media/clip1","/junior/nalar","/api/arena-junior/pratinjau/art/cerdas","/api/arena-junior/pratinjau/art/dengar-scene","/api/arena-junior/pratinjau/art/bicara-scene","/api/arena-junior/pratinjau/art/baca-scene","/api/arena-junior/pratinjau/art/tulis-scene","/api/arena-junior/pratinjau/art/grade-momo","/api/arena-junior/pratinjau/art/grade-suku","/api/arena-junior/pratinjau/art/grade-rara","/api/arena-junior/pratinjau/art/grade-rima","/api/arena-junior/pratinjau/art/grade-loka","/api/arena-junior/pratinjau/art/grade-pijar","/api/arena-junior/pratinjau/art/grade-aksa","/api/arena-junior/pratinjau/art/hero-play","/api/junior/nalar-preview/index.html","/junior-website/masuk","/api/junior-domain/logout"]) assert.equal(juniorPathDecision(p,false),"allow",p);
  for(const p of ["/nalar","/nalar/guru","/junior/pratinjau/buku/BC-K7-B1-01","/junior/pratinjau/buku/../secret","/b/BC-K1-B1-01","/api/nalar/practice/index.html","/api/arena-junior/brand/manifest.json","/api/arena-junior/brand/../secret","/api/arena-junior/pratinjau/art/manifest.json","/api/arena-junior/pratinjau/art/../secret","/register","/auth/callback","/guru/game","/api/admin/users","/api/user/me","/api/auth/complete-role","/api/auth/login","/api/e2e/masuk","/api/arena-junior-new","/junior-website","/api/junior/nalar-preview/../secret","/manifest.json","/api/arena-junior/pelajaran/id/media/../../secret"]) assert.equal(juniorPathDecision(p,false),"deny",p);
  assert.equal(juniorPathDecision("/login",false),"login");
  assert.equal(juniorPathDecision("/auth/verifikasi-founder",false),"mfa");
  assert.equal(juniorPathDecision("/arena",false),"exit");
  assert.equal(juniorPathDecision("/api/e2e/masuk",true),"allow");
  assert.ok(juniorStaticAllowed("/junior/karakter/zelby_wave.webp"));
  assert.ok(!juniorStaticAllowed("/junior/karakter/../secret.webp"));
  assert.ok(!juniorStaticAllowed("https://example.org/x.png"));
  assert.ok(juniorStaticAllowed("/images/bermain-kata/bermain-kata.webp"));
  assert.ok(!juniorStaticAllowed("/images/bermain-kata/secret.webp"));
});
test("mutations require exact origin; no sibling same-site CSRF",()=>{
  assert.ok(juniorMutationAllowed("POST","junior.bahasacerdas.com","https://junior.bahasacerdas.com",true));
  for(const o of [null,"null","https://www.bahasacerdas.com","https://junior.bahasacerdas.com.evil","http://junior.bahasacerdas.com","https://junior.bahasacerdas.com/path"]) assert.ok(!juniorMutationAllowed("POST","junior.bahasacerdas.com",o,true));
  assert.ok(juniorMutationAllowed("GET","junior.bahasacerdas.com",null,true));
});
test("year boundary Jakarta and strict distinct grade: no guessing",()=>{
  assert.equal(currentJuniorSchoolYear(new Date("2026-06-30T16:59:59Z")),"2025/2026");
  assert.equal(currentJuniorSchoolYear(new Date("2026-06-30T17:00:00Z")),"2026/2027");
  const g=(grade:string,isActive=true,tahunAjaran:string|null="2026/2027")=>({grade,isActive,tahunAjaran});
  assert.equal(classifyJuniorClass([g("VI"),g("VII",false)],"2026/2027"),"junior");
  assert.equal(classifyJuniorClass([g("VI",true,"2025/2026"),g("VII")],"2026/2027"),"senior");
  assert.equal(classifyJuniorClass([g("I"),g("II")],"2026/2027"),"unverified");
  assert.equal(classifyJuniorClass([g("VI"),g("VII")],"2026/2027"),"unverified");
  assert.equal(classifyJuniorClass([g("I",true,null)],"2026/2027"),"unverified");
});
test("roles, consent, class and release state independent",()=>{
  const base={role:"MURID",founder:false,mfaRequired:false,consent:true,kelas:"junior" as const,studentsEnabled:false};
  assert.equal(decideJuniorAccess(base),"closed");
  assert.equal(decideJuniorAccess({...base,studentsEnabled:true}),"student");
  assert.equal(decideJuniorAccess({...base,studentsEnabled:true,consent:false}),"consent");
  assert.equal(decideJuniorAccess({...base,kelas:"senior"}),"senior");
  assert.equal(decideJuniorAccess({...base,kelas:"unverified"}),"class");
  for(const role of ["ADMIN","GURU","UMUM","UNKNOWN"]) assert.equal(decideJuniorAccess({...base,role}),"role");
  assert.equal(decideJuniorAccess({...base,role:"GURU",teachersEnabled:true,hasOwnJuniorClass:true}),"teacher");
  assert.equal(decideJuniorAccess({...base,role:"GURU",teachersEnabled:false,hasOwnJuniorClass:true}),"role");
  assert.equal(decideJuniorAccess({...base,role:"GURU",teachersEnabled:true,hasOwnJuniorClass:false}),"role");
  assert.equal(decideJuniorAccess({...base,role:"ADMIN",teachersEnabled:true,hasOwnJuniorClass:true}),"role");
  assert.equal(decideJuniorAccess({...base,founder:true,mfaRequired:true}),"mfa");
  assert.equal(decideJuniorAccess({...base,founder:true}),"founder");
});
