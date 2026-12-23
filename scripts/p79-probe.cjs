// Run only against the disposable loopback SFU in this workflow.
const { chromium } = require('playwright')
const { AccessToken } = require('livekit-server-sdk')
const http = require('node:http')
const { once } = require('node:events')
const esbuild = require('esbuild')

async function main() {
  const server = http.createServer((req,res)=>res.end('<html lang="id"><body></body></html>'))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  let browser
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME, args:[
      '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required'
    ]})
    const page = await browser.newPage()
    page.on('pageerror',e=>console.error(e.message))
    await page.goto('http://127.0.0.1:'+server.address().port)
    const js = esbuild.buildSync({stdin:{contents:
      "export * from 'livekit-client';export * from './components/jumpa/visible-subscriptions.ts';",
      resolveDir:process.env.GITHUB_WORKSPACE},bundle:true,write:false,format:'iife',globalName:'LK'})
    await page.addScriptTag({content:js.outputFiles[0].text})
    const users=Number(process.argv[2])
    const t=new AccessToken(process.env.LIVEKIT_API_KEY,process.env.LIVEKIT_API_SECRET,{identity:'probe'})
    t.addGrant({room:'jumpa-local-'+users,roomJoin:true,canPublish:false,canSubscribe:true})
    page.on('console',m=>{if(m.text().startsWith('QA '))console.log(m.text())})
    await page.evaluate(async ([users,token])=>{
      const c=new LK.Room()
      const sleep=ms=>new Promise(r=>setTimeout(r,ms))
      async function until(fn){
        const start=performance.now()
        while(!fn()){
          if(performance.now()-start>60000)throw Error('probe timeout '+c.remoteParticipants.size)
          await sleep(250)
        }
      }
      const tracks=new Map()
      c.on(LK.RoomEvent.TrackSubscribed,track=>{
        const el=track.attach()
        el.autoplay=true
        document.body.append(el)
        tracks.set(track,el)
      })
      c.on(LK.RoomEvent.TrackUnsubscribed,track=>{
        track.detach()
        tracks.get(track)?.remove()
        tracks.delete(track)
      })
      await c.connect('ws://127.0.0.1:17880',token,{autoSubscribe:false})
      await until(()=>c.remoteParticipants.size===users-1)
      function select(){
        const pubs=[...c.remoteParticipants.values()].flatMap(p=>[...p.trackPublications.values()])
        for(const kind of ['video','audio']){
          for(const pub of pubs.filter(p=>p.kind===kind).slice(0,3))pub.setSubscribed(true)
        }
      }
      select()
      await until(()=>tracks.size>=6)
      const jitter=[],rtt=[],loss=[],prev=new Map()
      let frames=0
      for(let i=0;i<45;i++){
        await sleep(1000)
        for(const track of tracks.keys()){
          const stats=await track.receiver.getStats()
          for(const x of stats.values()){
            if(x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded'&&Number.isFinite(x.currentRoundTripTime))rtt.push(1000*x.currentRoundTripTime)
            if(x.type!=='inbound-rtp')continue
            const old=prev.get(x.id)
            prev.set(x.id,x)
            if(!old||x.packetsReceived===old.packetsReceived)continue
            const missing=Math.max(0,x.packetsLost-old.packetsLost)
            loss.push(100*missing/(x.packetsReceived-old.packetsReceived+missing))
            if(Number.isFinite(x.jitter))jitter.push(1000*x.jitter)
            if(x.framesDecoded>old.framesDecoded)frames++
          }
        }
      }
      const p95=a=>a.sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]
      console.log('QA probe '+JSON.stringify({users,frames,jitter:p95(jitter),loss:p95(loss),rtt:p95(rtt),samples:[jitter.length,loss.length,rtt.length]}))
      if(frames<30||Math.min(jitter.length,loss.length,rtt.length)<20||p95(jitter)>30||p95(loss)>1||p95(rtt)>150)throw Error('probe failed')
      await c.disconnect()
    },[users,await t.toJwt()])
  }finally{
    await browser?.close()
    server.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
