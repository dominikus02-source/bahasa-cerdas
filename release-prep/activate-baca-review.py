#!/usr/bin/env python3
"""Founder-authorized scope: activate only BACA internal review, with exact rollback."""
import os,pathlib,subprocess,json,hashlib,sys,time,re,urllib.request,urllib.error
os.umask(0o077)
root=pathlib.Path.home()/'baca-founder-review-20261230'
old='baca-web'; isolated='baca-founder-review-candidate'; new='baca-founder-review-next'
image='baca-founder-review:2c133be33b82'
flagsha='7d624bb5d31c72bd30073f48775759bc32a01c53f223ff6e715337d40fb32180'
def need(v,msg):
 if not v: raise RuntimeError(msg)
def run(*args,timeout=45):
 x=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=timeout)
 if x.returncode: raise RuntimeError('command failed: '+args[0]+' '+(args[1] if len(args)>1 else ''))
 return x.stdout.strip()
def inspect(n):return json.loads(run('docker','inspect',n))[0]
def sha(x):return hashlib.sha256(x).hexdigest()
def exists(n):return subprocess.run(['docker','inspect',n],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
opener=urllib.request.build_opener(NoRedirect)
def fetch(url,headers=None,method='GET'):
 try:
  with opener.open(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 BACA health check',**(headers or {})},method=method),timeout=20) as r:return r.status,r.read(150000),dict(r.headers)
 except urllib.error.HTTPError as e:return e.code,e.read(150000),dict(e.headers)
def assert_broker():
 s,body,_=fetch('https://www.bahasacerdas.com/api/baca/sso/introspect',{'Authorization':'Bearer '+('f'*43)})
 need(s==403 and json.loads(body).get('error')=='Akses BACA tidak tersedia.','BC founder broker JSON invalid token denial not confirmed')
 s,_,_=fetch('https://www.bahasacerdas.com/api/health');need(s==200,'BC public health not ready')
 s,_,_=fetch('https://www.bahasacerdas.com/auth/baca/authorize');need(s==400,'BC malformed authorize did not fail closed')
def health(n):
 for _ in range(130):
  need(inspect(n)['State']['Running'],'review container stopped')
  result=subprocess.run(['docker','exec',n,'node','-e',"fetch('http://127.0.0.1:3080/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  if result.returncode==0:return
  time.sleep(3)
 raise RuntimeError('review candidate failed health deadline')
def validate_inner(n):
 code="""const http=require('node:http');const get=(p,h)=>new Promise((ok,fail)=>http.get({host:'127.0.0.1',port:3080,path:p,headers:h},r=>{r.resume();r.on('end',()=>ok(r.statusCode))}).on('error',fail));(async()=>{const h={host:'baca.bahasacerdas.com','x-forwarded-proto':'https'};if(await get('/',h)!==200||await get('/',{host:'evil.invalid'})!==403)throw Error();for(const p of ['/api/books','/api/private/books','/books/catalog.json','/api/books/states'])if(await get(p,h)!==401)throw Error();const r=await fetch('https://www.bahasacerdas.com/api/baca/sso/introspect',{headers:{Authorization:'Bearer '+'f'.repeat(43)}});if(r.status!==403||(await r.json()).error!=='Akses BACA tidak tersedia.')throw Error()})().catch(()=>process.exit(1));"""
 run('docker','exec',n,'node','-e',code,timeout=45)
def write_exact(p,data):
 with p.open('r+b') as f:
  f.seek(0);f.write(data);f.truncate();f.flush();os.fsync(f.fileno())
route=None; original=None; changed=False; started=False;caddy=None
try:
 need((root/'marker').read_text().strip()=='BACA_FOUNDER_REVIEW_PREP_ONLY','wrong root')
 need((root/'web.env.before-baca-review').is_file(),'BC backup missing')
 need(sha((root/'payload/review-authorization.json').read_bytes())==flagsha,'approval manifest changed')
 assert_broker()
 print('Live BC founder broker invalid token denied; BC health PASS',flush=True)
 run('python3',str(root/'deploy-prep/inspect-baca-route.py'),timeout=45)
 p=json.loads((root/'route-plan.json').read_bytes());oldinfo=inspect(old);caddy=p['caddyContainer'];net=p['network']
 need(oldinfo['State']['Running'] and oldinfo['Id']==p['oldContainer'] and oldinfo['Image']==p['oldImage'],'old BACA identity changed')
 need(inspect(caddy)['State']['Running'],'Caddy not running')
 route=pathlib.Path(p['routeFile']);need(route.is_file() and not route.is_symlink() and os.access(route,os.W_OK),'exact route file unavailable')
 original=route.read_bytes();need(sha(original)==p['routeSha256'],'route changed since preflight')
 backup=root/'baca-route.before-review'
 if backup.exists():need(backup.read_bytes()==original,'existing route backup differs')
 else:
  with backup.open('xb') as f:f.write(original);f.flush();os.fsync(f.fileno())
 need(backup.stat().st_mode&0o077==0,'route backup not private')
 need(not exists(new),'new review container already exists; no duplicate')
 isolatedinfo=inspect(isolated);need(isolatedinfo['State']['Running'] and isolatedinfo['HostConfig']['NetworkMode']=='none' and isolatedinfo['Config']['Image']==image,'isolated candidate identity changed')
 run('docker','stop','-t','15',isolated,timeout=30)
 run('docker','run','-d','--name',new,'--label','baca.review.purpose=founder-review-release','--network',net,'--network-alias',new,'--read-only','--user',f'{os.getuid()}:{os.getgid()}','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','128','--memory','1536m','--cpus','2','--restart','unless-stopped','--tmpfs','/tmp:rw,noexec,nosuid,size=64m,mode=1777','--mount',f'type=bind,source={root}/payload,target=/review-data,readonly','--mount',f'type=bind,source={root}/state,target=/review-state','--mount',f'type=bind,source={root}/secret/session.key,target=/run/baca-secret/session.key,readonly','-e','BC_MODE=founder-review','-e','BACA_ORIGIN=https://baca.bahasacerdas.com','-e','BACA_REVIEW_AUTHORITY_SHA256='+flagsha,'-e','PORT=3080',image)
 started=True
 health(new)
 i=inspect(new);need(i['HostConfig']['ReadonlyRootfs'] is True and not i['HostConfig'].get('PortBindings') and set(i['NetworkSettings']['Networks'])=={net},'review isolation invalid')
 validate_inner(new);need(inspect(old)['State']['Running'],'old BACA unexpectedly stopped')
 print('New private reader healthy; Caddy-only network, anonymous denial and live BC broker connectivity PASS',flush=True)
 txt=original.decode('utf-8')
 target=p['upstream'];pattern=r'(\breverse_proxy\s+)'+re.escape(target)+r'(?=\s|$)'
 txt,n=re.subn(pattern,r'\g<1>'+new+':3080',txt);need(n==1,'route replacement ambiguous')
 site=r'(?m)^([ \t]*baca\.bahasacerdas\.com[ \t]*\{)[ \t]*$'
 need(len(re.findall(site,txt))==1,'BACA site header ambiguous')
 need('@bacaReviewAuth' not in txt,'logging matcher already present; verify manually')
 txt=re.sub(site,r'\g<1>\n  @bacaReviewAuth path /auth/baca/callback /auth/baca/start /api/session /api/logout\n  log_skip @bacaReviewAuth',txt,count=1)
 changed=True;write_exact(route,txt.encode())
 run('docker','exec',caddy,'caddy','validate','--config','/etc/caddy/Caddyfile','--adapter','caddyfile',timeout=45)
 run('docker','exec',caddy,'caddy','reload','--config','/etc/caddy/Caddyfile','--adapter','caddyfile',timeout=45)
 for attempt in range(8):
  try:
   s,body,_=fetch('https://baca.bahasacerdas.com/')
   need(s==200 and b'BACA' in body,'BACA landing unavailable')
   s,body,_=fetch('https://baca.bahasacerdas.com/api/session')
   ident=json.loads(body);need(s==200 and ident.get('mode')=='founder-review' and ident.get('identity') is None and ident.get('ssoEnabled') is True,'official BACA founder-review mode not confirmed')
   for path in ('/api/books','/api/private/books','/books/catalog.json','/api/books/states'):
    s,_,_=fetch('https://baca.bahasacerdas.com'+path);need(s==401,'unauthenticated private endpoint not denied')
   s,_,headers=fetch('https://baca.bahasacerdas.com/auth/baca/start',{'Origin':'https://baca.bahasacerdas.com'},'POST')
   loc=next((v for k,v in headers.items() if k.lower()=='location'),'')
   need(s==303 and loc.startswith('https://www.bahasacerdas.com/auth/baca/authorize?'),'official BC sign-in continuation not confirmed')
   s,_,headers=fetch(loc)
   loc=next((v for k,v in headers.items() if k.lower()=='location'),'')
   need(s in (302,303,307) and (loc.startswith('https://www.bahasacerdas.com/login?') or loc.startswith('/login?')),'anonymous official login redirect unavailable')
   s,_,_=fetch('https://baca.bahasacerdas.com/auth/baca/start',{'Origin':'https://evil.invalid'},'POST');need(s==403,'cross-origin login request not rejected')
   assert_broker();break
  except Exception:
   if attempt==7:raise
   time.sleep(3)
 need(inspect(old)['State']['Running'] and inspect(new)['State']['Running'],'old or new reader not running')
 (root/'release-verified.json').write_text(json.dumps({'reviewOnly':True,'publicRelease':False,'isbnVerified':False,'count':53,'sourceRevision':'2c133be33b82f8d88caef85b8929701dfdcadc58','routeBeforeSha':sha(original),'routeAfterSha':sha(route.read_bytes()),'oldImage':p['oldImage'],'anonymousDenial':True,'productionBrokerInvalidTokenDenied':True})+'\n')
 print('Official BACA HTTPS founder-review mode, anonymous denial and official login redirect PASS; old BACA rollback retained; BC health PASS',flush=True)
except Exception as e:
 if changed and route is not None and original is not None:
  try:
   write_exact(route,original);run('docker','exec',caddy,'caddy','validate','--config','/etc/caddy/Caddyfile','--adapter','caddyfile');run('docker','exec',caddy,'caddy','reload','--config','/etc/caddy/Caddyfile','--adapter','caddyfile');print('Exact original BACA route restored and reloaded',flush=True)
  except Exception:print('URGENT: automatic route rollback could not be verified',flush=True)
 if started:
  try:run('docker','stop','-t','15',new,timeout=30)
  except Exception:pass
 print('BACA activation halted: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr,flush=True);sys.exit(1)
