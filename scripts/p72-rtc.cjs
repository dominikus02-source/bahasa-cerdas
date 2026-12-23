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
        {identity,ttl:300})
      t.addGrant({room:'p72-local',roomJoin:true,canPublish:identity==='guru',canSubscribe:true})
      return t.toJwt()
    }))
    page.on('console', m=>{if(m.text().startsWith('QA ')) console.log(m.text())})
    const {EgressClient,EncodedFileOutput,EncodedFileType,EgressStatus}=require('livekit-server-sdk')
    const service=new EgressClient('http://127.0.0.1:17880',process.env.LIVEKIT_API_KEY,process.env.LIVEKIT_API_SECRET)
    let id,start,sourceStart
    async function waitForStatus(state) {
      for(let i=0;i<40;i++){
        const [entry]=await service.listEgress({egressId:id})
        if(entry?.status===state) return entry
        if(entry?.error)throw Error(entry.error)
        await new Promise(r=>setTimeout(r,1000))
      }
      throw Error('egress timeout '+state)
    }
    await page.exposeFunction('beginRecording',async ms=>{
      sourceStart=ms
      const file=new EncodedFileOutput({fileType:EncodedFileType.MP4,filepath:'/out/guru.mp4'})
      id=(await service.startParticipantEgress('p72-local','guru',{file})).egressId
      const live=await waitForStatus(EgressStatus.EGRESS_ACTIVE)
      start=Date.now();console.log("QA egress start ns "+String(live.startedAt))
      console.log('QA egress active')
    })
    await page.exposeFunction('endRecording',async()=>{
      const duration=(Date.now()-start)/1000
      await service.stopEgress(id)
      const done=await waitForStatus(EgressStatus.EGRESS_COMPLETE)
      const elapsed=Number(done.endedAt-done.startedAt)/1e9
      const file=done.fileResults[0]
      const offset=Number(file.startedAt)/1e9-sourceStart/1000
      const length=Number(file.duration)/1e9
      console.log('QA source offset, target seconds '+offset+', '+length)
      require('node:fs').writeFileSync(process.env.OUTPUT+'/session.json',JSON.stringify({offset,length,synthetic:true}))
      console.log('QA egress service duration '+elapsed)
      require('node:fs').writeFileSync(process.env.RUNNER_TEMP+'/reference',String(elapsed))
      console.log('QA egress complete '+duration)
    })
    await page.exposeFunction('saveSyntheticChunk',data=>{
      require('node:fs').appendFileSync(process.env.OUTPUT+'/source.webm',Buffer.from(data,'base64'))
    })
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
      await client.connect(url,student,{autoSubscribe:false})
      await waitFor(()=>pubs().length===2,'two publications')
      apply(false)
      await waitFor(playing,'initial playback')
      console.log('QA received real audio and video via local SFU')
      // Synthetic oscillator and canvas only. Never capture the device.
      const stream=new MediaStream([output.stream.getAudioTracks()[0],canvas.captureStream(30).getVideoTracks()[0]])
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:550000})
      let pending=Promise.resolve()
      recorder.ondataavailable=e=>{
        pending=pending.then(async()=>{
          const bytes=new Uint8Array(await e.data.arrayBuffer())
          let str=''
          for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192))
          await window.saveSyntheticChunk(btoa(str))
        })
      }
      const origin=performance.now()
      const originUTC=Date.now()
      recorder.start(1000)
      await sleep(1800)
      await window.beginRecording(originUTC)
      await sleep(3000)
      apply(true)
      const previous=media.video
      const snapshot=()=>console.log('QA '+JSON.stringify(pubs().map(p=>[p.kind,p.isDesired,p.isSubscribed,!!p.track,media[p.kind]?.isConnected])))
      snapshot();await sleep(2000);snapshot()
      const before=previous.getVideoPlaybackQuality().totalVideoFrames
      await sleep(1000)
      const delta=previous.getVideoPlaybackQuality().totalVideoFrames-before
      console.log('QA additional video frames in audio only '+delta)
      if(delta>0||!media.audio.isConnected) throw Error('audio only media not respected')
      const t=media.audio.currentTime
      await sleep(2000)
      if(media.audio.currentTime<=t||pubs().some(p=>p.kind==='video'&&p.isSubscribed))throw Error('audio-only failure')
      console.log('QA camera unsubscribed; audio continues')
      apply(false)
      await waitFor(playing,'camera resubscribe')
      client.on(LK.RoomEvent.Reconnected,()=>apply(false))
      client.on(LK.RoomEvent.TrackPublished,()=>apply(false))
      for(const mode of ['signal-reconnect','full-reconnect']){
        events.length=0
        const start=performance.now()
        await client.simulateScenario(mode)
        await waitFor(()=>events.includes('Reconnected'),mode)
        await waitFor(playing,'media after '+mode)
        console.log('QA '+mode+' restored audio and video; elapsed including playback probe '+Math.round(performance.now()-start)+' ms')
        await sleep(1500)
      }
      await sleep(30000)
      for (const mode of ['signal-reconnect','full-reconnect']){
        let resumed=false
        host.once(LK.RoomEvent.Reconnected,()=>{resumed=true})
        console.log('QA publisher '+mode+' start')
        await host.simulateScenario(mode)
        await waitFor(()=>resumed,'publisher reconnect')
        await waitFor(playing,'publisher playback')
        console.log('QA publisher '+mode+' playback resumed')
        await sleep(20000)
      }
      await window.endRecording()
      await sleep(1000)
      const stopped=new Promise(resolve=>recorder.onstop=resolve)
      recorder.stop()
      await stopped
      await pending
      console.log('QA duration at source '+(performance.now()-origin))
      await client.disconnect()
      await host.disconnect()
    },tokens)
  } finally {
    await browser?.close()
    server.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
