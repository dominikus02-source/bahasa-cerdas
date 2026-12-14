import json, re, subprocess, sys
from pathlib import Path
src,dest=map(Path,sys.argv[1:3])
total=0
for edition in sorted(p for p in src.iterdir() if p.is_dir()):
    assert re.fullmatch(r'[A-Z0-9-]+',edition.name)
    for item in json.loads((edition/'index.json').read_text()):
        number=item['nomor']
        assert re.fullmatch(r'(?:0[1-9]|[1-9][0-9]|[A-Z][A-Z0-9-]{1,19})',number)
        survey=edition/(number+'.pdf')
        n=int(re.search(r'^Pages:\s+(\d+)$',subprocess.check_output(['pdfinfo',survey],text=True),re.M)[1])
        assert 1<=n<=600
        out=dest/edition.name/'slides'/number
        out.mkdir(parents=True,exist_ok=False)
        subprocess.run(['pdftoppm','-scale-to','1280','-jpeg','-jpegopt','quality=82,optimize=y',survey,out/'raw'],check=True)
        jpgs=sorted(out.glob('raw-*.jpg'),key=lambda p:int(p.stem.split('-')[1]))
        assert len(jpgs)==n
        for i,p in enumerate(jpgs,1):
            b=p.read_bytes()
            assert b.startswith(b'\xff\xd8') and b.endswith(b'\xff\xd9') and len(b)<4*1024**2
            assert int(p.stem.split('-')[1])==i
            p.rename(out/f'{i:03}.jpg')
        (out/'index.json').write_text(json.dumps({'halaman':n}))
        total+=n
        print(edition.name,number,n,flush=True)
print(f'{total} slides')
