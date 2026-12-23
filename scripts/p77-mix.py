"""Two synthetic publishers on one clock, same isolated SFU."""
import json, os, subprocess
from pathlib import Path
root=Path(os.environ['OUTPUT'])
sessions=[json.loads((root/n/'session.json').read_text()) for n in ('guru','mitra')]
starts=[s['sourceStart']/1000+s['offset'] for s in sessions]
begin=max(starts)
duration=min(t+s['length'] for t,s in zip(starts,sessions))-begin
assert 40<duration<120 and all(s['synthetic'] for s in sessions)
for name,t,s in zip(('guru','mitra'),starts,sessions):
    directory=root/name
    print(name,'original offset',s['offset'],'duration',s['length'],flush=True)
    subprocess.run(['python3','scripts/p73-recovery.py'],env={**os.environ,'OUTPUT':str(directory)},check=True)
args=['ffmpeg','-v','error','-nostdin','-n']
for name,t in zip(('guru','mitra'),starts):
    args.extend(['-ss',str(begin-t),'-i',str(root/name/'candidate.mp4')])
subprocess.run(args+['-filter_complex','[0:v][1:v]hstack=inputs=2:shortest=1[v];[0:a][1:a]amix=inputs=2:duration=shortest[a]','-map','[v]','-map','[a]','-t',str(duration),'-c:v','libx264','-preset','veryfast','-c:a','aac',str(root/'dual.mp4')],check=True)
import array, math
samples=array.array('h',subprocess.check_output(['ffmpeg','-v','error','-i',str(root/'dual.mp4'),'-vn','-ar','8000','-ac','1','-f','s16le','-']))
assert abs(len(samples)/8000-duration)<.16
for hz in (440,880):
    weights=[complex(math.cos(2*math.pi*hz*i/8000),math.sin(2*math.pi*hz*i/8000)) for i in range(800)]
    levels=[abs(sum(w*v for w,v in zip(weights,samples[i:i+800])))/800 for i in range(800,len(samples)-1600,800)]
    print('QA tone',hz,'100ms windows',len(levels),'minimum amplitude',min(levels))
    assert min(levels)>100
print('QA shared timeline',duration)
subprocess.run(['python3','scripts/jumpa-recording-qa.py',str(root/'dual.mp4'),'--seconds',str(duration)],check=True)
