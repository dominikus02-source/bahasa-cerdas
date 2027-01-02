import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {createServerClient} from '@supabase/ssr';
import {PrismaClient} from '@prisma/client';
const db=new PrismaClient();
const authBase=process.env.NEXT_PUBLIC_SUPABASE_URL, anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const base='http://127.0.0.1:3300', disabledBase='http://127.0.0.1:3301';
const founderEmail='fixture-founder@example.com';
const path='/api/junior/nalar-preview/index.html';
const marker='NALAR_QA_SYNTHETIC_MARKER_ONLY';
function client(){
 const jar=new Map();
 const supabase=createServerClient(authBase,anon,{cookies:{getAll(){return [...jar].map(([name,value])=>({name,value}));},setAll(cookies){for(const {name,value} of cookies){if(value)jar.set(name,value);else jar.delete(name);}}}});
 return {supabase, cookie:()=>[...jar].map(([name,value])=>name+'='+encodeURIComponent(value)).join('; ')};
}
function ensure(result,msg){assert.equal(result.error,null,msg+': '+(result.error?.code||result.error?.name||''));return result.data;}
async function realSession(name,role,founder=false){
 const c=client(),email=name+'@example.com',password=randomBytes(22).toString('base64url')+'aA1!';
 const sign=ensure(await c.supabase.auth.signUp({email,password}),'isolated sign-up');
 assert(sign.user?.id);
 await db.user.create({data:{supabaseId:sign.user.id,email,fullName:'Isolated QA '+name,role,isFounder:founder,emailConfirmed:true,onboarded:true}});
 const result=ensure(await c.supabase.auth.signInWithPassword({email,password}),'real sign-in');
 assert(result.session?.access_token);assert(c.cookie().length>0);
 return c;
}
function totp(secret){
 let bits='';for(const char of secret.toUpperCase().replace(/=+$/,'')){const idx='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char);assert(idx>=0);bits+=idx.toString(2).padStart(5,'0')}
 const key=Buffer.from((bits.match(/.{8}/g)||[]).map(b=>parseInt(b,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',key).update(counter).digest(),offset=h.at(-1)&15;
 return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
async function req(url,c,extra={}){return fetch(url,{redirect:'manual',headers:{...(c?{Cookie:c.cookie()}:{}),...extra}});}
async function deny(c,label){const r=await req(base+path,c);assert.equal(r.status,404,`${label} (HTTP ${r.status})`);assert(!(await r.text()).includes(marker),label);}
try{
 assert.equal(process.env.DATABASE_URL.includes('127.0.0.1:5432/nalarqa'),true,'isolated database only');
 assert.equal(authBase,'http://127.0.0.1:9997');
 await deny(null,'anonymous');
 const cold=await req(base+'/nalar',null);
 assert([302,303,307,308].includes(cold.status),`cold status ${cold.status}`);
 const coldLocation=new URL(cold.headers.get('location'),base);
 assert.equal(coldLocation.pathname,'/login');assert.equal(coldLocation.searchParams.get('next'),'/nalar');
 const founder=await realSession('fixture-founder','GURU',true);
 // Authentic Auth session at AAL1 must not receive founder content.
 const preMfa=await req(base+path,founder);
 assert.equal(preMfa.status,403,`founder before MFA (HTTP ${preMfa.status})`);
 assert(preMfa.headers.get('cache-control')?.includes('no-store'));
 const preMfaBody=await preMfa.text();
 assert(!preMfaBody.includes(marker));
 assert.equal(JSON.parse(preMfaBody).code,'FOUNDER_MFA_REQUIRED');
 const enrolled=ensure(await founder.supabase.auth.mfa.enroll({factorType:'totp',friendlyName:'isolated-qa'}),'enroll fixture totp');
 const challenged=ensure(await founder.supabase.auth.mfa.challenge({factorId:enrolled.id}),'challenge fixture');
 if(Date.now()%30000>26000)await new Promise(r=>setTimeout(r,32000-Date.now()%30000));
 ensure(await founder.supabase.auth.mfa.verify({factorId:enrolled.id,challengeId:challenged.id,code:totp(enrolled.totp.secret)}),'verify fixture TOTP');
 const verified=ensure(await founder.supabase.auth.getSession(),'verified session').session;
 const claims=JSON.parse(Buffer.from(verified.access_token.split('.')[1],'base64url').toString('utf8'));
 assert.equal(claims.aal,'aal2');assert(claims.amr.some(x=>x.method==='totp'||x.method==='mfa/totp'));
 const response=await req(base+path,founder);
 assert.equal(response.status,200);assert((await response.text()).includes(marker));assert(response.headers.get('cache-control')?.includes('no-store'));assert.equal(response.headers.get('x-frame-options'),'DENY');
 const page=await req(base+'/junior/nalar',founder);
 assert.equal(page.status,200);assert((await page.text()).includes('Buka pratinjau NALAR'));
 const direct=await req(base+'/nalar',founder);
 assert.equal(direct.status,200);const directBody=await direct.text();
 assert(directBody.includes('Buka pratinjau NALAR'));assert(directBody.includes('/guru/beranda'));assert(directBody.includes('/api/junior/nalar-preview/index.html'));
 assert(direct.headers.get('cache-control')?.includes('no-store'));
 const home=await req(base+'/guru/beranda',founder);assert.equal(home.status,200);
 const homeBody=await home.text();assert(homeBody.includes('Pratinjau founder'));assert(homeBody.includes('href="/nalar"'));
 const flagOffPage=await req(disabledBase+'/nalar',founder);assert(!(await flagOffPage.text()).includes('Buka pratinjau NALAR'));
 const audio=await req(base+'/api/junior/nalar-preview/assets/test.mp3',founder,{Range:'bytes=0-127'});
 assert.equal(audio.status,206);assert.equal((await audio.arrayBuffer()).byteLength,128);
 const disabled=await req(disabledBase+path,founder);assert.equal(disabled.status,404);
 for(const [name,role] of [['fixture-murid','MURID'],['fixture-guru','GURU'],['fixture-admin','ADMIN'],['fixture-umum','UMUM']]){const c=await realSession(name,role);await deny(c,role);const denied=await req(base+'/nalar',c);assert(!(await denied.text()).includes('Buka pratinjau NALAR'),role+' direct denied');if(role==='GURU'){const gh=await req(base+'/guru/beranda',c);assert(!(await gh.text()).includes('Pratinjau founder'),'ordinary guru no card');}}
 const bad=await req(base+path,null,{Authorization:'Bearer not.a.valid-token'});assert.equal(bad.status,404);
 console.log('NALAR_REAL_AUTH_FIXTURE_PASS '+JSON.stringify({realAuth:'GoTrue sign-in and verified TOTP AAL2',founderPage:200,standaloneFounderPage:200,canonicalGuruCard:true,coldLoginNext:true,flagOffStandaloneDenied:true,nonfounderStandaloneDenied:true,ordinaryGuruCardAbsent:true,founderAsset:200,founderAudio:206,flagOff:404,founderBeforeMFA:403,nonfounderDenials:4,anonymous:404,invalidBearer:404,syntheticAssetOnly:true,productionAccess:false}));
} catch(e){console.error('NALAR_REAL_AUTH_FIXTURE_FAILED:', e?.message);process.exitCode=1;} finally{await db.$disconnect();}
