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
    const source=require('node:fs').readFileSync('components/jumpa/media-controller.tsx','utf8')
    const js = esbuild.buildSync({stdin:{contents:
      "export * from 'livekit-client'; import { VideoPreset, AudioPresets } from 'livekit-client'; export * from './components/jumpa/media-policy.ts';"+source.slice(source.indexOf('export function publishDefaults'),source.indexOf('/** Opsi ruang awal')),loader:'ts',
      resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'LK'})
    await page.addScriptTag({content:js.outputFiles[0].text})
    const tokens = await Promise.all(['guru','peserta'].map(identity=>{
      const t = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET,
        {identity,ttl:10800})
      t.addGrant({room:'p72-local',roomJoin:true,canPublish:identity==='guru',canSubscribe:true})
      return t.toJwt()
    }))
    page.on('console', m=>{if(m.text().startsWith('QA ')) console.log(m.text())})
    await page.evaluate(async ([teacher,student])=>{
      const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms))
      async function waitFor(fn,label) {
        const start=performance.now()
        while(!await fn()) {
          if (performance.now()-start>30000) throw Error('Timed out: '+label)
          await sleep(100)
        }
      }

      const url='ws://127.0.0.1:17880'
      const phone={mobile:true,lowEnd:false,android:true,ios:false}
      const audio=new AudioContext()
      await audio.resume()
      async function measure(mode){
        const policy=LK.publishPolicy(mode,phone,720)
        const host=new LK.Room({dynacast:true,publishDefaults:LK.publishDefaults(policy)})
        const client=new LK.Room({adaptiveStream:{pixelDensity:LK.receivePolicy(mode,phone).pixelDensity}})
        const els=[]
        const tracks=new Map()
        client.on(LK.RoomEvent.TrackSubscribed,(track,pub)=>{
          const node=track.attach()
          node.autoplay=true
          node.style.width='640px'
          node.style.height='360px'
          document.body.append(node)
          els.push(node)
          tracks.set(track.kind,track)
          if(mode==='hemat' && track.kind==='video')pub.setVideoQuality(LK.VideoQuality.LOW)
        })
        const canvas=document.createElement('canvas')
        canvas.width=640;canvas.height=360
        const g=canvas.getContext('2d')
        const t0=performance.now()
        function draw(){
          const tick=(performance.now()-t0)/1000
          g.fillStyle='#212342';g.fillRect(0,0,640,360)
          for(let i=0;i<90;i++){
            g.fillStyle='hsl('+(i*23%360)+' 52% 57%)'
            g.fillRect(300+300*Math.cos(tick+i),160+160*Math.sin(tick*1.2+i*15),40,50)
          }
          g.fillStyle='white';g.font='36px sans-serif';g.fillText('JUMPA '+tick.toFixed(1),130,190)
        }
        const timer=setInterval(draw,1000/policy.capture.fps)
        const tone=audio.createOscillator(),sink=audio.createMediaStreamDestination()
        tone.connect(sink);tone.start()
        await host.connect(url,teacher)
        await host.localParticipant.publishTrack(sink.stream.getAudioTracks()[0],{source:LK.Track.Source.Microphone})
        await host.localParticipant.publishTrack(canvas.captureStream(policy.capture.fps).getVideoTracks()[0],{source:LK.Track.Source.Camera})
        await client.connect(url,student)
        await waitFor(()=>tracks.size===2,'initial')
        await sleep(6000)
        async function stats(){
          const values={}
          for(const [kind,track] of tracks){
            const report=await track.receiver.getStats()
            const entries=[...report.values()].filter(x=>x.type==='inbound-rtp'&&x.kind===kind)
            values[kind]=entries.reduce((n,r)=>n+r.bytesReceived,0)
            if(kind==='video')values.frames=entries.reduce((n,r)=>n+(r.framesDecoded||0),0)
          }
          return values
        }
        const start=await stats()
        await sleep(30000)
        const end=await stats()
        const deltas=Object.fromEntries(Object.keys(start).map(k=>[k,end[k]-start[k]]))
        console.log('QA '+mode+' '+JSON.stringify(deltas))
        if(!(deltas.video>0&&deltas.audio>0&&deltas.frames>90))throw Error('media unavailable')
        await client.disconnect();await host.disconnect()
        tone.stop();clearInterval(timer);els.forEach(e=>e.remove())
        await sleep(1500)
        return deltas.video+deltas.audio
      }
      const a=await measure('auto')
      const h=await measure('hemat')
      const h2=await measure('hemat')
      const a2=await measure('auto')
      console.log('QA incoming media saving percent '+(100*(1-(h+h2)/(a+a2))))
    },tokens)
  } finally {await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
