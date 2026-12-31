import pathlib,hashlib,json,re,subprocess
oldroot=pathlib.Path.home()/'baca-founder-review-20261230'
root=pathlib.Path.home()/'baca-responsive-20261231'
old='baca-founder-review-next'
def run(*a):return subprocess.check_output(a,text=True,stderr=subprocess.DEVNULL).strip()
def inspect(n):return json.loads(run('docker','inspect',n))[0]
v=json.loads((root/'candidate-verified.json').read_bytes())
previous=json.loads((oldroot/'release-verified.json').read_bytes())
plan=json.loads((oldroot/'route-plan.json').read_bytes())
route=pathlib.Path(plan['routeFile']);raw=route.read_bytes();s=raw.decode()
print('ROUTE_EVIDENCE exact_prior_hash='+str(hashlib.sha256(raw).hexdigest()==previous['routeAfterSha'])+' exact_old_upstream_count='+str(len(re.findall(r'\breverse_proxy\s+'+re.escape(old+':3080')+r'(?=\s|$)',s)))+' log_skip='+str('log_skip @bacaReviewAuth' in s))
oldinfo=inspect(old); print('LIVE_EVIDENCE old_running='+str(oldinfo['State']['Running'])+' old_image_match='+str(oldinfo['Image']==v['oldImage'])+' candidate_running='+str(inspect('baca-responsive-isolated')['State']['Running']))
oldnet=set(oldinfo['NetworkSettings']['Networks']);ids=run('docker','ps','-q','--filter','label=com.docker.compose.service=caddy').split()
if not ids:ids=run('docker','ps','-q','--filter','ancestor=caddy:2-alpine').split()
for n in ids:
 c=inspect(n);common=oldnet&set(c['NetworkSettings']['Networks'])
 if not common:continue
 cfg=json.loads(run('docker','exec',n,'caddy','adapt','--config','/etc/caddy/Caddyfile','--adapter','caddyfile'))
 dials=[];host_count=0
 def walk(x,chosen=False):
  global host_count
  if isinstance(x,dict):
   match=x.get('match',[])
   ishost=isinstance(match,list) and any(isinstance(m,dict) and 'baca.bahasacerdas.com' in m.get('host',[]) for m in match)
   if ishost:host_count+=1
   now=chosen or ishost
   if now and x.get('handler')=='reverse_proxy':dials.extend(u.get('dial') for u in x.get('upstreams',[]) if u.get('dial'))
   for vv in x.values():walk(vv,now)
  elif isinstance(x,list):
   for vv in x:walk(vv,chosen)
 walk(cfg)
 print('ADAPT_EVIDENCE host_match_count='+str(host_count)+' upstream_count='+str(len(dials))+' expected_count='+str(dials.count(old+':3080'))+' unique_expected='+str(set(dials)=={old+':3080'})+' network_count='+str(len(common)))
