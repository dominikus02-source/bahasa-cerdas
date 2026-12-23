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
      const host=new LK.Room({dynacast:true})
      const client=new LK.Room({adaptiveStream:{pixelDensity:1}})
      const url='ws://127.0.0.1:17880'
      const events=[]
      for(const key of ['Reconnecting','SignalReconnecting','Reconnected']){
        client.on(LK.RoomEvent[key],()=>{events.push(key);console.log('QA '+key)})
      }
      const media={}, elements=new Map()
      client.on(LK.RoomEvent.TrackSubscribed,track=>{
        const el=track.attach()
        el.autoplay=true
        document.body.append(el)
        media[track.kind]=el;elements.set(track,el);console.log('QA subscribed '+track.kind)
      })
      client.on(LK.RoomEvent.TrackUnsubscribed,track=>{
        console.log('QA unsubscribed '+track.kind)
        track.detach()
        elements.get(track)?.remove()
        elements.delete(track)
      })
      const pubs=()=>[...client.remoteParticipants.values()].flatMap(p=>[...p.trackPublications.values()])
      function apply(audioOnly) {
        for(const pub of pubs()){
          const wanted=LK.shouldReceiveTrack({kind:pub.kind,source:pub.source,visible:true,
            screenVisible:false,audioOnly,pageVisible:true})
          if(pub.isDesired!==wanted)pub.setSubscribed(wanted)
        }
      }
      async function playing() {
        const {video,audio}=media
        if(!video?.isConnected || !audio?.isConnected)return false
        const frames=video.getVideoPlaybackQuality().totalVideoFrames
        const t=audio.currentTime
        await sleep(550)
        return video.isConnected && audio.isConnected &&
          video.getVideoPlaybackQuality().totalVideoFrames>frames && audio.currentTime>t
      }
      await host.connect(url,teacher)
      const synth=new AudioContext()
      await synth.resume()
      const output=synth.createMediaStreamDestination()
      const tone=synth.createOscillator()
      tone.connect(output);tone.start()
      await host.localParticipant.publishTrack(output.stream.getAudioTracks()[0],{source:LK.Track.Source.Microphone})
      const canvas=document.createElement('canvas')
      canvas.width=640;canvas.height=360;document.body.append(canvas)
      const g=canvas.getContext('2d')
      let frame=0
      setInterval(()=>{
        g.fillStyle='#172947';g.fillRect(0,0,640,360)
        g.fillStyle='#8abaff';g.fillRect(frame*5%540,50,100,150)
        g.font='30px sans-serif';g.fillText('JUMPA '+frame++,50,275)
      },33)
      await host.localParticipant.publishTrack(canvas.captureStream(30).getVideoTracks()[0],{source:LK.Track.Source.Camera})
      // Mirror media-controller subscriptions when autoSubscribe is disabled.
      let queued
      const schedule=()=>{
        if(queued!==undefined)return
        queued=setTimeout(()=>{queued=undefined;apply(false)},0)
      }
      for(const name of ['TrackPublished','TrackSubscribed','Connected','Reconnected'])client.on(LK.RoomEvent[name],schedule)
      await client.connect(url,student,{autoSubscribe:false})
      await waitFor(()=>pubs().length===2,'two publications')
      apply(false)
      await waitFor(playing,'initial playback')
      console.log('QA received real audio and video via local SFU')
      const started=performance.now()
      let samples=0, failures=0, worst=0
      while(performance.now()-started<7260000){
        await sleep(9400)
        samples++
        if(!await playing()) failures++
        if(samples%30===0) console.log('QA '+JSON.stringify({samples,failures,seconds:Math.round((performance.now()-started)/1000)}))
        if([2,120,300,480,660].includes(samples)){
          events.length=0
          const t0=performance.now()
          await client.simulateScenario(samples===2||samples%240===0||samples===120||samples===660?'full-reconnect':'signal-reconnect')
          await waitFor(()=>events.includes('Reconnected'),'reconnect')
          await waitFor(playing,'playback after reconnect')
          const recovery=performance.now()-t0
          worst=Math.max(worst,recovery)
          console.log('QA recovery with 550ms media probe '+recovery)
        }
      }
      console.log('QA final '+JSON.stringify({samples,failures,worst,seconds:(performance.now()-started)/1000}))
      if(failures || samples<680)throw Error('playback gaps or incomplete sample count')
      await client.disconnect()
      await host.disconnect()
    },tokens)
  } finally {
    await browser?.close()
    server.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
