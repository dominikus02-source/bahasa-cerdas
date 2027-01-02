import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {createServerClient} from '@supabase/ssr';
import {PrismaClient} from '@prisma/client';
const db=new PrismaClient();
const authBase=process.env.NEXT_PUBLIC_SUPABASE_URL, anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const base='http://127.0.0.1:3300', disabledBase='http://127.0.0.1:3301';
const founderEmail='fixture-founder@example.com';
const path='/api/nalar/practice/index.html';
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
 const cold=await req(base+'/nalar/guru',null);assert([302,303,307,308].includes(cold.status));
 const coldLocation=new URL(cold.headers.get('location'),base);assert.equal(coldLocation.pathname,'/login');assert.equal(coldLocation.searchParams.get('next'),'/nalar/guru');
 const founder=await realSession('fixture-founder','GURU',true);
 const preMfa=await req(base+path,founder);assert.equal(preMfa.status,403);assert(!(await preMfa.text()).includes(marker));
 const enrolled=ensure(await founder.supabase.auth.mfa.enroll({factorType:'totp',friendlyName:'isolated-qa'}),'enroll fixture totp');
 const challenged=ensure(await founder.supabase.auth.mfa.challenge({factorId:enrolled.id}),'challenge fixture');
 if(Date.now()%30000>26000)await new Promise(r=>setTimeout(r,32000-Date.now()%30000));
 ensure(await founder.supabase.auth.mfa.verify({factorId:enrolled.id,challengeId:challenged.id,code:totp(enrolled.totp.secret)}),'verify fixture TOTP');
 const session=ensure(await founder.supabase.auth.getSession(),'verified session').session;
 assert.equal(JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url').toString('utf8')).aal,'aal2');
 const teacher=await realSession('fixture-guru','GURU');
 for (const c of [founder,teacher]){
   const response=await req(base+path,c);assert.equal(response.status,200);assert((await response.text()).includes(marker));
   assert(response.headers.get('cache-control')?.includes('no-store'));assert.equal(response.headers.get('x-frame-options'),'DENY');
   const direct=await req(base+'/nalar',c);assert.equal(direct.status,200);const canonicalBody=await direct.text();assert(canonicalBody.includes('Mainkan NALAR')&&canonicalBody.includes('/api/nalar/practice/index.html'));
   const page=await req(base+'/nalar/guru',c);assert.equal(page.status,200);
   const body=await page.text();assert(body.includes('Mainkan NALAR')&&body.includes('/api/nalar/practice/index.html'));
   const home=await req(base+'/guru/beranda',c);assert.equal(home.status,200);
   const homeBody=await home.text();assert(homeBody.includes('href="/nalar/guru"'));assert(!homeBody.includes('Pratinjau founder'));
   const audio=await req(base+'/api/nalar/practice/assets/test.mp3',c,{Range:'bytes=0-127'});assert.equal(audio.status,206);assert.equal((await audio.arrayBuffer()).byteLength,128);
   const disabled=await req(disabledBase+path,c);assert.equal(disabled.status,404);
   const disabledPage=await req(disabledBase+'/nalar/guru',c);assert(!(await disabledPage.text()).includes('Mainkan NALAR'));
 }
 const fallback=await req(disabledBase+'/nalar',founder);assert.equal(fallback.status,200);assert((await fallback.text()).includes('Buka pratinjau NALAR'));
 const old=await req(base+'/api/junior/nalar-preview/index.html',founder);assert.equal(old.status,200);assert((await old.text()).includes(marker));
 const oldTeacher=await req(base+'/api/junior/nalar-preview/index.html',teacher);assert.equal(oldTeacher.status,404);
 for(const [name,role] of [['fixture-murid','MURID'],['fixture-admin','ADMIN'],['fixture-umum','UMUM']]){
   const c=await realSession(name,role);await deny(c,role);
   const denied=await req(base+'/nalar/guru',c);assert(!(await denied.text()).includes('Mainkan NALAR'),role+' direct denied');
 }
 const bad=await req(base+path,null,{Authorization:'Bearer not.a.valid-token'});assert.equal(bad.status,404);
 console.log('NALAR_TEACHER_AUTH_FIXTURE_PASS '+JSON.stringify({realAuth:'GoTrue sign-in and verified TOTP AAL2',teacherPage:200,teacherAsset:200,teacherAudio:206,teacherCard:true,founderFallback:true,oldTeacherDenied:true,flagOff:404,founderBeforeMFA:403,nonteacherDenials:3,anonymous:404,invalidBearer:404,syntheticAssetOnly:true,productionAccess:false}));
} catch(e){console.error('NALAR_TEACHER_AUTH_FIXTURE_FAILED:', e?.message);process.exitCode=1;} finally{await db.$disconnect();}
