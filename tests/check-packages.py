"""Verify the built Mac, Windows and update artifacts. Nothing is installed."""
from pathlib import Path
import json
import os
import plistlib
import shutil
import subprocess
import sys
import tempfile
import zipfile
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tools'))
import release_updates as release


def files(folder):
    return {str(p.relative_to(folder)): release.digest(p) for p in folder.rglob('*') if p.is_file()}


def check(directory):
    base = ROOT/subprocess.check_output(['python3','tools/package-name.py'],cwd=ROOT,text=True).strip()
    info = plistlib.loads((ROOT/'Info.plist').read_bytes())
    version = info['InkPawDisplayVersion']
    sdk = Path(subprocess.check_output(['python3',ROOT/'tools/prepare-sparkle.py'],text=True).strip())
    archive = Path(str(base)+'-macOS.zip')
    with zipfile.ZipFile(archive, metadata_encoding='utf-8') as z:
        assert z.testzip() is None
    subprocess.run(['ditto','-x','-k',archive,directory],check=True)
    app = directory/'墨爪键盘猫.app'
    subprocess.run(['codesign','--verify','--strict','--deep','--all-architectures',app],check=True)
    subprocess.run(['python3',ROOT/'tools/check-mac-architectures.py',app],check=True)
    assert files(app)==files(ROOT/'build/package'/app.name)
    subprocess.run(['python3',ROOT/'tests/check-dmg.py','--app',app,'--dmg',Path(str(base)+'-macOS.dmg')],check=True)
    contents=app/'Contents'
    helper=contents/'MacOS/inkpaw-connect'
    assert os.access(helper,os.X_OK)
    subprocess.run(['codesign','--verify','--strict','--all-architectures',helper],check=True)
    assert plistlib.loads((contents/'Info.plist').read_bytes())==info
    assert info['SURequireSignedFeed'] and info['SUVerifyUpdateBeforeExtraction']
    assert 'Sparkle.framework' in subprocess.check_output(['otool','-L',contents/'MacOS/InkPaw'],text=True)
    assert (contents/'Resources/Sparkle-LICENSE.txt').read_bytes()==(sdk/'LICENSE').read_bytes()
    expected = {k:v for k,v in files(ROOT/'companion/web').items()
                if not (Path(k).parent == Path('pet-art') and k.endswith('.png'))}
    assert expected == files(contents/'Resources/web')
    assert len([k for k in expected if k.endswith('.glb')])==19
    print(f'PASS {version} · Mac archive, code signature and {len(expected)} web resources')
    portable = Path(str(base)+'-Windows-x64.zip')
    stage = ROOT/'build/cargo/x86_64-pc-windows-gnu/release'
    with zipfile.ZipFile(portable) as z:
        assert z.testzip() is None
        binary = z.read('InkPaw.exe')
        assert binary==(stage/'inkpaw.exe').read_bytes()
        assert version.encode() in binary
        assert b'__TAURI_BUNDLE_TYPE_VAR_UNK' in binary
        assert z.read('WebView2Loader.dll')==(stage/'WebView2Loader.dll').read_bytes()
        for name in ['NOTICE.txt','inkpaw-mcp/package.json','inkpaw-mcp/cli.js']:
            assert z.read(name)==(contents/'Resources'/name).read_bytes()
        assert z.read('inkpaw-connect.exe')==(stage/'inkpaw-connect.exe').read_bytes()
        for data in [binary,z.read('WebView2Loader.dll'),z.read('inkpaw-connect.exe')]:
            pe = int.from_bytes(data[60:64],'little')
            assert data[:2]==b'MZ' and data[pe:pe+6]==b'PE\0\0d\x86'
    assert any(expected==files(p) for p in stage.glob('build/inkpaw-*/out/web'))
    print('PASS Windows x64 ZIP, loader, local CLI and shared renderer')
    target = directory/'fixture'
    target.mkdir()
    for name in [release.DMG,release.MAC,release.PORTABLE,release.WINDOWS,release.WINDOWS+'.sig']:
        shutil.copyfile(str(base)+name[len('InkPaw'):],target/name)
    prefix = release.GITHUB+'/v'+version
    key=Path(os.environ.get('INKPAW_SPARKLE_KEY',release.KEYS/'sparkle.key'))
    release.make_appcast(sdk,target,info,key,prefix)
    xml=ElementTree.parse(target/'appcast.xml')
    assert xml.find('./channel/item/enclosure').attrib['url']==prefix+'/'+release.MAC
    release.windows_feed(target,version,prefix)
    win=json.loads((target/'latest.json').read_text())
    assert win['platforms']['windows-x86_64']['url']==prefix+'/'+release.WINDOWS
    release.checksum_list(target)
    assert len((target/'SHA256SUMS').read_text().splitlines())==7
    subprocess.run(['shasum','-a','256','-c','SHA256SUMS'],cwd=target,check=True)
    if '-' in version:
        try:
            release.assemble(directory/'public',key)
        except ValueError as e:
            assert 'stable' in str(e)
        else:
            raise AssertionError('An unreleased development build entered the stable channel')
    print('PASS signed manifest rehearsal, installer verification, no publication')


if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='inkpaw-attachments-') as work:
        check(Path(work))
