#!/usr/bin/env python3
# Read-only, write only minimal plan to private release directory. Never print
# raw Docker/route/config/environment contents.
import os,subprocess,json,pathlib,re,hashlib,sys
os.umask(0o077)
ROOT=pathlib.Path.home()/'baca-founder-review-20261230'
def cmd(*c):
 return subprocess.run(c,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=30).stdout
def need(v,m):
 if not v:raise RuntimeError(m)
try:
 need((ROOT/'marker').read_text().strip()=='BACA_FOUNDER_REVIEW_PREP_ONLY','wrong review root')
 old=json.loads(cmd('docker','inspect','baca-web'))[0]
 need(old['State']['Running'],'old BACA is not running')
 networks=set(old['NetworkSettings']['Networks'])
 ids=cmd('docker','ps','-q','--filter','label=com.docker.compose.service=caddy').split()
 if not ids:ids=cmd('docker','ps','-q','--filter','ancestor=caddy:2-alpine').split()
 candidates=[]
 for id in ids:
  c=json.loads(cmd('docker','inspect',id))[0]
  common=networks&set(c['NetworkSettings']['Networks'])
  if common:candidates.append((c,common))
 need(len(candidates)==1 and len(candidates[0][1])==1,'unique Caddy-to-BACA network not determined')
 c,shared=candidates[0];net=next(iter(shared));cid=c['Id'];need(c['State']['Running'],'Caddy not running')
 # Find route via adapted Caddy JSON without emitting it.
 cfg=cmd('docker','exec',cid,'caddy','adapt','--config','/etc/caddy/Caddyfile','--adapter','caddyfile')
 adapted=json.loads(cfg);dials=[]
 def walk(x,in_host=False):
  if isinstance(x,dict):
   match=x.get('match',[])
   chosen=in_host or (isinstance(match,list) and any(isinstance(m,dict) and 'baca.bahasacerdas.com' in m.get('host',[]) for m in match))
   if chosen and x.get('handler')=='reverse_proxy':
    dials.extend(u.get('dial') for u in x.get('upstreams',[]) if u.get('dial'))
   for v in x.values():walk(v,chosen)
  elif isinstance(x,list):
   for v in x:walk(v,in_host)
 walk(adapted)
 targets=[x for x in dials if re.fullmatch(r'baca-web:(80|3080)',x or '')]
 need(len(set(targets))==1 and len(targets)==1,'exact BACA upstream not resolved')
 target=targets[0]
 # Only scan Caddy bind-mounted files; limit paths to recognized config root.
 configs=[]
 for m in c.get('Mounts',[]):
  dest=m.get('Destination','')
  if not dest.startswith('/etc/caddy'):continue
  p=pathlib.Path(m.get('Source',''))
  if not p.is_absolute() or not str(p).startswith('/opt/bahasacerdas/'):continue
  paths=[p] if p.is_file() else list(p.rglob('*.caddy'))+list(p.rglob('Caddyfile*'))
  for f in paths:
   if f.is_file() and not f.is_symlink() and f.stat().st_size<500000:
    txt=f.read_text(errors='replace')
    if 'baca.bahasacerdas.com' in txt and re.search(r'\breverse_proxy\s+'+re.escape(target)+r'(?:\s|$)',txt):configs.append((f,txt))
 uniq={str(f):(f,txt) for f,txt in configs}
 need(len(uniq)==1,'unique host route config not found')
 f,txt=next(iter(uniq.values()))
 need(os.access(f,os.R_OK|os.W_OK),'BACA-specific route config not writable')
 need(len(re.findall(r'\breverse_proxy\s+'+re.escape(target)+r'(?:\s|$)',txt))==1,'BACA upstream ambiguous')
 # Candidate switch is an exact route-only replacement; require standalone site block.
 other_hosts=re.findall(r'(?m)^\s*([a-zA-Z0-9.-]+\.bahasacerdas\.com)\s*\{',txt)
 need(set(other_hosts)=={'baca.bahasacerdas.com'},'BACA config includes other host blocks; no automatic edit')
 cfgroot=pathlib.Path('/opt/bahasacerdas/config')
 env=cfgroot/'web.env';need(env.is_file() and os.access(env,os.R_OK|os.W_OK),'BC runtime flag file cannot be safely updated')
 lines=env.read_text().splitlines()
 envs={l.split('=',1)[0].strip():l.split('=',1)[1].strip().strip('\"\'') for l in lines if '=' in l and not l.lstrip().startswith('#') and l.split('=',1)[0].strip() in ('NEXT_PUBLIC_SITE_URL','BC_BACA_SSO_MODE')}
 need(envs.get('NEXT_PUBLIC_SITE_URL')=='https://www.bahasacerdas.com','official BC origin not configured')
 need(envs.get('BC_BACA_SSO_MODE','') in ('','disabled','founder-review'),'unexpected existing BC BACA runtime flag')
 # Store only relevant route/config plan privately; preserve existing service.
 plan={'oldContainer':old['Id'],'oldImage':old['Image'],'caddyContainer':cid,'network':net,'upstream':target,'routeFile':str(f),'routeSha256':hashlib.sha256(f.read_bytes()).hexdigest(),'webEnv':str(env),'mainOriginVerified':True}
 (ROOT/'route-plan.json').write_text(json.dumps(plan,indent=2)+'\n')
 print('Existing BACA running, unique Caddy network and exact standalone BACA upstream verified: PASS')
 print('BC runtime origin and writable scoped config verified: PASS')
except Exception as e:
 print('Read-only route preflight stopped: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr);sys.exit(1)
