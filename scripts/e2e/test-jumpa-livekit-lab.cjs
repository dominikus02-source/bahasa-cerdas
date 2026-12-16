const http=require("node:http"), assert=require("node:assert/strict"),{ build }=require("esbuild"),{ chromium }=require("playwright"),{ AccessToken }=require("livekit-server-sdk");
const base=process.cwd();
const mock='export const useJumpa=()=>({toast:(msg)=>window.__notice.push(msg)});';
const entry=`import React from "react";
import {createRoot} from "react-dom/client";
import {Room, RoomEvent, Track, createLocalTracks} from "livekit-client";
import {RoomContext} from "@livekit/components-react";
import {MediaProvider, useMedia, buildRoomOptions} from "${base}/components/jumpa/media-controller";
window.__notice=[];
const prefs={camera:true,mic:true,quality:'auto',audioOnly:false,background:'none',devices:{},noiseSuppression:true};
const device={mobile:true,android:true,ios:false,lowEnd:false};
const tier={maxCameraHeight:720,maxScreenHeight:720};
const collectors=[];
let publisher, subscriber; let subs=0; const events=[];
function Bridge(){const m=useMedia();window.change=m.update;return null;}
window.start=async(url,pubToken,subToken)=>{
 publisher=new Room(buildRoomOptions(prefs,device,tier));
 subscriber=new Room({adaptiveStream:false});
 subscriber.on(RoomEvent.TrackSubscribed,(t)=>{subs++;const el=t.attach();el.muted=true;document.body.append(el);collectors.push(t);});
 for(const e of [RoomEvent.SignalReconnecting,RoomEvent.Reconnecting,RoomEvent.Reconnected,RoomEvent.Disconnected])publisher.on(e,()=>events.push(e));
 publisher.on(RoomEvent.ConnectionStateChanged,(state)=>events.push('state:'+state));
 await subscriber.connect(url,subToken);await publisher.connect(url,pubToken);
 const root=createRoot(document.querySelector('#root'));root.render(<RoomContext.Provider value={publisher}><MediaProvider initial={prefs} device={device} tier={tier}><Bridge/></MediaProvider></RoomContext.Provider>);
 const tracks=await createLocalTracks({audio:true,video:publisher.options.videoCaptureDefaults});
 for(const t of tracks)await publisher.localParticipant.publishTrack(t);
};
window.stats=async()=>{
 const p=publisher.localParticipant;
 const cam=p.getTrackPublication(Track.Source.Camera)?.track;
 const mic=p.getTrackPublication(Track.Source.Microphone)?.track;
 const e=cam?.sender?.getParameters()?.encodings?.map(x=>({rid:x.rid,maxBitrate:x.maxBitrate,maxFramerate:x.maxFramerate,active:x.active}));
 const r=await cam?.sender?.getStats();
 const m=await mic?.sender?.getStats();
 const out=(rep,kind)=>[...(rep?.values()??[])].filter(x=>x.type==='outbound-rtp'&&x.kind===kind).map(x=>({bytes:x.bytesSent,rid:x.rid,height:x.frameHeight,fps:x.framesPerSecond}));
 return {enc:e,out:out(r,'video'),mic:out(m,'audio'),subs,events:[...events],active:p.isCameraEnabled,notice:[...window.__notice]};
};
window.cameraTrack=()=>publisher.localParticipant.getTrackPublication(Track.Source.Camera)?.track?.mediaStreamTrack?.id;
let originalSender;
window.armFullReconnect=()=>{
 originalSender=publisher.localParticipant.getTrackPublication(Track.Source.Camera)?.track?.sender;
 if(!publisher.engine || !originalSender)throw Error('Test camera sender not available');
 publisher.engine.fullReconnectOnNext=true;
};
window.isReplacement=()=>{
 const sender=publisher.localParticipant.getTrackPublication(Track.Source.Camera)?.track?.sender;
 return Boolean(sender && sender!==originalSender);
};
window.muteLocal=()=>publisher.localParticipant.setCameraEnabled(false);
window.presentation=async()=>{
 const c=document.createElement('canvas');c.width=1280;c.height=720;
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1280,720);ctx.fillStyle='black';ctx.font='54px sans-serif';ctx.fillText('JUMPA: slide simulasi',40,100);document.body.append(c);
 const display=c.captureStream(5).getVideoTracks()[0];
 const pub=await publisher.localParticipant.publishTrack(display,{source:Track.Source.ScreenShare,simulcast:false});
 return pub.trackSid.length > 0;
};
window.stop=async()=>{await publisher?.disconnect();await subscriber?.disconnect();};`;
(async()=>{
 const b=await build({stdin:{contents:entry,loader:"tsx",resolveDir:base},write:false,bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},plugins:[{name:"jumpa-toast",setup(x){x.onResolve({filter:/^\.\/room-controller$/},()=>({path:"toast",namespace:"rtc-lab"}));x.onLoad({filter:/^toast$/,namespace:"rtc-lab"},()=>({contents:mock}));}}]});
 const server=http.createServer((req,res)=>{ if(req.url==='/fixture.js'){res.setHeader('Content-Type','application/javascript');res.end(b.outputFiles[0].text);} else {res.setHeader('Content-Type','text/html');res.end('<main id="root"></main><script src="/fixture.js"></script>');}});
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 let browser;try{
 const creds=(id)=>{const tk=new AccessToken('devkey','secret',{identity:id,ttl:'10m'});tk.addGrant({room:'jumpa-local-qa',roomJoin:true});return tk.toJwt()};
 const [pub,sub]=await Promise.all([creds("testPublisher"),creds("testSubscriber")]);
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN || undefined,headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,permissions:['camera','microphone']});
 page.on('pageerror',e=>console.error('PAGE',e.message));
 let dropPublisher;
 await page.routeWebSocket(url=>url.hostname==='127.0.0.1'&&url.port==='17880'&&url.searchParams.get('access_token')===pub,ws=>{
   const upstream=ws.connectToServer();
   dropPublisher??=async()=>{await upstream.close({code:1011,reason:'Synthetic signaling check'});await ws.close({code:1011,reason:'Synthetic signaling check'});};
 });
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(([url,p,s])=>window.start(url,p,s),['ws://127.0.0.1:17880',pub,sub]);
 await page.waitForFunction(async()=>{const s=await window.stats();return s.subs>=2&&s.out.some(x=>x.bytes>0)&&s.mic.some(x=>x.bytes>0);},{},{timeout:16000});
 await page.waitForTimeout(1500);
 const pre=await page.evaluate(()=>window.stats());console.log('AUTO:',JSON.stringify(pre));
 const trackBefore=await page.evaluate(()=>window.cameraTrack());assert.ok(trackBefore);
 assert.equal(Math.max(...pre.enc.filter(x=>x.active!==false).map(x=>x.maxBitrate)),450000);

 await page.evaluate(()=>window.change({quality:'hemat'}));
 await page.waitForTimeout(2500);
 const hem=await page.evaluate(()=>window.stats());console.log('HEMAT:',JSON.stringify(hem));
 assert(hem.mic[0]?.bytes>pre.mic[0]?.bytes,'audio bytes should progress during Hemat toggle');
 assert.deepEqual(hem.enc.map(x=>x.maxBitrate),[100000,300000],"Hemat must change live sender limits");
 assert.equal(await page.evaluate(()=>window.cameraTrack()),trackBefore,"Same-dimension Hemat must keep the camera track");
 await page.evaluate(()=>window.change({quality:'auto'}));
 await observe(x=>x.enc?.some(e=>e.maxBitrate===450000),10000);
 console.log('PASS camera limits: 450 -> 300 -> 450 kbps, camera track unchanged.');

 assert.equal(await page.evaluate(()=>window.presentation()),true);
 const receivedSlide=await observe(x=>x.subs>=3,15000);
 console.log('PASS remote synthetic presentation subscribed; total tracks:',receivedSlide.subs);
 assert.equal(typeof dropPublisher,'function','publisher signal route must be captured');
 await page.evaluate(()=>window.change({quality:'hemat'}));
 await observe(x=>x.enc?.some(e=>e.maxBitrate===300000),10000);
 await page.evaluate(()=>window.armFullReconnect());
 const beforeDrop=await page.evaluate(()=>window.stats());
 const previousReconnects=beforeDrop.events.filter(e=>e==='reconnected').length;
 const dropAt=Date.now();
 await dropPublisher();
 async function observe(predicate,limit){
   let last;
   const deadline=Date.now()+limit;
   do {
     last=await page.evaluate(()=>window.stats());
     if(predicate(last))return last;
     await new Promise(r=>setTimeout(r,80));
   } while(Date.now()<deadline);
   throw new Error("No verified post-drop recovery: "+JSON.stringify(last?.events));
 }
 const resumed=await observe(x=>x.events.filter(e=>e==='reconnected').length>previousReconnects&&x.mic.some(t=>t.bytes>0),22000);
 assert.equal(resumed.active,true);
 const replacement=await page.evaluate(()=>window.isReplacement());
 assert.equal(replacement,true,'Not a full reconnect: camera sender did not change');
 console.log('FULL_RECONNECT sender replaced, caps:',resumed.enc?.map(x=>x.maxBitrate));
 const enforced=await observe(x=>x.enc?.length===2&&x.enc[0].maxBitrate===100000&&x.enc[1].maxBitrate===300000,5000);
 console.log('PASS Hemat caps on replacement sender:',enforced.enc.map(x=>x.maxBitrate));
 const recovered=await observe(x=>x.mic.some(t=>t.bytes>resumed.mic[0].bytes),10000);
 console.log('Signal state events:',JSON.stringify(recovered.events));
 console.log('PASS verified signaling interruption: reconnect event and new audio bytes in <= '+(Date.now()-dropAt)+' ms.');
 await page.evaluate(()=>window.muteLocal());
 await page.evaluate(()=>window.change({quality:'auto'}));
 await page.waitForTimeout(700);
 const mute=await page.evaluate(()=>window.stats());assert.equal(mute.active,false);
 console.log('PASS real local RTC: media was sent/received; audio bytes advanced and switching presets did not re-enable muted camera.');
 await page.evaluate(()=>window.stop());
 } finally { await browser?.close(); server.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
