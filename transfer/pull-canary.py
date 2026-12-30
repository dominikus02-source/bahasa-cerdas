#!/usr/bin/env python3
import hashlib,json,os,re,ssl,stat,subprocess,sys,urllib.error,urllib.parse,urllib.request,shutil
from pathlib import Path
os.umask(0o077)
ROOT=Path.home()/'baca-founder-review-20261230';INBOX=ROOT/'transfer-inbox';DATA=ROOT/'payload';HEX=re.compile('^[0-9a-f]{64}$')
def need(ok,message):
 if not ok:raise RuntimeError(message)
def private(p):
 p.mkdir(mode=0o700,exist_ok=True);s=p.lstat();need(stat.S_ISDIR(s.st_mode) and not p.is_symlink() and not s.st_mode&0o077,'private directory refused')
def hashfile(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  while b:=f.read(1024*1024):h.update(b)
 return h.hexdigest()
def https(v):
 u=urllib.parse.urlsplit(v);need(u.scheme=='https' and bool(u.hostname) and not u.username and not u.password and not u.fragment and u.port in (None,443),'HTTPS reference invalid')
 return v
class Redirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  https(newurl);return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(Redirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
def envelope(filename):
 p=INBOX/filename;need(p.is_file() and not p.is_symlink(),'sealed reference missing')
 r=subprocess.run(['openssl','cms','-decrypt','-binary','-inform','DER','-in',str(p),'-recip',str(ROOT/'transport-public.pem'),'-inkey',str(ROOT/'transport-private.pem')],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=30)
 need(r.returncode==0 and 0<len(r.stdout)<20000,'sealed reference rejected');return json.loads(r.stdout)
def download(v,out,category):
 need(HEX.fullmatch(v['sha256']) and isinstance(v['sizeBytes'],int) and 0<v['sizeBytes']<100_000_000,'expected size/hash invalid')
 url=https(v['downloadUrl']);sha=v['sha256'];size=v['sizeBytes']
 if out.exists():
  need(out.is_file() and not out.is_symlink() and out.stat().st_size==size and hashfile(out)==sha,'existing object differs')
  print(category+' already exact SHA/size PASS',flush=True);return
 part=out.with_suffix(out.suffix+'.part')
 if part.exists():need(part.is_file() and not part.is_symlink(),'unsafe partial');part.unlink()
 try:
  h=hashlib.sha256();n=0
  with opener.open(urllib.request.Request(url,headers={'User-Agent':'BACA-Private-Review-Transfer/1.0'}),timeout=45) as src,part.open('xb') as dst:
   need(src.status==200,'HTTP status not 200')
   while b:=src.read(1024*1024):
    n+=len(b);need(n<=size,'response size exceeds expected');h.update(b);dst.write(b)
   dst.flush();os.fsync(dst.fileno())
  need(n==size and h.hexdigest()==sha,'byte count or SHA mismatch')
  os.replace(part,out)
  print(category+' exact SHA/size PASS',flush=True)
 except urllib.error.HTTPError as e:
  print(category+' denied HTTP status '+str(e.code),flush=True);raise RuntimeError('provider HTTP rejection') from None
 except urllib.error.URLError as e:
  print(category+' connection error class '+type(e.reason).__name__,flush=True);raise RuntimeError('provider network rejection') from None
 finally:part.unlink(missing_ok=True)
try:
 need((ROOT/'marker').read_text().strip()=='BACA_FOUNDER_REVIEW_PREP_ONLY','wrong staging root')
 for p in [ROOT,INBOX,DATA,DATA/'objects']:private(p)
 need(shutil.disk_usage(ROOT).free>=8_000_000_000,'disk safety reserve')
 env=envelope('pdf-canary-fresh.cms')
 need(env['schemaVersion']==1 and len(env['objects'])==1,'single canary required')
 f=env['objects'][0];need(f['destination']=='objects/'+f['sha256']+'.pdf','unapproved destination')
 download(f,DATA/'objects'/(f['sha256']+'.pdf'),'Single authorized private PDF canary')
 env=envelope('metadata-download-fresh.cms')
 need(env['schemaVersion']==1,'invalid metadata reference')
 download(env['metadata'],INBOX/'metadata-cipher.cms','Encrypted review metadata')
 env=envelope('code-download-fresh.cms')
 need(env['schemaVersion']==1,'invalid code reference')
 download(env['code'],INBOX/'release-code-v2.cms','Encrypted generic code')
 print('Direct provider canary passed; pending private files only, no bulk, no route change',flush=True)
except Exception as e:
 print('Private canary stopped safely: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr)
 sys.exit(1)
