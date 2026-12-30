#!/usr/bin/env python3
"""Isolated founder-review transport. No production route, no URL or book logging."""
import concurrent.futures,hashlib,json,os,re,shutil,ssl,stat,subprocess,sys,tarfile,tempfile,urllib.parse,urllib.request
from pathlib import Path
os.umask(0o077)
ROOT=Path.home()/'baca-founder-review-20261230'
INBOX=ROOT/'transfer-inbox';PAYLOAD=ROOT/'payload'
PIN='7d624bb5d31c72bd30073f48775759bc32a01c53f223ff6e715337d40fb32180'
HEX=re.compile(r'^[a-f0-9]{64}$')
JSONS={'review-authorization.json','school-authority.json','school-manifest.json','story-v1-authority.json','story-v1-manifest.json','story-v2-authority.json','story-v2-manifest.json','covers-manifest.json'}
def need(ok,msg):
 if not ok: raise RuntimeError(msg)
def hashfile(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  while b:=f.read(1024*1024): h.update(b)
 return h.hexdigest()
def private_dir(p):
 if not p.exists():p.mkdir(mode=0o700)
 st=p.lstat();need(stat.S_ISDIR(st.st_mode) and not p.is_symlink() and not st.st_mode&0o077,'unsafe private directory')
def checked_url(v):
 u=urllib.parse.urlsplit(v)
 need(u.scheme=='https' and bool(u.hostname) and not u.username and not u.password and not u.fragment and (u.port in (None,443)), 'invalid HTTPS reference')
 return v
class SafeRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  checked_url(newurl)
  return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(SafeRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
def download(url,out,sha,size):
 need(HEX.fullmatch(sha) and isinstance(size,int) and 0<size<600_000_000,'invalid transfer size or hash')
 checked_url(url)
 if out.exists():
  need(out.is_file() and not out.is_symlink() and out.stat().st_size==size and hashfile(out)==sha,'existing transfer differs');return
 tmp=out.with_suffix(out.suffix+'.part')
 if tmp.exists():
  need(tmp.is_file() and not tmp.is_symlink(),'unsafe partial file');tmp.unlink()
 for attempt in range(2):
  try:
   h=hashlib.sha256();total=0
   with opener.open(urllib.request.Request(url,headers={'User-Agent':'BACA-Private-Review-Transfer/1.0'}),timeout=90) as src,tmp.open('xb') as dst:
    need(src.status==200,'invalid transfer HTTP status')
    while b:=src.read(1024*1024):
     total+=len(b);need(total<=size,'transfer exceeded expected size');h.update(b);dst.write(b)
    dst.flush();os.fsync(dst.fileno())
   need(total==size and h.hexdigest()==sha,'transfer hash or size differs')
   os.replace(tmp,out);return
  except Exception:
   if tmp.exists():tmp.unlink()
   if attempt==1:raise RuntimeError('authorized private download failed or failed SHA validation') from None
def decrypt(path,output=None):
 need(path.is_file() and not path.is_symlink() and path.parent==INBOX,'unexpected sealed input')
 cmd=['openssl','cms','-decrypt','-binary','-inform','DER','-in',str(path),'-recip',str(ROOT/'transport-public.pem'),'-inkey',str(ROOT/'transport-private.pem')]
 if output is not None:
  with output.open('xb') as f: p=subprocess.run(cmd,stdout=f,stderr=subprocess.DEVNULL,timeout=180)
  need(p.returncode==0,'metadata decrypt rejected')
 else:
  p=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=30)
  need(p.returncode==0 and 0<len(p.stdout)<200_000,'envelope decrypt rejected')
  return json.loads(p.stdout)
def receive_metadata():
 if (PAYLOAD/'review-authorization.json').exists():
  need(hashfile(PAYLOAD/'review-authorization.json')==PIN,'review authorization changed');return
 env=decrypt(INBOX/'metadata-download.cms')
 need(set(env)=={'schemaVersion','metadata'} and env['schemaVersion']==1,'invalid metadata envelope')
 obj=env['metadata'];need(set(obj)=={'downloadUrl','sha256','sizeBytes'},'invalid metadata reference')
 cipher=INBOX/'metadata-cipher.cms';archive=INBOX/'metadata-verified.tar.gz'
 download(obj['downloadUrl'],cipher,obj['sha256'],obj['sizeBytes'])
 if archive.exists(): archive.unlink()
 decrypt(cipher,archive)
 tmp=Path(tempfile.mkdtemp(prefix='metadata-',dir=ROOT));private_dir(tmp)
 try:
  names=set();total=0
  with tarfile.open(archive,'r:gz') as tar:
   members=tar.getmembers()
   for m in members:
    name=m.name.lstrip('./') if m.name.startswith('./') else m.name
    if m.isdir():
     need(name in ('','covers'),'unexpected metadata directory');continue
    need(m.isfile() and not m.issym() and not m.islnk() and name not in names and (name in JSONS or re.fullmatch(r'covers/[a-f0-9]{64}\.webp',name)),'invalid metadata tar member')
    need(0<m.size<20_000_000,'metadata member limit');total+=m.size;need(total<25_000_000,'metadata size limit')
    target=tmp/name
    if '/' in name:private_dir(tmp/'covers')
    with tar.extractfile(m) as source,target.open('xb') as dst:shutil.copyfileobj(source,dst)
    names.add(name)
  need(JSONS.issubset(names) and len(names)==53,'metadata member count mismatch')
  need(hashfile(tmp/'review-authorization.json')==PIN,'review authorization SHA mismatch')
  auth=json.loads((tmp/'review-authorization.json').read_bytes())
  need(auth['scope']=='BACA_FOUNDER_REVIEW_ONLY' and auth['founderOnly'] is True and auth['publicRelease'] is False and auth['isbnVerified'] is False and auth['rightsVerified'] is False,'review HOLD changed')
  for name,digest in auth['files'].items():need(name in JSONS and name!='review-authorization.json' and hashfile(tmp/name)==digest,'metadata manifest SHA mismatch')
  covers=json.loads((tmp/'covers-manifest.json').read_bytes())
  expected={'covers/'+c['coverSha256']+'.webp' for c in covers['rows']}
  need(len(expected)==45 and names==JSONS|expected,'cover set mismatch')
  for c in covers['rows']:
   cover=tmp/'covers'/(c['coverSha256']+'.webp');need(cover.stat().st_size==c['coverSizeBytes'] and hashfile(cover)==c['coverSha256'],'cover digest mismatch')
  for name in JSONS:
   target=PAYLOAD/name;need(not target.exists(),'unexpected metadata existing');os.replace(tmp/name,target)
  target=PAYLOAD/'covers';need(not target.exists(),'unexpected cover dir');os.replace(tmp/'covers',target)
 finally:shutil.rmtree(tmp,ignore_errors=True);archive.unlink(missing_ok=True);cipher.unlink(missing_ok=True)
def main():
 need((ROOT/'marker').read_text().strip()=='BACA_FOUNDER_REVIEW_PREP_ONLY','wrong staging root')
 for d in [ROOT,INBOX,PAYLOAD,PAYLOAD/'objects']:private_dir(d)
 need(shutil.disk_usage(ROOT).free>=8_000_000_000,'disk safety reserve insufficient')
 receive_metadata()
 allowed={}
 for name in ('school','story-v1','story-v2'):
  a=json.loads((PAYLOAD/(name+'-authority.json')).read_bytes());need(a['kind']=='canonical-metadata-hold','non-HOLD authority')
  for row in a['rows']:
   sha=row['expectedProofSha256'];size=row['expectedSizeBytes'];need(HEX.fullmatch(sha) and sha not in allowed and row['releaseStatus']=='HOLD','invalid manifest source');allowed[sha]=size
 need(len(allowed)==53,'exact review matrix denied')
 remaining=[]
 for batch in sorted(INBOX.glob('pdf-batch-*.cms')):
  env=decrypt(batch);need(set(env)=={'schemaVersion','objects'} and env['schemaVersion']==1 and 0<len(env['objects'])<=10,'invalid sealed batch')
  for obj in env['objects']:
   need(set(obj)=={'destination','sha256','sizeBytes','downloadUrl'},'invalid source transfer schema');sha=obj['sha256'];size=obj['sizeBytes']
   need(allowed.get(sha)==size and obj['destination']=='objects/'+sha+'.pdf','source not in canonical authority')
   remaining.append(obj)
 need(len(remaining)==53 and len({x['sha256'] for x in remaining})==53,'missing or duplicated signed sources')
 def task(x):download(x['downloadUrl'],PAYLOAD/'objects'/(x['sha256']+'.pdf'),x['sha256'],x['sizeBytes'])
 # Exact same VPS pull path: one private book must verify before any bulk transfer.
 task(remaining[0]);print('Single private PDF canary exact SHA and size: PASS',flush=True)
 passed=0;failed=0
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
  futures=[pool.submit(task,x) for x in remaining]
  for f in concurrent.futures.as_completed(futures):
   try:f.result();passed+=1
   except Exception:failed+=1
   if (passed+failed)%10==0:print('Review source transfer verified count:',passed,'failed:',failed,flush=True)
 print('Review sources final verified count:',passed,'failed:',failed,flush=True)
 need(passed==53 and failed==0,'private transfer incomplete')
 need(shutil.disk_usage(ROOT).free>=8_000_000_000,'post-transfer disk reserve insufficient')
 # Preserve the cert until source-code transfer phase; remove URL ciphertexts.
 for p in INBOX.glob('pdf-batch-*.cms'):p.unlink()
 (INBOX/'metadata-download.cms').unlink(missing_ok=True)
 print('Review-only private payload complete: 53 PDFs, 45 covers, 8 JSON; no public listener')
try:main()
except Exception as e:
 print('Private review transport stopped safely:',str(e) if isinstance(e,RuntimeError) else type(e).__name__,file=sys.stderr)
 sys.exit(1)
