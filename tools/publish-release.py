"""Publish a tagged commit and a checksummed flat asset directory via git + gh."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess


def require(condition, problem):
    if not condition:
        raise SystemExit(problem)


def output(*cmd):
    return subprocess.check_output(cmd, text=True).strip()


def run(*cmd):
    subprocess.run(cmd, check=True)


def artifacts(folder):
    sums = folder / "SHA256SUMS"
    files = {}
    for row in sums.read_text().splitlines():
        digest, sep, name = row.partition("  ")
        require(sep and re.fullmatch(r"[a-f0-9]{64}", digest) and re.fullmatch(r"[\w][\w.+-]*",name)
                and name not in files and name != sums.name, "Invalid or duplicate checksum entry")
        files[name] = digest
    require(files and set(files) | {sums.name} == {f.name for f in folder.iterdir()},
            "Release directory must contain only the listed artifacts and SHA256SUMS")
    files[sums.name] = hashlib.sha256(sums.read_bytes()).hexdigest()
    for name, digest in files.items():
        f = folder / name
        require(f.is_file() and not f.is_symlink() and hashlib.sha256(f.read_bytes()).hexdigest() == digest,
                "Invalid release artifact: " + name)
    return files


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices=("draft","publish","verify"))
    for arg in ("repo","version","title","notes","assets"):
        parser.add_argument("--"+arg,required=True,type=Path if arg in ("notes","assets") else str)
    args=parser.parse_args()
    require(re.fullmatch(r"[\w.-]+/[\w.-]+",args.repo) and re.fullmatch(r"\d+\.\d+\.\d+",args.version),
            "Expected OWNER/REPO and x.y.z")
    tag="v"+args.version
    head=output("git","rev-parse","HEAD")
    origin=output("git","remote","get-url","--push","origin").removesuffix(".git")
    require(origin in ("https://github.com/"+args.repo,"git@github.com:"+args.repo),"Unexpected push destination")
    require(output("git","branch","--show-current")=="main" and not output("git","status","--porcelain"),
            "Finish and commit the release on a clean main branch")
    expected=artifacts(args.assets)
    notes=args.notes.read_text().strip()
    require(notes,"Release notes are empty")
    def api(path):
        return json.loads(output("gh","api","repos/"+args.repo+"/"+path))
    def verify(entry, draft):
        require(entry["tag_name"]==tag and entry["name"]==args.title and entry["draft"]==draft
                and not entry["prerelease"] and entry["body"].replace("\r\n","\n").strip()==notes,
                "Release metadata mismatch")
        remote={f["name"]:f["digest"] for f in entry["assets"] if f["state"]=="uploaded"}
        require(len(entry["assets"])==len(expected) and remote=={n:"sha256:"+d for n,d in expected.items()},
                "GitHub attachment names or SHA-256 values do not match")
        print("Verified",tag,len(remote),"assets",entry["html_url"],flush=True)
    if args.action=="draft":
        require(not any(x["tag_name"]==tag for x in api("releases?per_page=100")),
                "Release already exists. Never overwrite published bytes.")
        if not output("git","tag","--list",tag):
            require(not output("git","ls-remote","origin","refs/tags/"+tag),"Remote tag already exists")
            run("git","tag","-a",tag,"-m",args.title,head)
        require(output("git","rev-parse",tag+"^{}")==head,"Wrong local tag")
        run("git","-c","http.version=HTTP/1.1","push","--atomic","origin","refs/heads/main:refs/heads/main",
            "refs/tags/"+tag+":refs/tags/"+tag)
    refs=dict(reversed(line.split()) for line in output("git","ls-remote","origin","refs/heads/main",
                                                       "refs/tags/"+tag+"^{}").splitlines())
    require(refs.get("refs/tags/"+tag+"^{}")==head and refs.get("refs/heads/main")==head,"Remote refs mismatch")
    if args.action=="draft":
        run("gh","release","create",tag,"--repo",args.repo,"--verify-tag","--draft",
            "--title",args.title,"--notes-file",args.notes)
        run("gh","release","upload",tag,"--repo",args.repo,*[args.assets/n for n in expected])
    if args.action!="verify":
        drafts=[x for x in api("releases?per_page=100") if x["tag_name"]==tag]
        require(len(drafts)==1,"Expected exactly one draft")
        verify(drafts[0],True)
        if args.action=="draft":
            return
        run("gh","release","edit",tag,"--repo",args.repo,"--draft=false","--prerelease=false","--latest")
    verify(api("releases/latest"),False)


if __name__=="__main__":
    main()
