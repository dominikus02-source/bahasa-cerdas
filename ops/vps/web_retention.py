#!/usr/bin/env python3
"""Rotate only automatic BahasaCerdas web snapshots. Default is a dry run."""
import argparse
import datetime as dt
import fcntl
import json
import os
import re
import shutil
import subprocess
import sys
from collections import defaultdict

WEB = 'bahasacerdas/web'
PAT = re.compile(r'bahasacerdas/web:prev-(\d{8}T\d{6}Z)(-live)?')
UTC = dt.timezone.utc

def docker(*args):
    return subprocess.check_output(['docker', *args], text=True, timeout=150).strip()

def candidates(rows, used, now):
    refs = defaultdict(set)
    dates = defaultdict(list)
    for ident, tag in rows:
        refs[ident].add(tag)
        match = PAT.fullmatch(tag)
        if match:
            dates[ident].append(dt.datetime.strptime(match[1], '%Y%m%dT%H%M%SZ').replace(tzinfo=UTC))
    # A release may have both a live pin and the following deploy's rollback tag.
    recent = sorted(dates, key=lambda i: max(dates[i]), reverse=True)
    protected = set(used) | set(recent[:7])
    live = [i for i in recent if any(t.endswith('-live') for t in refs[i])]
    protected.update(live[:7])
    for ident in reversed(recent):
        tags = sorted(refs[ident])
        if ident in protected or any(not PAT.fullmatch(t) for t in tags):
            continue
        if max(dates[ident]) >= now - dt.timedelta(hours=72):
            continue
        yield ident, tags

def layers(records):
    by_id = {r['ID']: r for r in records}
    seen = set()
    for r in records:
        if 'web-build-fingerprint=' not in r.get('Description',''):
            continue
        for pattern in ('web-build-fingerprint=', 'npx prisma generate', '[builder 5/7] COPY . .'):
            if pattern not in r.get('Description','') or r.get('Shared') is not False or r.get('Reclaimable') is not True:
                break
            cid = r['ID']
            if not re.fullmatch('[a-z0-9]{25}',cid):
                break
            if cid not in seen:
                yield cid
                seen.add(cid)
            parents = r.get('Parents') or []
            if len(parents)!=1 or parents[0] not in by_id:
                break
            r = by_id[parents[0]]

def healthy():
    if docker('inspect','--format','{{.State.Health.Status}}','bahasacerdas-prod-web-1')!='healthy':
        raise RuntimeError('web unhealthy')
    result = json.loads(subprocess.check_output(['curl','-fsS','--max-time','10','https://www.bahasacerdas.com/api/health'],text=True))
    if result.get('status')!='ok' or result.get('db')!='up':
        raise RuntimeError('public health failed')

def idle():
    return subprocess.run(['pgrep','-x','docker-buildx'],stdout=subprocess.DEVNULL).returncode==1

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    lock=os.open('/tmp/bahasacerdas-deploy.lock',os.O_RDONLY|os.O_NOFOLLOW)
    try:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:
        print('Skipped: deployment in progress')
        return
    if not idle():
        print('Skipped: build in progress')
        return
    healthy()
    before=shutil.disk_usage('/').free
    rows=[line.split() for line in docker('image','ls','--no-trunc','--format','{{.ID}} {{.Repository}}:{{.Tag}}').splitlines()]
    containers=docker('ps','-aq','--no-trunc').splitlines()
    if not containers:
        raise RuntimeError('missing container inventory')
    used=set(docker('container','inspect','--format','{{.Image}}',*containers).splitlines())
    active=docker('inspect','--format','{{.Image}}','bahasacerdas-prod-web-1')
    if active not in used or not any(i==active and PAT.fullmatch(t) for i,t in rows):
        raise RuntimeError('active release not pinned')
    plan=list(candidates(rows,used,dt.datetime.now(UTC)))
    print('automatic versions',len({i for i,t in rows if PAT.fullmatch(t)}),'expired',len(plan),'apply',args.apply)
    for ident,tags in plan:
        print(ident[:19],*tags,flush=True)
        if not args.apply:
            continue
        if not idle():
            return
        actual=json.loads(docker('image','inspect','--format','{{json .RepoTags}}',ident))
        if sorted(actual or [])!=tags or docker('ps','-aq','--filter','ancestor='+ident):
            continue
        if docker('image','inspect','--format','{{.Id}}',*tags).splitlines()!=[ident]*len(tags):
            raise RuntimeError('image changed')
        docker('image','rm','--no-prune',*tags)
    records=[json.loads(line) for line in docker('buildx','du','--builder','default','--format','{{json .}}').splitlines()]
    for cid in layers(records):
        print('web cache',cid,flush=True)
        if args.apply and idle():
            docker('buildx','prune','--builder','default','--force','--filter','id='+cid,'--filter','until=30m')
    healthy()
    after=shutil.disk_usage('/').free
    print('available bytes',after,'delta',after-before)
    if after < 12_000_000_000:
        print('WARNING: less than 12 GB available',file=sys.stderr)

if __name__=='__main__':
    main()
