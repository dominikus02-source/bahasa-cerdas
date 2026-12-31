#!/usr/bin/env python3
"""Controlled UI-only BACA replacement; same data, identity and durable state."""
import os,sys,pathlib,subprocess,json,hashlib,re,shutil,time,urllib.request,urllib.error
os.umask(0o077)
root=pathlib.Path.home()/'baca-responsive-20261231';oldroot=pathlib.Path.home()/'baca-founder-review-20261230'
old='baca-founder-review-next';new='baca-founder-responsive-next';isolated='baca-responsive-isolated'
authsha='7d624bb5d31c72bd30073f48775759bc32a01c53f223ff6e715337d40fb32180'
def need(v,msg):
 if not v:raise RuntimeError(msg)
def run(*a,timeout=45):
 x=subprocess.run(a,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=timeout)
 if x.returncode:raise RuntimeError('command failed: '+a[0]+' '+(a[1] if len(a)>1 else ''))
 return x.stdout.strip()
def inspect(n):return json.loads(run('docker','inspect',n))[0]
def exists(n):return subprocess.run(['docker','inspect',n],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
def sha(b):return hashlib.sha256(b).hexdigest()
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
opener=urllib.request.build_opener(NoRedirect)
def fetch(url,method='GET',headers=None):
 try:
  with opener.open(urllib.request.Request(url,method=method,headers={'User-Agent':'Mozilla/5.0 BACA health check',**(headers or {})}),timeout=20) as r:return r.status,r.read(250000),r.headers
 except urllib.error.HTTPError as e:return e.code,e.read(250000),e.headers
def health(n):
 for _ in range(130):
  need(inspect(n)['State']['Running'],'reader stopped')
  p=subprocess.run(['docker','exec',n,'node','-e',"fetch('http://127.0.0.1:3080/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  if p.returncode==0:return
  time.sleep(3)
 raise RuntimeError('reader health timeout')
def write_exact(p,data):
 with p.open('r+b') as f:f.seek(0);f.write(data);f.truncate();f.flush();os.fsync(f.fileno())
def caddy_validate(cid):
 run('docker','exec',cid,'caddy','validate','--config','/etc/caddy/Caddyfile','--adapter','caddyfile')
def caddy_reload(cid):
 run('docker','exec',cid,'caddy','reload','--config','/etc/caddy/Caddyfile','--adapter','caddyfile')
def broker():
 s,b,_=fetch('https://www.bahasacerdas.com/api/baca/sso/introspect',headers={'Authorization':'Bearer '+'f'*43});need(s==403 and json.loads(b).get('error')=='Akses BACA tidak tersedia.','broker JSON invalid-token denial missing')
 s,_,_=fetch('https://www.bahasacerdas.com/api/health');need(s==200,'BC health unavailable')
def smoke(expected):
 broker();origin='https://baca.bahasacerdas.com'
 s,body,_=fetch(origin+'/api/session');v=json.loads(body);need(s==200 and v.get('mode')=='founder-review' and v.get('identity') is None and v.get('ssoEnabled') is True,'official BACA review mode not confirmed')
 for path in ('/api/books','/api/private/books','/books/catalog.json','/api/books/states'):
  s,_,_=fetch(origin+path);need(s==401,'anonymous private route not denied')
 for path,details in expected['assets'].items():
  name=path.rsplit('/',1)[1];s,body,_=fetch(origin+'/'+name+'?review='+expected['qaRevision'][:12]);need(s==200 and sha(body)==details['newSha256'],'live responsive asset hash mismatch')
 s,_,headers=fetch(origin+'/auth/baca/start','POST',{'Origin':origin});loc=headers.get('Location','');need(s==303 and loc.startswith('https://www.bahasacerdas.com/auth/baca/authorize?'),'official sign-in unavailable')
 s,_,headers=fetch(loc);loc=headers.get('Location','');need(s in (302,303,307) and (loc.startswith('https://www.bahasacerdas.com/login?') or loc.startswith('/login?')),'anonymous BC login redirect unavailable')
 s,_,_=fetch(origin+'/auth/baca/start','POST',{'Origin':'https://evil.invalid'});need(s==403,'foreign-origin start not denied')
route=None;original=None;cid=None;changed=False;old_stopped=False;new_started=False
try:
 need((root/'marker').read_text().strip()=='BACA_RESPONSIVE_PREP_ONLY','wrong isolated root')
 verified=json.loads((root/'candidate-verified.json').read_bytes());expected=verified['expected'];image=verified['image']
 need(verified['noNetwork'] is True and verified['privateCount']==53 and verified['anonymousDenied'] is True,'candidate gates missing')
 need(inspect(isolated)['State']['Running'] and inspect(isolated)['HostConfig']['NetworkMode']=='none','isolated candidate not active')
 oldinfo=inspect(old);need(oldinfo['State']['Running'] and oldinfo['Image']==verified['oldImage'],'current production image mismatch')
 need(not exists(new),'new live name already exists')
 broker()
 # Actual edge only; verify the existing route against previous private release marker.
 oldnet=set(oldinfo['NetworkSettings']['Networks']);ids=run('docker','ps','-q','--filter','label=com.docker.compose.service=caddy').split()
 if not ids:ids=run('docker','ps','-q','--filter','ancestor=caddy:2-alpine').split()
 cs=[]
 for n in ids:
  c=inspect(n);common=oldnet&set(c['NetworkSettings']['Networks'])
  if common:cs.append((c,common))
 need(len(cs)==1 and len(cs[0][1])==1,'unique Caddy network not found')
 c,common=cs[0];cid=c['Id'];net=next(iter(common))
 cfg=json.loads(run('docker','exec',cid,'caddy','adapt','--config','/etc/caddy/Caddyfile','--adapter','caddyfile'));dials=[]
 def walk(x,chosen=False):
  if isinstance(x,dict):
   match=x.get('match',[]);now=chosen or (isinstance(match,list) and any(isinstance(m,dict) and 'baca.bahasacerdas.com' in m.get('host',[]) for m in match))
   if now and x.get('handler')=='reverse_proxy':dials.extend(u.get('dial') for u in x.get('upstreams',[]) if u.get('dial'))
   for v in x.values():walk(v,now)
  elif isinstance(x,list):
   for v in x:walk(v,chosen)
 walk(cfg);need(len(dials)==2 and dials.count(old+':3080')==1,'BACA reader upstream changed or ambiguous')
 prev=json.loads((oldroot/'release-verified.json').read_bytes());plan=json.loads((oldroot/'route-plan.json').read_bytes());route=pathlib.Path(plan['routeFile'])
 need(str(route).startswith('/opt/bahasacerdas/') and route.is_file() and not route.is_symlink() and os.access(route,os.W_OK),'exact route file invalid')
 original=route.read_bytes();need(sha(original)==prev['routeAfterSha'],'previous BACA route changed; stop safely')
 need('@bacaReviewAuth' in original.decode() and 'log_skip @bacaReviewAuth' in original.decode(),'auth logging protection not preserved')
 backup=root/'baca-route.before-responsive'
 with backup.open('xb') as f:f.write(original);f.flush();os.fsync(f.fileno())
 # Retain isolated results and stop only isolated fixture before live start.
 run('docker','stop','-t','15',isolated,timeout=30)
 # No network route points at new yet; state init does not issue sessions or
 # mutate records. Only anonymous health and broker checks before cutover.
 run('docker','run','-d','--name',new,'--label','baca.review.purpose=responsive-live','--network',net,'--network-alias',new,'--read-only','--user',f'{os.getuid()}:{os.getgid()}','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','128','--memory','1536m','--cpus','2','--restart','unless-stopped','--tmpfs','/tmp:rw,noexec,nosuid,size=64m,mode=1777','--mount',f'type=bind,source={oldroot}/payload,target=/review-data,readonly','--mount',f'type=bind,source={oldroot}/state,target=/review-state','--mount',f'type=bind,source={oldroot}/secret/session.key,target=/run/baca-secret/session.key,readonly','-e','BC_MODE=founder-review','-e','BACA_ORIGIN=https://baca.bahasacerdas.com','-e','BACA_REVIEW_AUTHORITY_SHA256='+authsha,'-e','PORT=3080',image)
 new_started=True;health(new);i=inspect(new)
 need(i['HostConfig']['ReadonlyRootfs'] is True and not i['HostConfig'].get('PortBindings') and set(i['NetworkSettings']['Networks'])=={net},'new live isolation invalid')
 for path,details in expected['assets'].items():need(run('docker','exec',new,'sha256sum','/app/'+path).split()[0]==details['newSha256'],'candidate asset mismatch')
 code="""(async()=>{const r=await fetch('https://www.bahasacerdas.com/api/baca/sso/introspect',{headers:{Authorization:'Bearer '+'f'.repeat(43)}});if(r.status!==403||(await r.json()).error!=='Akses BACA tidak tersedia.')throw Error()})().catch(()=>process.exit(1))"""
 run('docker','exec',new,'node','-e',code)
 need(inspect(old)['State']['Running'],'old before cutover unavailable')
 txt=original.decode();txt,n=re.subn(r'(\breverse_proxy\s+)'+re.escape(old+':3080')+r'(?=\s|$)',r'\g<1>'+new+':3080',txt);need(n==1,'upstream replacement ambiguous')
 changed=True;write_exact(route,txt.encode());caddy_validate(cid)
 # Compare the complete adapted config, not just the raw text. Exactly one
 # reader dial may change; the other BACA upstream and every other route
 # (including the auth path and its logging) must remain byte-semantically equal.
 expected_cfg=json.loads(json.dumps(cfg));replaced=0
 def replace_dial(x):
  global replaced
  if isinstance(x,dict):
   if x.get('dial')==old+':3080':x['dial']=new+':3080';replaced+=1
   for v in x.values():replace_dial(v)
  elif isinstance(x,list):
   for v in x:replace_dial(v)
 replace_dial(expected_cfg)
 postcfg=json.loads(run('docker','exec',cid,'caddy','adapt','--config','/etc/caddy/Caddyfile','--adapter','caddyfile'))
 need(replaced==1 and postcfg==expected_cfg,'adapted Caddy route must differ by exactly one reader dial')
 # Brief cutover: no two authorized writers use the encrypted state.
 run('docker','stop','-t','15',old,timeout=30);old_stopped=True
 statebackup=root/'state.before-responsive';need(not statebackup.exists(),'state backup already exists')
 shutil.copytree(oldroot/'state',statebackup,symlinks=True);statebackup.chmod(0o700)
 caddy_reload(cid)
 for i in range(8):
  try:smoke(expected);break
  except Exception:
   if i==7:raise
   time.sleep(3)
 need(inspect(new)['State']['Running'] and not inspect(old)['State']['Running'],'writer cutover state mismatch')
 (root/'release-verified.json').write_text(json.dumps({'expected':expected,'reviewOnly':True,'publicRelease':False,'privateCount':53,'routeBeforeSha':sha(original),'routeAfterSha':sha(route.read_bytes()),'previousContainer':old,'newContainer':new,'anonymousDenial':True,'assetHashesVerified':True})+'\n')
 print('Responsive BACA live: exact tested UI hashes, official login, anonymous denial, BC health and retained rollback PASS')
except Exception as e:
 if changed and route is not None and original is not None:
  try:
   if new_started and exists(new) and inspect(new)['State']['Running']:run('docker','stop','-t','15',new,timeout=30)
   if not inspect(old)['State']['Running']:run('docker','start',old)
   health(old)
   write_exact(route,original);caddy_validate(cid);caddy_reload(cid)
   print('Exact prior BACA route and reader restored; same encrypted user state retained',flush=True)
  except Exception:print('URGENT: automatic prior route restoration not verified',flush=True)
 elif new_started:
  try:run('docker','stop','-t','15',new,timeout=30)
  except Exception:pass
 print('Responsive cutover stopped: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr,flush=True);sys.exit(1)
