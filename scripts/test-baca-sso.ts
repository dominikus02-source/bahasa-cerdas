import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { needsFounderTotp } from "../lib/auth/founder-mfa";
import { BACA_AUTHORIZE_PATH, BACA_CALLBACK, BACA_PROD_CALLBACK, BACA_PROD_ORIGIN, BACA_CLIENT_ID, bacaMfaHref, bacaMfaReturn, parseBacaAuthorize } from "../lib/auth/baca-sso-navigation";
import { bacaEmailFounderMatches, configuredBacaMode, createBacaBroker, BACA_CODE_TTL, BACA_TOKEN_TTL, type BacaStore } from "../lib/baca/sso-core";
const random = () => randomBytes(32).toString("base64url");
const verifier = random(), challenge = createHash("sha256").update(verifier).digest("base64url"), state = random();
const founder = { id: "synthetic-founder", isFounder: true };
const query = () => new URLSearchParams({ response_type:"code", client_id:BACA_CLIENT_ID, redirect_uri:BACA_CALLBACK, state, code_challenge:challenge, code_challenge_method:"S256" });
function fixture(storeOverride?: BacaStore) {
  const values = new Map<string,string>();
  let time = 100000, allowed = true;
  const store: BacaStore = storeOverride || {
    async put(k,v,ttl) { assert([BACA_CODE_TTL,BACA_TOKEN_TTL].includes(ttl)); if(values.has(k)) return false;values.set(k,v);return true; },
    async take(k) { const v = values.get(k); values.delete(k); return v ?? null; },
    async get(k) { return values.get(k) ?? null; }, async del(k) { values.delete(k); },
  };
  const broker = createBacaBroker({ store, now:()=>time, findFounder:async id => allowed && id === founder.id });
  const issue = async () => {
    const url = await broker.issue(founder,state,challenge);
    assert(url); const u = new URL(url); assert.equal(u.origin,new URL(BACA_CALLBACK).origin); assert.equal(u.searchParams.get("state"),state);
    return u.searchParams.get("code")!;
  };
  const body = (code:string) => ({client_id:BACA_CLIENT_ID,redirect_uri:BACA_CALLBACK,code,code_verifier:verifier});
  return {broker,issue,body,values,advance:(ms:number)=>time+=ms,demote:()=>allowed=false};
}
test("exact staging origin, no unknown or duplicate authorization params",()=>{
  assert.deepEqual(parseBacaAuthorize(query()),{ state,challenge });
  for(const [name, val] of [["redirect_uri","https://baca.bahasacerdas.com/auth/baca/callback"],["client_id","other"],["code_challenge_method","plain"],["state","short"],["redirect_uri",BACA_CALLBACK+"?next=evil"]]){
    const p=query();p.set(name,val);assert.equal(parseBacaAuthorize(p),null);
  }
  const p=query();p.append("state",state);assert.equal(parseBacaAuthorize(p),null);
  const ext=query();ext.append("next","https://evil.test");assert.equal(parseBacaAuthorize(ext),null);
});
test("MFA return only accepts validated BACA path, no unrelated redirects",()=>{
  const path=BACA_AUTHORIZE_PATH+"?"+query().toString();
  assert.equal(bacaMfaReturn(path),path);
  assert.equal(new URLSearchParams(bacaMfaHref(path).split("?")[1]).get("next"),path);
  for(const bad of ["/admin","//evil.test","https://staging.bahasacerdas.com"+path,"/auth/baca/authorize/../authorize?"+query(),path+"#evil",path+"&next=/admin",["bad"]]){
    assert.equal(bacaMfaReturn(bad),null);assert.equal(bacaMfaHref(bad),"/auth/verifikasi-founder");
  }
});
test("anonymous, ordinary ADMIN, malformed PKCE, and stale identity denied",async()=>{
  const f=fixture();
  for(const id of [null,{id:founder.id,isFounder:false},{id:"ordinary-admin",isFounder:true}]){
    assert.equal(await f.broker.issue(id,state,challenge),null);
  }
  assert.equal(await f.broker.issue(founder,"bad",challenge),null);
  f.demote();assert.equal(await f.broker.issue(founder,state,challenge),null);
});
test("state roundtrip, PKCE, scoped token, hashed-at-rest, local revoke",async()=>{
  const f=fixture();const code=await f.issue();
  assert(!JSON.stringify([...f.values]).includes(code));
  const result=await f.broker.exchange(f.body(code));assert(result);
  assert.equal(result.scope,BACA_CLIENT_ID);assert.equal(result.expires_in,600);assert.equal(result.token_type,"Bearer");
  assert(!JSON.stringify([...f.values]).includes(result.access_token));
  assert.deepEqual(await f.broker.introspect(result.access_token),{id:founder.id,isFounder:true,scope:BACA_CLIENT_ID});
  assert.equal(await f.broker.exchange(f.body(code)),null);
  assert.equal(await f.broker.revoke(result.access_token),true);
  assert.equal(await f.broker.introspect(result.access_token),null);
});
test("twenty parallel exchanges yield exactly one token",async()=>{
  const f=fixture();const code=await f.issue();
  const results=await Promise.all(Array.from({length:20},()=>f.broker.exchange(f.body(code))));
  assert.equal(results.filter(Boolean).length,1);
});
test("wrong verifier burns code, wrong callback is rejected",async()=>{
  const f=fixture();const code=await f.issue();
  assert.equal(await f.broker.exchange({...f.body(code),redirect_uri:"https://evil.test"}),null);
  assert.equal(await f.broker.exchange({...f.body(code),code_verifier:random()}),null);
  assert.equal(await f.broker.exchange(f.body(code)),null);
});
test("expiry at exact boundary, role revocation before exchange and during session",async()=>{
  const a=fixture();const code=await a.issue();a.advance(BACA_CODE_TTL*1000);assert.equal(await a.broker.exchange(a.body(code)),null);
  const b=fixture(),c=await b.issue();b.demote();assert.equal(await b.broker.exchange(b.body(c)),null);
  const f=fixture();const t=await f.broker.exchange(f.body(await f.issue()));assert(t);f.demote();
  assert.equal(await f.broker.introspect(t.access_token),null);
  const g=fixture();const s=await g.broker.exchange(g.body(await g.issue()));assert(s);g.advance(BACA_TOKEN_TTL*1000);
  assert.equal(await g.broker.introspect(s.access_token),null);
});
test("arbitrary/general bearer, Redis failure, and invalid store record fail closed",async()=>{
  const f=fixture();assert.equal(await f.broker.introspect("header.claims.signature"),null);
  const bad: BacaStore={async put(){throw Error("offline")},async take(){throw Error("offline")},async get(){return '{"hash":"invalid"}'},async del(){throw Error("offline")}};
  const b=fixture(bad);assert.equal(await b.broker.issue(founder,state,challenge),null);assert.equal(await b.broker.exchange(b.body(random())),null);assert.equal(await b.broker.introspect(random()),null);assert.equal(await b.broker.revoke(random()),false);
});

