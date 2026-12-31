#!/usr/bin/env python3
"""Private BACA UI-only update, no production route or state change."""
import os,sys,pathlib,hashlib,json,zipfile,stat,subprocess,time,urllib.request,ssl
os.umask(0o077)
root=pathlib.Path.home()/'baca-responsive-20261231';old=pathlib.Path.home()/'baca-founder-review-20261230'
marker='BACA_RESPONSIVE_PREP_ONLY'
base='2c133be33b82f8d88caef85b8929701dfdcadc58'
authsha='7d624bb5d31c72bd30073f48775759bc32a01c53f223ff6e715337d40fb32180'
oldname='baca-founder-review-next';candidate='baca-responsive-isolated'
def need(v,msg):
 if not v:raise RuntimeError(msg)
def run(*a,timeout=45):
 p=subprocess.run(a,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=timeout)
 if p.returncode:raise RuntimeError('command failed: '+a[0]+' '+(a[1] if len(a)>1 else ''))
 return p.stdout.strip()
def sha(p):return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def inspect(n):return json.loads(run('docker','inspect',n))[0]
def exists(n):return subprocess.run(['docker','inspect',n],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
def wait_health(n):
 for _ in range(130):
  need(inspect(n)['State']['Running'],'isolated reader stopped')
  if subprocess.run(['docker','exec',n,'node','-e',"fetch('http://127.0.0.1:3080/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:return
  time.sleep(3)
 raise RuntimeError('isolated reader health timeout')
try:
 expected=json.loads(sys.argv[1])
 need((root/'marker').read_text().strip()==marker,'wrong release root')
 need(inspect(oldname)['State']['Running'],'old live reader unavailable')
 need(sha(old/'payload/review-authorization.json')==authsha,'unchanged private approval required')
 need(len(list((old/'payload/objects').glob('*.pdf')))==53,'private corpus mismatch')
 need((old/'release-verified.json').is_file(),'old rollback marker missing')
 need(expected['scope']=='BACA_RESPONSIVE_PUBLIC_UI_CODE_ONLY' and expected['baseRevision']==base,'wrong patch scope')
 for k in ('qaRevision','innerSha','cipherSha'):
  need(isinstance(expected[k],str) and all(c in '0123456789abcdef' for c in expected[k]) and len(expected[k])==(40 if k=='qaRevision' else 64),'bad pin')
 need(set(expected['assets'])=={'public/app.js','public/style.css'},'non-UI patch refused')
 # Signed reference is decrypted only in process memory; no signed URL in logs.
 ref=root/'responsive-download.cms'
 p=subprocess.run(['openssl','cms','-decrypt','-binary','-inform','DER','-in',str(ref),'-recip',str(root/'transport-public.pem'),'-inkey',str(root/'transport-private.pem')],stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=30)
 target=json.loads(p.stdout)
 need(target['sha256']==expected['cipherSha'] and target['bytes']==expected['cipherBytes'],'cipher reference mismatch')
 url=target['url'];from urllib.parse import urlsplit
 parsed=urlsplit(url);need(parsed.scheme=='https' and parsed.hostname and not parsed.username and not parsed.password,'non-HTTPS or malformed reference')
 cipher=root/'responsive-code-only.cms'
 if not cipher.exists():
  req=urllib.request.Request(url,headers={'User-Agent':'BACA private responsive code transfer'})
  with urllib.request.urlopen(req,timeout=90,context=ssl.create_default_context()) as resp:
   body=resp.read(expected['cipherBytes']+1)
  need(len(body)==expected['cipherBytes'] and hashlib.sha256(body).hexdigest()==expected['cipherSha'],'encrypted source transfer mismatch')
  with cipher.open('xb') as f:f.write(body)
 need(sha(cipher)==expected['cipherSha'] and cipher.stat().st_size==expected['cipherBytes'],'stored cipher mismatch')
 archive=root/'responsive-code-only.zip'
 if not archive.exists():
  run('openssl','cms','-decrypt','-binary','-inform','DER','-in',str(cipher),'-recip',str(root/'transport-public.pem'),'-inkey',str(root/'transport-private.pem'),'-out',str(archive))
 need(sha(archive)==expected['innerSha'],'archive SHA mismatch')
 build=root/'build';build.mkdir(mode=0o700,exist_ok=True);(build/'public').mkdir(mode=0o700,exist_ok=True)
 oldinfo=inspect(oldname)
 need(oldinfo['Config']['Image']=='baca-founder-review:2c133be33b82' and oldinfo['State']['Running'],'old reader image changed')
 base_image=oldinfo['Image']
 need(run('docker','image','inspect','--format','{{.Id}}','baca-founder-review:2c133be33b82')==base_image,'base image tag mismatch')
 for path,details in expected['assets'].items():
  remote=run('docker','exec',oldname,'sha256sum','/app/'+path).split()[0]
  need(remote==details['baseSha256'],'running base UI bytes mismatch')
 with zipfile.ZipFile(archive) as z:
  need(set(z.namelist())=={'manifest.json','public/app.js','public/style.css'} and len(z.namelist())==3,'archive allowlist mismatch')
  for i in z.infolist():need(not stat.S_ISLNK(i.external_attr>>16) and i.file_size<200000 and not i.is_dir(),'archive unsafe')
  m=json.loads(z.read('manifest.json'))
  for k in ('scope','baseRevision','qaRevision','qaRun','assets'):need(m[k]==expected[k],'manifest differs from QA pins')
  for name,details in expected['assets'].items():
   b=z.read(name);need(hashlib.sha256(b).hexdigest()==details['newSha256'],'UI asset mismatch')
   (build/name).write_bytes(b)
 (build/'Dockerfile').write_text('FROM baca-founder-review:2c133be33b82\nCOPY --chown=node:node public/app.js /app/public/app.js\nCOPY --chown=node:node public/style.css /app/public/style.css\n')
 image='baca-founder-responsive:'+expected['qaRevision'][:12]
 need(not exists(candidate),'isolated candidate already exists')
 run('docker','build','--pull=false','--quiet','-f',str(build/'Dockerfile'),'--label','org.opencontainers.image.revision='+expected['qaRevision'],'--label','baca.review.baseRevision='+base,'-t',image,str(build),timeout=240)
 teststate=root/'test-state';teststate.mkdir(mode=0o700,exist_ok=True)
 testkey=root/'test-session.key'
 if not testkey.exists():testkey.write_bytes(os.urandom(32));testkey.chmod(0o600)
 run('docker','run','-d','--name',candidate,'--label','baca.review.purpose=responsive-isolated','--network','none','--read-only','--user',f'{os.getuid()}:{os.getgid()}','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','128','--memory','1536m','--cpus','2','--tmpfs','/tmp:rw,noexec,nosuid,size=64m,mode=1777','--mount',f'type=bind,source={old}/payload,target=/review-data,readonly','--mount',f'type=bind,source={teststate},target=/review-state','--mount',f'type=bind,source={testkey},target=/run/baca-secret/session.key,readonly','-e','BC_MODE=founder-review','-e','BACA_ORIGIN=https://baca.bahasacerdas.com','-e','BACA_REVIEW_AUTHORITY_SHA256='+authsha,'-e','PORT=3080',image)
 wait_health(candidate)
 state=inspect(candidate);need(state['HostConfig']['ReadonlyRootfs'] is True and state['HostConfig']['NetworkMode']=='none' and not state['HostConfig'].get('PortBindings'),'isolated runtime unsafe')
 for name,details in expected['assets'].items():
  need(run('docker','exec',candidate,'sha256sum','/app/'+name).split()[0]==details['newSha256'],'built UI asset hash mismatch')
 check="""const http=require('node:http');const get=p=>new Promise((ok,fail)=>http.get({host:'127.0.0.1',port:3080,path:p,headers:{host:'baca.bahasacerdas.com','x-forwarded-proto':'https'}},r=>{r.resume();r.on('end',()=>ok(r.statusCode))}).on('error',fail));(async()=>{for(const p of ['/api/books','/api/private/books','/books/catalog.json','/api/books/states'])if(await get(p)!==401)throw Error();for(const p of ['/','/app.js','/style.css'])if(await get(p)!==200)throw Error()})().catch(()=>process.exit(1));"""
 run('docker','exec',candidate,'node','-e',check)
 need(inspect(oldname)['State']['Running'],'old live reader unavailable')
 (root/'candidate-verified.json').write_text(json.dumps({'expected':expected,'image':image,'oldImage':base_image,'candidate':candidate,'privateCount':53,'noNetwork':True,'anonymousDenied':True})+'\n')
 print('Responsive exact UI patch image and 53 private data loader isolated health PASS; production unchanged')
except Exception as e:
 print('Responsive prep stopped safely: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr);sys.exit(1)
