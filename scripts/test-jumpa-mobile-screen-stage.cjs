const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

(async () => {
 const css = fs.readFileSync("components/jumpa/jumpa.css","utf8");
 const windowsChrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
 const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || (fs.existsSync(windowsChrome) ? windowsChrome : undefined)});
 try {
  for (const [width,height,orientation] of [[844,390,"row"],[390,844,"column"]]) {
   const page = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div class="jumpa-scope" style="width:100%;height:100vh"><div class="jumpa-screen-stage" data-screen-sharing="true" style="height:200px;width:100%;display:flex;gap:8px"><div class="jumpa-screen-primary" style="flex:1;min-width:0"><div class="jumpa-tile" data-screen="true" style="width:100%;height:100%"><video></video></div></div><div class="jumpa-strip"><div></div><div></div><div></div></div></div><nav class="jumpa-dock"><div class="jumpa-ctl"><button class="jumpa-key"></button><span class="jumpa-ctl-label">Mik</span></div></nav></div>');
   await page.addStyleTag({content:".jumpa-screen-stage{flex-direction:column}"});
   await page.addStyleTag({content:css});
   const r=await page.evaluate(() => {
    const stage=document.querySelector(".jumpa-screen-stage"), strip=document.querySelector(".jumpa-strip"), main=document.querySelector(".jumpa-screen-primary");
    return {direction:getComputedStyle(stage).flexDirection,screen:main.getBoundingClientRect().width,rail:strip.getBoundingClientRect().width,fit:getComputedStyle(document.querySelector('video')).objectFit,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};
   });
   assert.equal(r.direction,orientation);
   assert.equal(r.fit,"contain");
   assert.ok(r.scrollWidth<=r.viewport+1,"No horizontal overflow: "+JSON.stringify(r));
   if (orientation==="row") {assert.ok(r.rail<=110);assert.ok(r.screen>r.rail*3);}
   console.log("PASS", width+"x"+height, JSON.stringify(r));
   await page.close();
  }
  for (const [width,height] of [[320,640],[390,844],[667,375],[768,1024],[1440,900]]) {
   const wide = width >= 768;
   const page = await browser.newPage({viewport:{width,height},hasTouch:!wide,isMobile:!wide});
   const ctl = (name, leave=false) => '<div class="jumpa-ctl'+(leave?' jumpa-ctl-leave':'')+'"><button class="jumpa-key" '+(leave?'data-variant="leave"':'')+' aria-label="'+name+'">●</button><span class="jumpa-ctl-label">'+name+'</span></div>';
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0} *{box-sizing:border-box}</style><div class="jumpa-scope"><div class="jumpa-dock-wrap jumpa-panggung-dock"><nav aria-label="Kontrol ruang" class="jumpa-dock"><div class="jumpa-dock-group">'+ctl('Mikrofon')+ctl('Kamera')+'</div><div class="jumpa-dock-group">'+ctl('Hemat data')+(wide?ctl('Layar')+ctl('Tangan')+ctl('Pengaturan'):'')+ctl('Lainnya')+'</div>'+ctl('Keluar',true)+'</nav></div></div>');
   await page.addStyleTag({content:css});
   const result=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,rects:[...document.querySelectorAll('nav button')].map(b=>{ const r=b.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}; })}));
   assert.equal(result.rects.length,wide?8:5);
   assert.ok(result.width<=result.viewport+1,'Dock tidak menyebabkan overflow');
   assert.ok(result.rects.every((r,i,all)=>r.w>=44&&r.h>=44&&Math.abs(r.y-all[0].y)<1&&(i===0||r.x>=all[i-1].x+all[i-1].w)),'Tombol cukup besar dan tidak bertumpuk: '+JSON.stringify(result));
   console.log("PASS dock", width+"x"+height);
   await page.close();
  }
  const theme = await browser.newPage();
  const tokens = fs.readFileSync("app/theme/tokens.css","utf8");
  await theme.setContent('<div class="jumpa-scope"><main class="jumpa-panggung-room"><div class="jumpa-panggung-header">Panggung JUMPA</div><section class="jumpa-panggung-stage"><div class="jumpa-tile" data-speaking="true"></div></section><div class="jumpa-panggung-dock"><button class="jumpa-key" data-tone="data" data-on="true">Hemat data</button></div></main></div>');
  await theme.addStyleTag({content:tokens});
  await theme.addStyleTag({content:css});
  const colors = () => theme.evaluate(() => {
   const room=getComputedStyle(document.querySelector("main"));
   const tile=getComputedStyle(document.querySelector(".jumpa-tile"), "::after");
   const saver=getComputedStyle(document.querySelector("button"));
   return { background:room.backgroundImage, accent:room.getPropertyValue("--jp-accent").trim(), info:room.getPropertyValue("--clr-info").trim(), animation:tile.animationName, saverBg:saver.backgroundColor };
  });
  const light = await colors();
  assert.match(light.background, /linear-gradient/);
  assert.equal(light.accent,light.info);
  assert.equal(light.animation,"none");
  await theme.evaluate(()=>document.documentElement.classList.add("dark"));
  const dark = await colors();
  assert.equal(dark.background,"none");
  assert.notEqual(dark.saverBg,light.saverBg);
  console.log("PASS Panggung light + dark themes");
  await theme.close();
 } finally {await browser.close();}
})().catch(e=>{console.error(e); process.exitCode=1;});
