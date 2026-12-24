"""Stage a public static site, atomically swap it on Linux, and verify HTTPS."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
from pathlib import Path
import re
import shlex
import subprocess
import tempfile
from urllib.parse import quote, urlsplit


def digest(file):
    h = hashlib.sha256()
    with file.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def manifest(folder):
    if not (folder / "index.html").is_file():
        raise ValueError("Missing built index.html")
    files = {}
    for file in sorted(folder.rglob("*")):
        name = file.relative_to(folder)
        if file.is_symlink() or any(part.startswith(".") and part != ".nojekyll"
                                    or part in ("node_modules", "target") for part in name.parts):
            raise ValueError(f"Unexpected site entry {name}")
        if file.is_file():
            if file.suffix.lower() in (".pem", ".key", ".p12", ".log", ".keystore", ".pfx"):
                raise ValueError(f"Private build material: {name}")
            files[name.as_posix()] = digest(file)
    return files


# The web server mounts the parent sites directory. A swap never exposes a
# half-written tree. The displaced directory stays outside the public root.
REMOTE = r"""
import ctypes, fcntl, hashlib, json, os, sys, tempfile
from pathlib import Path
base, product, version, action = sys.argv[1:5]
base=Path(base)
live=base/'sites'/product
if not live.is_dir() or live.is_symlink() or not (live/'index.html').is_file():
    sys.exit('Expected an existing site directory')
history=base/'releases'/product
history.mkdir(parents=True, exist_ok=True)
lock=(history/'deploy.lock').open('a')
fcntl.flock(lock, fcntl.LOCK_EX)
slot=history/version
def fingerprint(path):
    result={}
    for f in sorted(path.rglob('*')):
        if f.is_symlink(): sys.exit('Unexpected symlink')
        if product=='inkpaw' and f==path/'download-stats.json': continue
        if f.is_file():
            result[f.relative_to(path).as_posix()]=hashlib.sha256(f.read_bytes()).hexdigest()
    return hashlib.sha256(json.dumps(result,sort_keys=True).encode()).hexdigest()
if action=='init':
    if slot.exists(): sys.exit('Version already staged. Choose activate or verify.')
    print(tempfile.mkdtemp(prefix='incoming-',dir=history))
    sys.exit()
if action=='stage':
    source=Path(sys.argv[5])
    if source.parent!=history or source.is_symlink() or not source.name.startswith('incoming-') or slot.exists():
        sys.exit('Unexpected staging path')
    if fingerprint(source)!=sys.argv[6]: sys.exit('File list or SHA-256 mismatch')
    source.chmod(0o755)
    slot.mkdir()
    source.rename(slot/'standby')
    (slot/'before').write_text(fingerprint(live))
    (slot/'after').write_text(sys.argv[6])
    print('Verified upload',product,version)
    sys.exit()
standby=slot/'standby'
expected=[(slot/n).read_text() for n in ('before','after')]
if action=='rollback': expected.reverse()
if [fingerprint(live),fingerprint(standby)]!=expected:
    sys.exit('Unexpected or already switched site. No change.')
# The collector shares deploy.lock. Preserve only its public, validated total.
if product=='inkpaw' and (live/'download-stats.json').is_file():
    count=json.loads((live/'download-stats.json').read_text())['total']
    if count is not None and (type(count)!=int or count<100): sys.exit('Invalid public counter')
    stats=standby/'download-stats.json'
    stats.write_text(json.dumps({'total':count})+'\n')
    stats.chmod(0o644)
swap=ctypes.CDLL(None,use_errno=True).renameat2
if swap(-100,os.fsencode(live),-100,os.fsencode(standby),2)!=0:
    raise OSError(ctypes.get_errno(), 'Atomic exchange failed')
print(action,product,version)
"""


def verify(origin, files, extra):
    parts = urlsplit(origin)
    if parts.scheme != "https" or not parts.hostname or parts.query or parts.fragment:
        raise ValueError("Expected an HTTPS site URL")
    paths = set(extra) | {"index.html"} | {n for n in files if n.startswith(("downloads/", "updates/"))}
    for name in ("release.js", "downloads.json", "favicon.svg", "main.js", "style.css"):
        if name in files:
            paths.add(name)
    def fetch(name):
        url = origin.rstrip("/") + "/" + ("" if name == "index.html" else quote(name))
        with tempfile.NamedTemporaryFile() as f:
            subprocess.run(["curl", "-fsS", "--max-time", "480", "--retry", "2",
                            "--connect-timeout", "10", "-o", f.name, url], check=True)
            if digest(Path(f.name)) != files[name]:
                raise ValueError("Live SHA-256 mismatch: "+name)
        print("HTTPS OK", name, flush=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, sorted(paths)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["stage", "activate", "rollback", "verify"])
    parser.add_argument("--product", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--origin")
    parser.add_argument("--resume",help="Retry an incomplete stage using its incoming-... directory name")
    parser.add_argument("--check", action="append", default=[])
    parser.add_argument("--host", default=os.getenv("DEPLOY_HOST"))
    parser.add_argument("--base", default=os.getenv("DEPLOY_BASE"))
    args = parser.parse_args()
    if not re.fullmatch("[a-z][a-z0-9-]*", args.product) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-site\.[0-9]+)?", args.version):
        parser.error("Use a product slug and x.y.z or x.y.z-site.N")
    if args.action in ("stage","verify"):
        if not args.source: parser.error("Specify the built public folder with --source")
        files = manifest(args.source)
        if args.product == 'inkpaw':
            files.pop('download-stats.json', None)
        if args.action == "verify":
            if not args.origin: parser.error("Missing --origin")
            return verify(args.origin, files, args.check)
    if not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_@.-]*", args.host or "") or not re.fullmatch(r"(/[a-zA-Z0-9_-]+)+",args.base or ""):
        parser.error("Set DEPLOY_HOST and DEPLOY_BASE for the approved SSH target")
    ssh = ["ssh","-o","BatchMode=yes","-o","StrictHostKeyChecking=yes","-o","UpdateHostKeys=no","-o","ConnectTimeout=12"]
    def remote(*params):
        cmd = shlex.join(["python3","-",args.base,args.product,args.version,*params])
        return subprocess.check_output([*ssh,args.host,cmd],text=True,input=REMOTE).strip()
    if args.action=="stage":
        import json
        target=(args.base+"/releases/"+args.product+"/"+args.resume if args.resume else remote("init"))
        if not re.fullmatch(re.escape(args.base+"/releases/"+args.product+"/incoming-")+r"[a-zA-Z0-9_-]+",target):
            raise RuntimeError("Unexpected staging directory")
        print("Staging",args.product,"in",Path(target).name,flush=True)
        subprocess.run(["rsync","-rt","-e",shlex.join(ssh),str(args.source.resolve())+"/",
                        args.host+":"+target+"/"],check=True)
        print(remote("stage",target,hashlib.sha256(json.dumps(files,sort_keys=True).encode()).hexdigest()))
    else:
        print(remote(args.action))


if __name__ == "__main__":
    main()
