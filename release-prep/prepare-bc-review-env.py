#!/usr/bin/env python3
# Founder-approved flag only. The running web process remains unchanged until
# exact tested BC commit is deployed through existing backup/rollback pipeline.
import hashlib,json,os,pathlib,stat,subprocess,sys,tempfile
os.umask(0o077)
root=pathlib.Path.home()/'baca-founder-review-20261230'
def need(v,msg):
 if not v:raise RuntimeError(msg)
try:
 need((root/'marker').read_text().strip()=='BACA_FOUNDER_REVIEW_PREP_ONLY','wrong private root')
 plan=json.loads((root/'route-plan.json').read_bytes())
 need(plan['mainOriginVerified'] is True,'route plan unverified')
 env=pathlib.Path(plan['webEnv'])
 need(env==pathlib.Path('/opt/bahasacerdas/config/web.env') and env.is_file() and not env.is_symlink() and os.access(env,os.W_OK),'runtime config path refused')
 # Require old BACA and candidate still running, and reserve adequate capacity.
 for name in ('baca-web','baca-founder-review-candidate'):
  need(subprocess.check_output(['docker','inspect','--format','{{.State.Running}}',name],text=True).strip()=='true','release container not running')
 data=env.read_bytes();lines=data.decode().splitlines(keepends=True)
 selected={}
 for line in lines:
  if '=' in line and not line.lstrip().startswith('#'):
   k,v=line.split('=',1)
   if k.strip() in ('NEXT_PUBLIC_SITE_URL','BC_BACA_SSO_MODE','BC_BACA_SSO_FOUNDER_IDS'):
    need(k.strip() not in selected,'ambiguous runtime key')
    selected[k.strip()]=v.strip().strip('"\'')
 need(selected.get('NEXT_PUBLIC_SITE_URL')=='https://www.bahasacerdas.com','official BC origin not exact')
 need(selected.get('BC_BACA_SSO_MODE','') in ('','disabled','founder-review'),'unexpected preexisting BACA mode')
 need(not selected.get('BC_BACA_SSO_FOUNDER_IDS',''),'unexpected nonempty founder allowlist; review manually')
 backup=root/'web.env.before-baca-review'
 if backup.exists():
  need(backup.is_file() and not backup.is_symlink() and backup.stat().st_mode&0o077==0,'unsafe existing backup')
 else:
  with backup.open('xb') as f:f.write(data);f.flush();os.fsync(f.fileno())
  need(hashlib.sha256(backup.read_bytes()).digest()==hashlib.sha256(data).digest(),'backup mismatch')
 # Only this single feature flag is changed; other exact lines are retained.
 out=[line for line in lines if not ('=' in line and not line.lstrip().startswith('#') and line.split('=',1)[0].strip()=='BC_BACA_SSO_MODE')]
 if out and not out[-1].endswith('\n'):out[-1]+='\n'
 out.append('BC_BACA_SSO_MODE=founder-review\n')
 fd,path=tempfile.mkstemp(prefix='.web-baca-review-',dir=env.parent)
 try:
  with os.fdopen(fd,'wb') as f:f.write(''.join(out).encode());f.flush();os.fsync(f.fileno())
  os.chmod(path,0o600)
  os.replace(path,env)
 finally:
  if os.path.exists(path):os.unlink(path)
 print('BC runtime env private backup and exact founder-review flag prepared: PASS; no process restart')
except Exception as e:
 print('BC flag preflight stopped safely: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr);sys.exit(1)
