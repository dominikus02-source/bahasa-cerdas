import assert from "node:assert/strict";
import http from "node:http";
import { createHmac,randomBytes } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { PrismaClient } from "@prisma/client";
const db=new PrismaClient();
const authBase=process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const host="junior.bahasacerdas.com";
const cookieName="__Host-bc-junior-auth";
const origin="https://"+host;
const asset="/api/arena-junior/pratinjau/art/cerdas";
const preview="/junior/pratinjau?jenjang=K1";
const founderEmail="fixture-founder@example.com";
function makeClient(jar=new Map(),junior=true){
  const auth=createServerClient(authBase,anon,{
    ...(junior?{cookieOptions:{name:cookieName,secure:true,path:"/",sameSite:"lax"}}:{}),
    cookies:{getAll(){return [...jar].map(([name,value])=>({name,value}));},setAll(cookies){for(const {name,value} of cookies){if(value)jar.set(name,value);else jar.delete(name);}}}
  });
  return {auth,jar,cookie:()=>[...jar].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")};
}
function ensure(result,label){assert.equal(result.error,null,label+": "+(result.error?.code||result.error?.name||""));return result.data;}
async function realSession(name,role,founder=false){
  const c=makeClient(),email=name+"@example.com",password=randomBytes(22).toString("base64url")+"aA1!";
  const sign=ensure(await c.auth.auth.signUp({email,password}),"isolated sign-up");
  assert(sign.user?.id);
  const u=await db.user.create({data:{supabaseId:sign.user.id,email,fullName:"Isolated QA "+name,role,isFounder:founder,emailConfirmed:true,onboarded:true}});
  const result=ensure(await c.auth.auth.signInWithPassword({email,password}),"isolated sign-in");
  assert(result.session?.access_token);
  assert([...c.jar.keys()].every(n=>n===cookieName||n.startsWith(cookieName+".")));
  assert(c.jar.size>0);
  return {...c,user:u,email,password};
}
function totp(secret){
  let bits="";
  for(const char of secret.toUpperCase().replace(/=+$/,"")){const idx="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char);assert(idx>=0);bits+=idx.toString(2).padStart(5,"0")}
  const key=Buffer.from((bits.match(/.{8}/g)||[]).map(b=>parseInt(b,2)));
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const h=createHmac("sha1",key).update(counter).digest(),offset=h.at(-1)&15;
  return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,"0");
}
function req(path,c=null,options={}){
  const headers={Host:options.host||host,"X-Forwarded-Proto":"https",...(c?{Cookie:c.cookie()}:{}),...(options.headers||{})};
  const payload=options.body||"";
  if(payload)headers["Content-Length"]=Buffer.byteLength(payload);
  return new Promise((resolve,reject)=>{
    const r=http.request({hostname:"127.0.0.1",port:options.port||3300,path,method:options.method||"GET",headers},response=>{
      const chunks=[];response.on("data",x=>chunks.push(x));response.on("end",()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks)}));response.on("error",reject);
    });
    r.on("error",reject);r.setTimeout(60000,()=>r.destroy(new Error("fixture request timeout")));r.end(payload);
  });
}
let count=0;
function check(label,value){assert.ok(value,label);console.log("PASS "+label);count++}
function destination(r,path){
  if(r.headers.location){return new URL(r.headers.location,origin).pathname===path}
  // Next.js streaming may emit a redirect meta/digest instead of a 30x.
  const s=r.body.toString("utf8");
  return s.includes("NEXT_REDIRECT")&&s.includes(path);
}
const marker=Buffer.concat([Buffer.from("RIFF"),Buffer.from([1,0,0,0]),Buffer.from("WEBP"),Buffer.from([...Array(20).keys()])]);
async function denyAsset(c,label,expected=404){const r=await req(asset,c);check(label+" (HTTP "+r.status+")",r.status===expected&&!r.body.equals(marker)&&(expected!==403||JSON.parse(r.body.toString("utf8")).code==="FOUNDER_MFA_REQUIRED"));}
try{
  assert.equal(process.env.DATABASE_URL,"postgresql://postgres:juniorqa@127.0.0.1:5432/juniorqa");
  assert.equal(process.env.DIRECT_URL,process.env.DATABASE_URL);
  assert.equal(authBase,"http://127.0.0.1:9997");
  assert.equal(await db.user.count(),0);
  const landing=await req("/");
  check("public landing exact host",landing.status===200&&landing.body.toString().includes("Belajar Bahasa Jadi Seru!"));
  check("legacy migration gate default-off even with preview enabled",(await req("/",null,{port:3301})).status===404);
  check("legacy root cookie blocks before rendering",(await req("/",null,{headers:{Cookie:"sb-legacy-auth-token=synthetic"}})).status===409);
  check("Host spoof cannot open Junior access page",(await req("/junior-website/akses",null,{host:"127.0.0.1:3300",headers:{"X-Forwarded-Host":host}})).status===404);
  check("generic auth callback excluded",(await req("/auth/callback?code=fixture")).status===404);
  check("remote-image optimizer excluded",(await req("/_next/image?url=https%3A%2F%2Fexample.org%2Fa.png&w=640&q=75")).status===404);
  check("bearer excluded",(await req("/",null,{headers:{Authorization:"Bearer fixture"}})).status===404);
  await denyAsset(null,"anonymous art denied");
  const bookPath="/junior/pratinjau/buku/BC-K1-B1-01";
  const noBook=r=>!r.body.toString("utf8").includes("Tes Awal");
  check("anonymous protected book denied",noBook(await req(bookPath)));
  const founder=await realSession("fixture-founder","GURU",true);
  check("founder AAL1 access requires verification",destination(await req("/junior-website/akses",founder),"/junior-website/verifikasi"));
  await denyAsset(founder,"AAL1 founder art denied by existing MFA guard",403);
  check("AAL1 founder protected book denied",noBook(await req(bookPath,founder)));
  const enrolled=ensure(await founder.auth.auth.mfa.enroll({factorType:"totp",friendlyName:"isolated-qa"}),"enroll fixture totp");
  const challenged=ensure(await founder.auth.auth.mfa.challenge({factorId:enrolled.id}),"challenge fixture totp");
  if(Date.now()%30000>26000)await new Promise(r=>setTimeout(r,32000-Date.now()%30000));
  ensure(await founder.auth.auth.mfa.verify({factorId:enrolled.id,challengeId:challenged.id,code:totp(enrolled.totp.secret)}),"verify fixture TOTP");
  const session=ensure(await founder.auth.auth.getSession(),"verified fixture session").session;
  check("genuine GoTrue founder JWT AAL2",JSON.parse(Buffer.from(session.access_token.split(".")[1],"base64url").toString("utf8")).aal==="aal2");
  const page=await req(preview,founder);
  const body=page.body.toString("utf8");
  check("AAL2 founder renders class I actual Junior preview",page.status===200&&body.includes("Ayo jelajah kata!")&&body.includes(asset)&&body.includes("Pratinjau pendiri"));
  const bookIndex=await req("/junior/pratinjau/buku?jenjang=K1",founder);
  const bookIndexText=bookIndex.body.toString().replace(/<!--[\s\S]*?-->/g,"");
  console.log("BOOK_INDEX_CHECK",bookIndex.status,bookIndexText.includes("84 dari 84 kode terdaftar"),bookIndexText.includes("Rak buku Junior"));
  check("AAL2 founder book index reads exact 84 source codes",bookIndex.status===200&&bookIndexText.includes("84 dari 84 kode terdaftar")&&bookIndexText.includes("Rak buku Junior"));
  const book=await req(bookPath,founder);
  check("AAL2 founder protected book detail is canonical",book.status===200&&book.body.toString().includes("Tes Awal")&&book.body.toString().includes("BC-K1-B1-01"));
  check("SMP and legacy book routes excluded from Junior host",(await req("/junior/pratinjau/buku/BC-K7-B1-01",founder)).status===404&&(await req("/b/BC-K1-B1-01",founder)).status===404);
  check("teacher NALAR explicitly excluded from Junior host",(await req("/nalar/guru",founder)).status===404&&(await req("/api/nalar/practice/index.html",founder)).status===404);
  const art=await req(asset,founder);
  check("AAL2 founder gets exact protected bytes",art.status===200&&art.body.equals(marker)&&art.headers["cache-control"]?.includes("no-store")&&art.headers["cross-origin-resource-policy"]==="same-origin");
  const scenes=["dengar-scene","bicara-scene","baca-scene","tulis-scene","grade-momo","grade-suku","grade-rara","grade-rima","grade-loka","grade-pijar","grade-aksa","hero-play"];
  for(const [index,scene] of scenes.entries()){
    const scenePath="/api/arena-junior/pratinjau/art/"+scene;
    const expected=Buffer.from(marker);expected[4]=index+5;
    const response=await req(scenePath,founder);
    check("AAL2 founder exact scene: "+scene,body.includes(scenePath)&&response.status===200&&response.body.equals(expected)&&response.headers["cache-control"]?.includes("no-store"));
    const denied=await req(scenePath);
    check("anonymous scene denied: "+scene,denied.status===404&&!denied.body.equals(expected));
  }
  const head=await req(asset,founder,{method:"HEAD"});
  check("authorized HEAD no bytes",head.status===200&&head.body.length===0&&Number(head.headers["content-length"])===marker.length);
  check("art ID outside allowlist denied",(await req("/api/arena-junior/pratinjau/art/unknown",founder)).status===404);
  check("old cookie still blocks valid AAL2 Junior session",(await req(preview,founder,{headers:{Cookie:founder.cookie()+"; sb-legacy-auth-token=synthetic"}})).status===409);
  check("cross-origin logout denied",(await req("/api/junior-domain/logout",founder,{method:"POST",headers:{Origin:"https://www.bahasacerdas.com"}})).status===404);
  // Real ordinary roles, independent GoTrue credentials and fresh DB identities.
  for(const [name,role] of [["teacher","GURU"],["admin","ADMIN"],["student","MURID"],["public","UMUM"]]){
    const ordinary=await realSession("fixture-"+name,role);
    await denyAsset(ordinary,role+" denied on founder private art");
    for(const scene of scenes)check(role+" denied on "+scene,(await req("/api/arena-junior/pratinjau/art/"+scene,ordinary)).status===404);
    check(role+" denied on founder book detail",noBook(await req(bookPath,ordinary)));
    const protectedPage=await req(preview,ordinary);
    check(role+" denied on founder page",!protectedPage.body.toString("utf8").includes("Ayo jelajah kata!"));
  }
  // The two cookie namespaces remain separate. Do not share a real refresh token.
  const main=makeClient(new Map(),false);
  ensure(await main.auth.auth.signInWithPassword({email:founder.email,password:founder.password}),"separate main fixture signin");
  check("separate main auth cookie name",[...main.jar.keys()].every(n=>!n.startsWith(cookieName))&&main.jar.size>0);
  check("main cookie cannot be accepted on Junior",(await req(preview,main)).status===409);
  // Revoking DB role is respected independently of signed claims.
  await db.user.update({where:{id:founder.user.id},data:{isFounder:false}});
  await denyAsset(founder,"founder permission revoked while JWT still valid");
  await db.user.update({where:{id:founder.user.id},data:{isFounder:true}});
  const logout=await req("/api/junior-domain/logout",founder,{method:"POST",headers:{Origin:origin}});
  check("Junior logout succeeds",logout.status===200);
  const set=logout.headers["set-cookie"]||[];
  const safeCookieShape=set.map(raw=>{
    const pieces=raw.split(";").map(x=>x.trim());
    const first=pieces.shift()||"",sep=first.indexOf("=");
    const name=first.slice(0,sep),value=first.slice(sep+1);
    const attributes=Object.fromEntries(pieces.map(x=>{const i=x.indexOf("=");return i<0?[x.toLowerCase(),true]:[x.slice(0,i).toLowerCase(),x.slice(i+1)]}));
    return {scope:name===cookieName||name.startsWith(cookieName+"."),nameKind:name===cookieName?"base":name.startsWith(cookieName+".")?"chunk":"other",empty:value.length===0,secure:attributes.secure===true,pathRoot:attributes.path==="/",domain:"domain" in attributes,maxAgeZero:attributes["max-age"]==="0",expired:typeof attributes.expires==="string"&&Date.parse(attributes.expires)<Date.now(),sameSiteLax:typeof attributes.samesite==="string"&&attributes.samesite.toLowerCase()==="lax"};
  });
  console.log("LOGOUT_COOKIE_SHAPES",JSON.stringify(safeCookieShape));
  check("logout expires only host-scoped Junior cookie(s)",safeCookieShape.length>0&&safeCookieShape.every(s=>s.scope&&s.empty&&s.secure&&s.pathRoot&&!s.domain&&s.maxAgeZero&&s.expired&&s.sameSiteLax));
  const revoked=await founder.auth.auth.refreshSession();
  check("Junior refresh token unusable after local logout",!!revoked.error);
  const unaffected=await main.auth.auth.refreshSession();
  check("separate main session remains valid after Junior logout",!unaffected.error&&!!unaffected.data.session?.access_token);
  check("no learner progress persisted",await db.arenaJuniorProgress.count()===0);
  console.log("JUNIOR_REAL_AUTH_CHECKS="+count);
} finally {await db.$disconnect();}
