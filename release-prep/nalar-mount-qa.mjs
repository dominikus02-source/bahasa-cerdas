import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serveNalarPreview} from './preview-gate.mjs';
const root='/run/nalar-private-v07', manifest=JSON.parse(await readFile(root+'/manifest.json','utf8'));
const sha=d=>createHash('sha256').update(d).digest('hex');
const env={NALAR_FOUNDER_PREVIEW_ENABLED:'true',NALAR_PREVIEW_ROOT:root,NALAR_PREVIEW_MANIFEST_SHA256:'e2f4ec979f00015304d756f8542fa5a64789925777949150b7dd3800edcffaf7'};
const founder={id:'synthetic-founder',isFounder:true};
let ok=0,deny=0,range=0;
for(const [asset,entry] of Object.entries(manifest.files)){
 const segments=asset.split('/');
 const r=await serveNalarPreview({user:founder,env,segments});
 if(r.status!==200||sha(Buffer.from(await r.arrayBuffer()))!==entry.sha256)throw new Error('asset verification failed');
 ok++;
 for(const user of [null,{id:'m',role:'MURID',isFounder:false},{id:'g',role:'GURU',isFounder:false},{id:'a',role:'ADMIN',isFounder:false},{id:'u',role:'UMUM',isFounder:false}]){
  if((await serveNalarPreview({user,env,segments})).status!==404)throw new Error('role denial failed');deny++;
 }
 if(asset.endsWith('.mp3')){
  const p=await serveNalarPreview({user:founder,env,segments,range:'bytes=0-127'});
  if(p.status!==206||(await p.arrayBuffer()).byteLength!==128)throw new Error('range failed');range++;
 }
}
if((await serveNalarPreview({user:founder,env:{...env,NALAR_FOUNDER_PREVIEW_ENABLED:'false'},segments:['index.html']})).status!==404)throw new Error('flag default failed');
if(ok!==554||deny!==2770||range!==486)throw new Error('counts differ');
console.log('NALAR_ISOLATED_MOUNT_PASS '+JSON.stringify({uid:process.getuid(),files:ok,deniedRoleAssetCombinations:deny,audioRanges:range,flagOffDenied:true,syntheticIdentityOnly:true}));