test("production flag defaults denied and requires exact official site; no staging overlap",()=>{
 const env={NODE_ENV:"production",NEXT_PUBLIC_SITE_URL:BACA_PROD_ORIGIN};
 assert.equal(configuredBacaMode(env,true),null);
 assert.equal(configuredBacaMode({...env,BC_BACA_SSO_MODE:"founder-review"},false),null);
 assert.equal(configuredBacaMode({...env,BC_BACA_SSO_MODE:"founder-review"},true),"founder-review");
 assert.equal(configuredBacaMode({...env,BC_BACA_SSO_MODE:"staging-only"},true),null);
 assert.equal(configuredBacaMode({...env,BC_BACA_SSO_MODE:"founder-review",NEXT_PUBLIC_SITE_URL:"https://evil.example"},true),null);
 const p=query();p.set("redirect_uri",BACA_PROD_CALLBACK);
 assert.equal(parseBacaAuthorize(p),null);assert.deepEqual(parseBacaAuthorize(p,BACA_PROD_CALLBACK),{state,challenge});
 assert.equal(bacaMfaReturn(BACA_AUTHORIZE_PATH+"?"+p.toString()),BACA_AUTHORIZE_PATH+"?"+p.toString());
});
test("production scoped tokens independent from staging and invalidated by account logout marker",async()=>{
 const values=new Map<string,string>();let marker:string|null=null;
 const store:BacaStore={async put(k,v){if(values.has(k))return false;values.set(k,v);return true},async take(k){const v=values.get(k);values.delete(k);return v??null},async get(k){return values.get(k)??null},async del(k){values.delete(k)}};
 const config={store,findFounder:async id=>id===founder.id,revocationVersion:async()=>marker};
 const production=createBacaBroker({...config,callback:BACA_PROD_CALLBACK}),stage=createBacaBroker(config);
 const issue=await production.issue(founder,state,challenge);assert(issue);
 assert.equal(new URL(issue).origin,"https://baca.bahasacerdas.com");
 const code=new URL(issue).searchParams.get("code");
 const body={client_id:BACA_CLIENT_ID,redirect_uri:BACA_PROD_CALLBACK,code,code_verifier:verifier};
 assert.equal(await stage.exchange({...body,redirect_uri:BACA_CALLBACK}),null);
 const t=await production.exchange(body);assert(t);
 assert.equal(await stage.introspect(t.access_token),null);
 assert(await production.introspect(t.access_token));
 const pending=await production.issue(founder,state,challenge);assert(pending);
 marker="invalidated-on-BC-logout";
 assert.equal(await production.introspect(t.access_token),null);
 assert.equal(await production.exchange({...body,code:new URL(pending).searchParams.get("code")}),null);
 const fresh=await production.issue(founder,state,challenge);assert(fresh);
 const t2=await production.exchange({...body,code:new URL(fresh).searchParams.get("code")});assert(t2);
 assert(await production.introspect(t2.access_token));
});
test("Staging BACA policy requires AAL2 TOTP independently of legacy pilot",()=>{const user={isFounder:true,email:"synthetic@example.test"};assert.equal(needsFounderTotp(user,{aal:"aal1"},"other@example.test"),false);assert.equal(needsFounderTotp(user,{aal:"aal1"},""),true);assert.equal(needsFounderTotp(user,{aal:"aal2",amr:[{method:"totp"}]},""),false)});

test("BACA production only accepts real confirmed email mapped to current founder",()=>{
 const auth={id:"real-identity",email:"Founder@BahasaCerdas.test",email_confirmed_at:"2026-12-30T12:00:00Z"};
 const account={id:"founder",supabaseId:"real-identity",email:"founder@bahasacerdas.test",isFounder:true};
 assert.equal(bacaEmailFounderMatches(auth,account),true);
 for(const a of [null,{...auth,email_confirmed_at:undefined},{...auth,id:"another-identity"},{...auth,email:"unmatched@example.test"},{...auth,email:undefined}]) assert.equal(bacaEmailFounderMatches(a,account),false);
 for(const u of [null,{...account,isFounder:false},{...account,supabaseId:null},{...account,email:"wrong@example.test"},{...account,id:undefined}]) assert.equal(bacaEmailFounderMatches(auth,u),false);
 assert.equal(bacaEmailFounderMatches({...auth,email:"founder@account.invalid"},{...account,email:"founder@account.invalid"}),false);
});
