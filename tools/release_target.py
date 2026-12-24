"""Keep download URLs and both native updater allowlists on one public GitHub Release target.

This edits local source files only. It never creates a repo, publishes a build
or changes the origin, signing keys, application identity or repository visibility.
"""
import argparse
from pathlib import Path
import plistlib
import re

ROOT = Path(__file__).resolve().parents[1]
# Only the indicated release, installer and support URLs belong to InkPaw.
# External links (e.g. vendor licenses and negative test fixtures) stay unchanged.
LATEST = '/releases/latest/download/'
VERSION = '/releases/download/'
TARGETS = {
    'Info.plist': [LATEST+'appcast.xml'],
    'companion/mac/DesktopUpdates.swift': [VERSION+r'v\(version)/InkPaw-macOS.zip'],
    'companion/mac/Settings.swift': ['/issues/new'],
    'companion/win/tauri.conf.json': [LATEST+'latest.json'],
    'companion/win/src/updates.rs': [LATEST+'latest.json', VERSION, '/issues/new'],
    'tools/release_updates.py': [VERSION[:-1]],
    'site/release.js': [LATEST+k for k in ['InkPaw-macOS.dmg','InkPaw-macOS.zip',
        'InkPaw-Windows-x64-setup.exe','InkPaw-Windows-x64.zip','SHA256SUMS']],
    'site/index.html': [LATEST+'InkPaw-macOS.dmg', LATEST+'InkPaw-Windows-x64-setup.exe'],
    'packaging/homebrew/inkpaw.rb': [VERSION+'v#{version}/InkPaw-macOS.zip'],
    'packaging/winget/SeraphWL.InkPaw.yaml.in': [VERSION+'vREPLACE_VERSION/InkPaw-Windows-x64-setup.exe'],
}

def valid(name):
    if (not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9_.-]{1,100}',name)
            or name.split('/')[0].endswith('-') or name.split('/')[1] in ('.','..')):
        raise ValueError('Expected a GitHub owner/repository name')
    return name

def check(files):
    url=plistlib.loads(files['Info.plist'].encode())['InkPawFallbackFeedURL']
    suffix=LATEST+'appcast.xml'
    if not (url.startswith('https://github.com/') and url.endswith(suffix)):
        raise ValueError('Unexpected Sparkle URL')
    name=valid(url[len('https://github.com/'):-len(suffix)])
    for file,parts in TARGETS.items():
        for part in parts:
            if 'https://github.com/'+name+part not in files[file]:
                raise ValueError('Mismatched release URL in '+file+' for '+part)
    return name

def configure(root=ROOT, new=None):
    contents={f:(root/f).read_text(encoding='utf-8') for f in TARGETS}
    old=check(contents)
    if not new or old==new:
        return old
    valid(new)
    pattern=re.compile(r'(https?://github\.com/)'+re.escape(old)+r'(?=/|["\x27\s]|$)')
    updated={f:pattern.sub(lambda m:m[1]+new,body) for f,body in contents.items()}
    if check(updated)!=new:
        raise ValueError('Could not update all release URLs')
    changed=[]
    try:
        for file,text in updated.items():
            path=root/file
            if path.read_text(encoding='utf-8')!=contents[file]:
                raise ValueError('File changed during update: '+file)
            changed.append(file)
            path.write_text(text,encoding='utf-8')
    except Exception:
        for file in changed:
            (root/file).write_text(contents[file],encoding='utf-8')
        raise
    return new

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    target=parser.add_mutually_exclusive_group()
    target.add_argument('--set',metavar='OWNER/REPO',help='use a public distribution repository when rebuilding')
    target.add_argument('--check',action='store_true',help='validate the current target without writing (default)')
    args=parser.parse_args()
    print('GitHub Releases ·',configure(new=args.set))
