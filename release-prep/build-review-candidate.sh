#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$HOME/baca-founder-review-20261230"
test "$(cat "$root/marker")" = BACA_FOUNDER_REVIEW_PREP_ONLY
test "$(docker inspect --format '{{.State.Running}}' baca-web)" = true
test "$(df -PB1 "$HOME" | awk 'NR==2{print $4}')" -ge 8000000000
awk '/^MemAvailable:/{exit !($2>=4500000)}' /proc/meminfo
test "$(find "$root/payload/objects" -maxdepth 1 -type f -name '*.pdf' | wc -l)" -eq 53
test "$(find "$root/payload/covers" -maxdepth 1 -type f -name '*.webp' | wc -l)" -eq 45
test "$(sha256sum "$root/payload/review-authorization.json" | awk '{print $1}')" = 7d624bb5d31c72bd30073f48775759bc32a01c53f223ff6e715337d40fb32180
test "$(sha256sum "$root/transfer-inbox/release-code-v2.cms" | awk '{print $1}')" = 94b758546e9f440024166a8c6a0b5a7432fe1a5f29edf81a8c45b47c463bfcfc
if test ! -f "$root/source.zip"; then
  openssl cms -decrypt -binary -inform DER -in "$root/transfer-inbox/release-code-v2.cms" -recip "$root/transport-public.pem" -inkey "$root/transport-private.pem" -out "$root/source.zip"
fi
test "$(sha256sum "$root/source.zip" | awk '{print $1}')" = faf80d06f60d2e062bae924670afebbc4027e41f4ad68598db0fd46f60053508
python3 - "$root" <<'PY'
import os,sys,zipfile,stat,pathlib,re,shutil,tempfile
r=pathlib.Path(sys.argv[1]); target=r/'source'
if target.exists():
 if (r/'source.verified').read_text().strip()!='faf80d06f60d2e062bae924670afebbc4027e41f4ad68598db0fd46f60053508':raise SystemExit('existing source marker mismatch')
else:
 tmp=pathlib.Path(tempfile.mkdtemp(prefix='source-',dir=r))
 try:
  with zipfile.ZipFile(r/'source.zip') as z:
   names=set()
   for item in z.infolist():
    p=pathlib.PurePosixPath(item.filename)
    if not item.filename.startswith('baca/') or any(x in ('','..') for x in p.parts) or p.is_absolute() or item.is_dir() or item.filename in names or stat.S_ISLNK(item.external_attr>>16):raise SystemExit('unsafe source archive')
    if p.suffix.lower() in ('.pdf','.env','.pem','.key') or item.file_size>2_500_000:raise SystemExit('unexpected source asset')
    out=tmp.joinpath(*p.parts[1:]);out.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    with z.open(item) as a,out.open('xb') as b:shutil.copyfileobj(a,b)
    names.add(item.filename)
   if len(names)!=61:raise SystemExit('code file count mismatch')
  os.replace(tmp,target)
  (r/'source.verified').write_text('faf80d06f60d2e062bae924670afebbc4027e41f4ad68598db0fd46f60053508\n')
 finally:
  if tmp.exists():shutil.rmtree(tmp)
PY
echo 'Exact code-only archive SHA and private review manifest verified: PASS'
image=baca-founder-review:2c133be33b82
if docker image inspect "$image" >/dev/null 2>&1; then
  test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")" = 2c133be33b82f8d88caef85b8929701dfdcadc58
else
  docker build --quiet -f "$root/source/docs/Dockerfile.founder-review" --label org.opencontainers.image.revision=2c133be33b82f8d88caef85b8929701dfdcadc58 -t "$image" "$root/source" >/dev/null
fi
echo 'Founder review source-only image build PASS'
mkdir -p -m 700 "$root/state" "$root/secret"
if test ! -f "$root/secret/session.key"; then openssl rand 32 > "$root/secret/session.key"; chmod 600 "$root/secret/session.key"; fi
test "$(stat -c %s "$root/secret/session.key")" = 32
test "$(stat -c %a "$root/secret/session.key")" = 600
name=baca-founder-review-candidate
if docker inspect "$name" >/dev/null 2>&1; then
  test "$(docker inspect --format '{{index .Config.Labels "baca.review.purpose"}}' "$name")" = isolated-candidate
  test "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$name")" = none
  test "$(docker inspect --format '{{.Config.Image}}' "$name")" = "$image"
else
  docker run -d --name "$name" --label baca.review.purpose=isolated-candidate --network none --read-only --user "$(id -u):$(id -g)" --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 --memory 1536m --cpus 2 --tmpfs /tmp:rw,noexec,nosuid,size=64m,mode=1777 --mount "type=bind,source=$root/payload,target=/review-data,readonly" --mount "type=bind,source=$root/state,target=/review-state" --mount "type=bind,source=$root/secret/session.key,target=/run/baca-secret/session.key,readonly" -e BC_MODE=founder-review -e BACA_ORIGIN=https://baca.bahasacerdas.com -e BACA_REVIEW_AUTHORITY_SHA256=7d624bb5d31c72bd30073f48775759bc32a01c53f223ff6e715337d40fb32180 -e PORT=3080 "$image" >/dev/null
fi
ok=0
for i in $(seq 1 120); do
  if test "$(docker inspect --format '{{.State.Running}}' "$name")" != true; then
    echo 'Candidate stopped before health; no routing changed'; exit 1
  fi
  if docker exec "$name" node -e "fetch('http://127.0.0.1:3080/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))" >/dev/null 2>&1; then ok=1;break;fi
  sleep 3
done
test "$ok" = 1
test "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$name")" = none
test "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$name")" = true
test "$(docker inspect --format '{{len .HostConfig.PortBindings}}' "$name")" = 0
docker exec "$name" node -e '
const http=require("node:http");const r=(p,headers)=>new Promise((ok,fail)=>{http.get({host:"127.0.0.1",port:3080,path:p,headers},res=>{res.resume();res.on("end",()=>ok(res.statusCode))}).on("error",fail)});(async()=>{const h={host:"baca.bahasacerdas.com","x-forwarded-proto":"https"};if(await r("/",h)!==200)throw Error();for(const p of ["/api/books","/api/private/books","/books/catalog.json","/api/books/states"])if(await r(p,h)!==401)throw Error();if(await r("/",{host:"evil.invalid"})!==403)throw Error()})().catch(()=>process.exit(1))' >/dev/null 2>&1
test "$(docker inspect --format '{{.State.Running}}' baca-web)" = true
test "$(df -PB1 "$HOME" | awk 'NR==2{print $4}')" -ge 8000000000
echo 'Private candidate healthy; all 53 review objects validated, anonymous books denied, no network or host ports; old production BACA unchanged PASS'
