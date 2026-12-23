const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try{for(const width of [360,412,1366]){
const p=await b.newPage({viewport:{width,height:740}});
await p.setContent('<style>body{margin:0} div{height:170px}</style>'+'<div></div>'.repeat(150));
await p.addScriptTag({content:require('esbuild').buildSync({entryPoints:['components/jumpa/visible-subscriptions.ts'],bundle:true,write:false,format:'iife',globalName:'visibility'}).outputFiles[0].text+';var {VisibleTracks,observeVisibleTrack}=visibility;'});
console.log(width,await p.evaluate(async()=>{const v=new VisibleTracks(()=>{});const list=[...document.querySelectorAll('div')];const cleanup=list.map((el,i)=>observeVisibleTrack(v,String(i),el));const wait=()=>new Promise(r=>setTimeout(r,100));await wait();for(let i=1;i<150;i++){scrollTo(0,i*170);if(i%9===0)await new Promise(requestAnimationFrame)}await wait();const ids=()=>list.flatMap((el,i)=>v.has(String(i))?[i]:[]);const result=ids();if(result.join()!= '145,146,147,148,149')throw Error(result);cleanup.forEach(fn=>fn());await wait();if(ids().length)throw Error('leak');return result}));await p.close()
}}finally{await b.close()}})()