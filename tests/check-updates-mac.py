"""Exercise signed Sparkle updates with two independent, disposable Mac apps."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from release_updates import MAC, make_appcast

def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


class Endpoint(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.server.requests.append(self.path)
        if (self.server.current == 'missing' or
            (self.server.current == 'no-archive' and self.path.endswith('.zip')) or
            (self.server.current == 'retry-feed' and self.path == '/appcast.xml') or
            (self.server.current in ('retry-package','changed-build','disable-on-retry') and self.path == '/' + MAC)):
            self.send_error(404)
        else:
            try:
                super().do_GET()
            except (BrokenPipeError, ConnectionResetError):
                if self.server.current != 'cancel':
                    raise


def check(tmp, sdk, server):
    bundle = 'local.inkpaw.update-test-' + uuid.uuid4().hex
    exe = tmp/'probe'
    run('xcrun', 'swiftc', '-swift-version', '5', '-D', 'INKPAW_UPDATES', '-D', 'INKPAW_UPDATE_TESTS',
        '-F', sdk, '-framework', 'Cocoa', '-framework', 'Sparkle', '-Xlinker', '-rpath',
        '-Xlinker', '@executable_path/../Frameworks', '-Xlinker', '-rpath', '-Xlinker', sdk,
        ROOT/'companion/mac/DesktopUpdates.swift', ROOT/'tests/update-driver.swift', '-o', exe)
    key = tmp/'test.key'
    public = subprocess.check_output([exe, '--make-test-key', key], text=True).strip()
    prefix = 'http://127.0.0.1:' + str(server.server_port)
    info = plistlib.loads((ROOT/'Info.plist').read_bytes())
    info.update(CFBundleIdentifier=bundle, CFBundleDisplayName='InkPaw Update Test', CFBundleName='InkPaw Update Test',
                SUPublicEDKey=public, SUFeedURL=prefix+'/appcast.xml', CFBundleVersion='56',
                InkPawFallbackFeedURL=prefix+'/backup/appcast.xml',
                CFBundleShortVersionString='0.9.0', InkPawDisplayVersion='0.9.0-dev.56',
                NSAppTransportSecurity={'NSAllowsLocalNetworking': True})
    assert info['SURequireSignedFeed'] and info['SUVerifyUpdateBeforeExtraction'] and info['SURequireFeedBundleIdentifier']
    name = 'InkPaw Update Test.app'
    def app(path, props):
        content = path/name/'Contents'
        (content/'MacOS').mkdir(parents=True)
        shutil.copy2(exe, content/'MacOS/InkPaw')
        run('ditto', sdk/'Sparkle.framework', content/'Frameworks/Sparkle.framework')
        (content/'Info.plist').write_bytes(plistlib.dumps(props))
        run('codesign', '--force', '-s', '-', path/name)
        return content/'MacOS/InkPaw'
    target = dict(info, CFBundleVersion='57', CFBundleShortVersionString='1.0.0', InkPawDisplayVersion='1.0.0')
    app(tmp/'new', target)
    site = tmp/'served'
    site.mkdir()
    backup = site/'backup'
    backup.mkdir()
    archive, feed = site/MAC, site/'appcast.xml'
    run('ditto','-c','-k','--keepParent',tmp/'new'/name, archive)
    verified = archive.read_bytes()
    current = app(tmp/'sandbox', info)
    try:
        for test, expected in [('missing','unpublished'), ('current','current'),('no-archive','offline'),
                               ('bad-feed','invalid'), ('other-app','invalid'),
                               ('bad-archive','invalid'), ('cancel','cancelled'), ('skip','skipped'),
                               ('skipped','skipped'), ('manualSkipped','skipped'), ('version-reset','invalid'), ('close-check','dismissed'), ('changed-build','invalid'), ('disable-on-retry','cancelled'),
                               ('retry-feed','ready'), ('retry-package','ready'), ('install','ready'), ('quit','ready')]:
            if test == 'version-reset':
                current = app(tmp/test, dict(info, CFBundleVersion='63', CFBundleShortVersionString='1.0.4', InkPawDisplayVersion='1.0.4'))
            elif test == 'quit' or test.startswith('retry-'):
                current = app(tmp/test, info)
            else:
                current = tmp/'sandbox'/name/'Contents/MacOS/InkPaw'
            server.current = test
            server.requests = []
            archive.write_bytes(verified)
            manifest = info if test == 'current' else target
            if test == 'version-reset':
                manifest = dict(target, CFBundleVersion='64')
            if test == 'other-app':
                manifest = dict(target, CFBundleIdentifier='local.inkpaw.other-app')
            make_appcast(sdk, site, manifest, key, prefix, '## Test\n- **Safe** & signed')
            shutil.copyfile(archive, backup/MAC)
            fallback = dict(manifest, CFBundleVersion='58') if test == 'changed-build' else manifest
            make_appcast(sdk, backup, fallback, key, prefix+'/backup', '## Test\n- **Safe** & signed')
            if test == 'bad-feed':
                feed.write_bytes(feed.read_bytes().replace(b'InkPaw 1.0.0', b'InkPaw 1.0.2'))
            if test == 'bad-archive':
                archive.write_bytes(verified[:30]+bytes([verified[30]^1])+verified[31:])
            cmd = test if test in ('install','cancel','quit','skip','skipped','manualSkipped','disable-on-retry','close-check') else 'manual'
            result = subprocess.run([current,cmd], cwd=tmp, text=True, capture_output=True, timeout=60)
            states = result.stdout.splitlines()
            print(test, states, server.requests,flush=True)
            if result.returncode or expected not in states or server.requests.count('/appcast.xml') != 1:
                raise AssertionError((test, result.returncode, result.stderr[-1800:]))
            assert server.requests[0] == '/appcast.xml'
            assert server.requests.count('/backup/appcast.xml') == int(test in ('missing','no-archive','retry-feed','retry-package','changed-build','disable-on-retry'))
            if test in ('changed-build','disable-on-retry'):
                assert '/backup/' + MAC not in server.requests
            if test.startswith('retry-'):
                assert server.requests[-1] == '/backup/' + MAC
                assert states.count('available') == 1
            if expected == 'skipped':
                assert ('available' in states) == (test != 'skipped')
            if test in ('missing','bad-feed','other-app','current','version-reset','close-check') or expected == 'skipped':
                assert not any(s.endswith('.zip') for s in server.requests)
            if test == 'quit':
                assert states.index('downloading') < states.index('ready')
                assert 'installing' not in states
                plist = current.parents[1]/'Info.plist'
                for _ in range(120):
                    if plist.exists() and plistlib.loads(plist.read_bytes())['CFBundleVersion']=='57':
                        break
                    time.sleep(.25)
                assert plistlib.loads(plist.read_bytes())['CFBundleVersion']=='57'
                assert not (tmp/'quit/relaunched').exists()
                run('codesign','--verify','--deep','--strict',current.parents[2])
                print('PASS automatic install on quit without a forced relaunch')
            elif test != 'install':
                assert ('ready' in states) == test.startswith('retry-')
                assert 'installing' not in states
                assert plistlib.loads((current.parents[1]/'Info.plist').read_bytes())['CFBundleVersion']==('63' if test == 'version-reset' else '56')
            else:
                assert states.index('downloading') < states.index('ready') < states.index('installing')
                for _ in range(120):
                    if (tmp/'sandbox/relaunched').exists():
                        break
                    time.sleep(.25)
                assert (tmp/'sandbox/relaunched').read_text()=='installed'
                assert plistlib.loads((current.parents[1]/'Info.plist').read_bytes())['CFBundleVersion']=='57'
                run('codesign','--verify','--deep','--strict',current.parents[2])
                print('PASS validated install, replacement, relaunch and code signature')
    finally:
        subprocess.run(['defaults','delete',bundle],capture_output=True)


if __name__=='__main__':
    os.umask(0o077)
    sdk=Path(subprocess.check_output(['python3',ROOT/'tools/prepare-sparkle.py'],text=True).strip())
    with tempfile.TemporaryDirectory(prefix='inkpaw-test-') as work:
        path=Path(work)
        with ThreadingHTTPServer(('127.0.0.1',0), lambda *a: Endpoint(*a,directory=path/'served')) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                check(path,sdk,server)
            finally:
                server.shutdown()
