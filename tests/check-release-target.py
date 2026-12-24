"""Switch to a public binary-only repo and back in a disposable checkout."""
from pathlib import Path
import sys
import tempfile
import shutil

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import release_target as target

with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    for file in target.TARGETS:
        (root/file).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(ROOT/file,root/file)
    name=target.configure(root)
    for bad in ('/x','user/foo?token=a','a/x/p','https://github.com/a/b','org/..','owner/project#ref','o/ok\n'):
        try:target.configure(root,bad)
        except ValueError:pass
        else:raise AssertionError(bad)
    new='ExampleOrg/inkpaw-public-downloads'
    assert target.configure(root,new)==new==target.configure(root)
    assert all('github.com/'+name not in (root/f).read_text() for f in target.TARGETS)
    assert 'https://github.com/other/InkPaw/' in (root/'companion/win/src/updates.rs').read_text()
    assert target.configure(root,name)==name
    for file in target.TARGETS:
        assert (root/file).read_bytes()==(ROOT/file).read_bytes(),file
    native=root/'companion/mac/DesktopUpdates.swift'
    native.write_text(native.read_text().replace(name,new))
    try:target.configure(root,new)
    except ValueError:pass
    else:raise AssertionError('accepted a different updater target')
    assert (root/'Info.plist').read_bytes()==(ROOT/'Info.plist').read_bytes()
    print('PASS · private source / public distribution, feed and artifact allowlists, no network changes')
