import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
try {
const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
const base='http://127.0.0.1:3100/qa-fixture/'
const errors=[]
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('QA console',m.text().slice(0,240))})
page.on('pageerror',e=>errors.push(e.message))
let count=0
await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname
  if(path.endsWith('/chat'))return route.fulfill({contentType:'text/event-stream',body:['**Angin',' bertiup**',' di taman.'].map(text=>'data: '+JSON.stringify({type:'delta',text})+'\n\n').join('')+'data: {"type":"done"}\n\n'})
  if(path.endsWith('/submit'))return route.fulfill({json:{correct:false,explanation:'Coba perhatikan kalimat kedua.'}})
  if(path.endsWith('/progress'))return ++count===1?route.fulfill({status:503,json:{}}):route.fulfill({json:{isComplete:false,earnedXp:0,progress:{completed:false,score:0}}})
  if(path.includes('/jalur-cerdas/'))return route.fulfill({json:{unit:{id:'qa-1',title:'Mengenal kalimat',level:{level:2}},questions:[{id:'q',tipe:'pilihan_ganda',soal:'Apa lawan kata jauh?',opsi:['Cepat','Dekat']}]}})
  return route.fulfill({json:{}})
})
const button=name=>page.getByRole('button',{name})
async function snap(label){
 for(const width of [360,430,1440]){
 await page.setViewportSize({width,height:850})
 await page.addStyleTag({content:'nextjs-portal{display:none!important}'})
 await page.screenshot({path:'p8-qa/'+label+'-'+width+'.png',animations:'disabled'})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 }
 await page.setViewportSize({width:360,height:800})
}
for(const [route,marker] of [['peta','35 XP'],['kelas','Bahasa Indonesia kelas 2 A']]){
  await page.goto(base+route,{timeout:120000})
  await page.getByText(marker,{exact:true}).first().waitFor()
  if(route==='kelas')assert.equal(await page.getByRole('link',{name:/Bahasa Indonesia kelas 2 A/}).getAttribute('href'),'/guru/kelasku?kelas=2')
  await snap(route)
  console.log('PASS P8 '+route)
}
await page.goto(base+'p8',{timeout:120000})
await page.getByRole('textbox').first().fill('Berikan contoh kalimat.')
await button('Kirim pertanyaan').click()
await page.locator('strong').getByText('Angin bertiup').first().waitFor()
await snap('chat')
console.log('PASS P8 stream markdown')
await page.goto(base+'frame?view=page&route='+encodeURIComponent('/arena/jalur-cerdas/[unitId]/lesson')+'&app=1',{timeout:120000})
await button(/Cepat/).click()
await button('Lihat hasil').click()
await button('Simpan lagi').click()
await page.getByText('Coba sekali lagi',{exact:true}).waitFor()
assert.equal(count,2)
await snap('jalur')
await button('Ulangi latihan').click()
await button(/Cepat/).waitFor()
assert.deepEqual(errors,[])
console.log('PASS P8 retry, 0 percent, no false completion')
}finally{await browser.close()}
