// Only run against the disposable loopback DB in jumpa-p10-download.yml.
const assert = require('node:assert/strict')
const { createHash, randomBytes } = require('node:crypto')
const fs = require('node:fs')
const { build } = require('esbuild')
const { AccessToken } = require('livekit-server-sdk')
const { PrismaClient } = require('@prisma/client')
assert.equal(process.env.GITHUB_ACTIONS, 'true')
assert.equal(process.env.DATABASE_URL, 'postgresql://postgres:disposable@127.0.0.1:15432/qa_jumpa')
assert(!process.env.DATABASE_URL_POOLED)
const db = new PrismaClient()
const dir = process.env.RUNNER_TEMP
const code = 'abc-defg-hjk'
const roomName = 'qa-silent'
const live = process.env.QA_LIVE_WEBHOOK === '1'
const captured = live ? JSON.parse(fs.readFileSync(dir+'/egress.json','utf8')) : null
const egressId = live ? JSON.parse(captured.body).egressInfo.egressId : 'EG_test'
assert.match(egressId,/^EG_[A-Za-z0-9]+$/)
if(live){
  assert.equal(process.env.LIVEKIT_URL,'ws://127.0.0.1:7880')
  assert.equal(process.env.LIVEKIT_API_KEY,'jumpaQA')
  assert.equal(JSON.parse(captured.body).egressInfo.roomName,roomName)
  process.env.NEXT_PUBLIC_JUMPA_ENABLED='true'
} else Object.assign(process.env, {
  LIVEKIT_API_KEY: 'qa-only', LIVEKIT_API_SECRET: randomBytes(32).toString('hex'),
  LIVEKIT_URL: 'http://127.0.0.1:1', NEXT_PUBLIC_JUMPA_ENABLED: 'true'
})
async function bundle(input) {
  const out = process.cwd()+'/.qa-route.cjs'
  const mocks = {
    '@/lib/jumpa/background': 'export const handleJumpaWebhook=()=>{throw Error()}',
    '@/lib/supabase/server': 'export const getUser=async()=>({id:global.qaIdentity})',
    '@/lib/jumpa/recording': 'export const RECORDING_ROOT=process.env.RUNNER_TEMP; export const recordingEnabled=()=>true; export const egressClient=()=>{throw Error("unexpected network fallback")}'
  }
  await build({entryPoints:[input],outfile:out,bundle:true,platform:'node',format:'cjs',
    external:['next/server','livekit-server-sdk','@prisma/client'],plugins:[{name:'qa',setup(b){
      b.onResolve({filter:/^@\//},a=>mocks[a.path]?{namespace:'qa',path:a.path}:undefined)
      b.onLoad({filter:/.*/,namespace:'qa'},a=>({contents:mocks[a.path]}))
    }}]})
  return require(out)
}
async function seed(){
  const route = await bundle('app/api/jumpa/webhook/route.ts')
  await db.jumpaRoom.create({data:{id:'kelas',code,livekitRoomName:roomName,title:'QA',kind:'KELAS',
    createdById:'owner',creatorRole:'GURU',maxParticipants:50,maxDurationMin:45}})
  const evt = { event:'egress_ended', egressInfo:{roomName,egressId:'EG_test',status:3,
    fileResults:[{filename:'/recordings/kelas-sesi.mp4'}]} }
  async function post(data, signed=true){
    const body = live && data===evt ? captured.body : JSON.stringify(data)
    const token = new AccessToken(process.env.LIVEKIT_API_KEY,process.env.LIVEKIT_API_SECRET)
    token.sha256 = createHash('sha256').update(body).digest('base64')
    const headers = signed ? {authorization:live && data===evt ? captured.auth : await token.toJwt()} : {}
    return (await route.POST(new Request('http://localhost/api/jumpa/webhook',{method:'POST',headers,body}))).status
  }
  assert.equal(await post(evt,false),401)
  assert.equal(await db.jumpaEvent.count(),0)
  console.log('QA unsigned webhook rejected, no DB side effects')
  for(let i=0;i<3;i++) assert.equal(await post(evt),200)
  assert.equal(await db.jumpaEvent.count(),1)
  if(live)console.log('QA LiveKit callback verified',egressId)
  console.log('QA signed webhook x3 -> one PostgreSQL row')
  assert.equal(await post({event:evt.event,egressInfo:{roomName,egressId:'EG_broken',status:4}}),200)
  assert.equal(await db.jumpaEvent.count({where:{action:'RECORDING_FAILED'}}),1)
  console.log('QA failed job stored separately')
}
async function verify(){
  const route = await bundle('app/api/jumpa/rooms/[code]/recording/[id]/route.ts')
  const event = await db.jumpaEvent.findUniqueOrThrow({where:{dedupeKey:'recording-ended:'+egressId}})
  assert.equal(event.action,'RECORDING_COMPLETE')
  assert.equal(event.metadata.filename,'/recordings/kelas-sesi.mp4')
  const get = ()=>route.GET(new Request('http://localhost/'),{params:Promise.resolve({code,id:egressId})})
  global.qaIdentity='guest'
  assert.equal((await get()).status,404)
  global.qaIdentity='owner'
  const response = await get()
  assert.equal(response.status,200)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(dir+'/kelas-sesi.mp4'))
  console.log('QA fresh process: guest denied, owner retrieves exact silent MP4 from persisted metadata')
}
const task = process.argv[2]==='seed'?seed:verify
task().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect())