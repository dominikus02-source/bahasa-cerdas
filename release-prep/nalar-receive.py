#!/usr/bin/env python3
"""Isolated NALAR transfer. No web, database, Docker, or production changes."""
import base64, hashlib, json, os, pathlib, re, ssl, subprocess, tarfile, tempfile, urllib.parse, urllib.request, sys
from pathlib import PurePosixPath
ROOT = pathlib.Path.home() / "nalar-teacher-transfer-20270102-v22"
MARKER = "NALAR_TEACHER_TRANSFER_V22_ONLY"
VERSION = "nalar-2027-01-02-v22-guru"
ARCHIVE_SHA = "a9ccd599571e14b5d29d4209e21261e92f3e24ea4b1b8af9d120300761154585"
MANIFEST_SHA = "f5ae34ec538305e8226beb729def87a5de65108ed52480ad0b48795b70604779"
FILES, PLAIN_BYTES, ARCHIVE_BYTES = 560, 11476836, 9880795
def need(condition, msg):
    if not condition: raise RuntimeError(msg)
def sha(data): return hashlib.sha256(data).hexdigest()
def regular(p):
    return p.is_file() and not p.is_symlink() and p.owner() == ROOT.owner()
def decrypt(src, dst=None):
    args = ["openssl","cms","-decrypt","-binary","-inform","DER","-in",str(src),"-recip",str(ROOT/"transport-r2-public.pem"),"-inkey",str(ROOT/"transport-r2-private.pem")]
    if dst: args += ["-out",str(dst)]
    done = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=45)
    need(done.returncode == 0, "CMS decryption failed")
    return done.stdout
def unpack_checked(archive, out):
    archive_bytes = archive.read_bytes()
    need(len(archive_bytes)==ARCHIVE_BYTES and sha(archive_bytes)==ARCHIVE_SHA,"archive digest mismatch")
    with tarfile.open(archive, "r:gz") as z:
        members = z.getmembers()
        names = [m.name for m in members]
        need(len(names)==len(set(names)), "duplicate archive path")
        need(len(members) <= FILES + 20, "archive entry count")
        for m in members:
            p=PurePosixPath(m.name)
            need(not p.is_absolute() and '..' not in p.parts and (m.isfile() or m.isdir()), "unsafe archive entry")
            need(m.name=="manifest.json" or p.parts[0]=="dist", "archive outside allowed names")
            need(not m.isfile() or 0 <= m.size <= 12000000, "archive entry too large")
        m = z.getmember("manifest.json")
        need(m.isfile() and 0 < m.size < 524288,"manifest bounds")
        raw=z.extractfile(m).read()
        need(sha(raw)==MANIFEST_SHA,"manifest pin mismatch")
        manifest=json.loads(raw)
        need(manifest["version"]==VERSION and len(manifest["files"])==FILES,"manifest version or count mismatch")
        need({m.name for m in members if m.isfile()}=={"manifest.json"}|{"dist/"+name for name in manifest["files"]},"manifest and archive differ")
        out.mkdir(mode=0o700)
        (out/"manifest.json").write_bytes(raw)
        total=0
        for name, entry in manifest["files"].items():
            p=PurePosixPath(name)
            need(not p.is_absolute() and '..' not in p.parts and all(re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,160}",s) for s in p.parts), "manifest path invalid")
            need(p.suffix in {".html",".mjs",".css",".webp",".png",".svg",".mp3",".txt"}, "unexpected asset type")
            m=z.getmember("dist/"+name)
            need(m.isfile() and m.size == entry["size"] and 0 < m.size <= 12*1024*1024, "manifest size mismatch")
            data=z.extractfile(m).read()
            need(sha(data)==entry["sha256"],"asset digest mismatch")
            target=out/"dist"/p
            target.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
            with target.open("xb") as f: f.write(data)
            target.chmod(0o600); total+=len(data)
        need(total==PLAIN_BYTES, "total byte count mismatch")
    (out/"manifest.json").chmod(0o600)
    return {"version":VERSION,"files":FILES,"assetBytes":total,"manifestSha":MANIFEST_SHA,"archiveSha":ARCHIVE_SHA}
def main():
    os.umask(0o077)
    need(ROOT.is_dir() and not ROOT.is_symlink() and ROOT.stat().st_uid==os.getuid() and ROOT.stat().st_mode & 0o077 == 0,"unsafe recipient root")
    need(regular(ROOT/"marker") and (ROOT/"marker").read_text().strip()==MARKER,"wrong recipient marker")
    for p in ["transport-r2-private.pem","transport-r2-public.pem","sealed-reference-r2.cms"]:
        need(regular(ROOT/p) and (ROOT/p).stat().st_mode & 0o077 == 0,"recipient missing or insecure")
    dest=ROOT/"mount-private-v22-r2"
    need(not dest.exists(),"verified destination already exists")
    ref=json.loads(decrypt(ROOT/"sealed-reference-r2.cms"))
    need(ref["version"]==VERSION and ref["archiveSha"]==ARCHIVE_SHA and ref["manifestSha"]==MANIFEST_SHA,"transfer reference revision mismatch")
    need(re.fullmatch("[0-9a-f]{64}",ref["cipherSha"]) and 0 < ref["cipherBytes"] <= ARCHIVE_BYTES+32768,"cipher bounds")
    url=ref["url"]
    p=urllib.parse.urlsplit(url)
    need(p.scheme=="https" and p.hostname and not p.username and not p.password,"invalid transfer reference")
    req=urllib.request.Request(url,headers={"User-Agent":"NALAR teacher private encrypted transfer"})
    # Signed provider reference exists only in decrypted process memory.
    with urllib.request.urlopen(req,timeout=90,context=ssl.create_default_context()) as response:
        need(urllib.parse.urlsplit(response.geturl()).scheme=="https","unsafe redirect")
        data=response.read(ref["cipherBytes"]+1)
    need(len(data)==ref["cipherBytes"] and sha(data)==ref["cipherSha"],"cipher digest mismatch")
    with tempfile.TemporaryDirectory(dir=ROOT,prefix="recv-") as p:
        d=pathlib.Path(p)
        cipher=d/"payload.cms";cipher.write_bytes(data)
        archive=d/"payload.tar.gz";decrypt(cipher,archive)
        result=unpack_checked(archive,d/"verified")
        # Owner-only 0700 parent; explicit read-only runtime mount.
        for child in (d/"verified").rglob("*"):
            child.chmod(0o755 if child.is_dir() else 0o644)
        (d/"verified").chmod(0o755)
        (d/"verified").rename(dest)
    need(dest.is_dir() and not dest.is_symlink() and (dest.stat().st_mode & 0o777)==0o755,"final mount not persisted")
    need(sha((dest/"manifest.json").read_bytes())==MANIFEST_SHA,"final mount pin mismatch")
    need(len([p for p in (dest/"dist").rglob("*") if p.is_file()])==FILES,"final mount file count mismatch")
    # Retire the short-lived recipient's private key and sealed reference only after verified extraction.
    for p in ["transport-r2-private.pem","sealed-reference-r2.cms"]:
        (ROOT/p).unlink()
    print("NALAR_PRIVATE_TRANSFER_VERIFIED "+json.dumps(result,sort_keys=True))
if __name__=="__main__":
    try: main()
    except Exception:
        # Never print exception URL, runtime secrets, or decrypted data.
        print("NALAR_TRANSFER_FAILED: isolated package not activated",file=sys.stderr)
        sys.exit(1)
