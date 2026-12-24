"""Assemble update attachments locally. This command never publishes a release."""
import argparse
import base64
from datetime import datetime, timezone
from email.utils import format_datetime
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import tempfile
from xml.etree import ElementTree
import zipfile

ROOT = Path(__file__).resolve().parents[1]
GITHUB = 'https://github.com/Seraph-WL/InkPaw/releases/download'
DMG = 'InkPaw-macOS.dmg'
MAC = 'InkPaw-macOS.zip'
WINDOWS = 'InkPaw-Windows-x64-setup.exe'
PORTABLE = 'InkPaw-Windows-x64.zip'
KEYS = Path.home() / 'Library/Application Support/InkPawBuild/updates'


def digest(path):
    result = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(chunk)
    return result.hexdigest()


def checksum_list(directory):
    assets = sorted(p for p in directory.iterdir() if p.is_file() and p.name != 'SHA256SUMS')
    (directory / 'SHA256SUMS').write_text(''.join(f'{digest(p)}  {p.name}\n' for p in assets))


def make_appcast(sdk, directory, info, key, prefix, notes="", *, filename=MAC, output=None):
    """Generate a single stable, bundle-bound, signed Sparkle 2.11 feed."""
    version = info['CFBundleShortVersionString']
    archive = directory / MAC
    def sign(*args):
        return subprocess.check_output([sdk / 'bin/sign_update', '--ed-key-file', key, *args], text=True).strip()
    signature = sign('-p', archive)
    sign('--verify', archive, signature)
    subprocess.run(['swift', ROOT / 'tools/verify-sparkle.swift', info['SUPublicEDKey'],
                    signature, archive], check=True)
    rss = ElementTree.Element('rss', {'version': '2.0', 'xmlns:sparkle': 'http://www.andymatuschak.org/xml-namespaces/sparkle'})
    channel = ElementTree.SubElement(rss, 'channel')
    ElementTree.SubElement(channel, 'title').text = 'InkPaw'
    ElementTree.SubElement(channel, 'sparkle:bundleIdentifier').text = info['CFBundleIdentifier']
    item = ElementTree.SubElement(channel, 'item')
    ElementTree.SubElement(item, 'title').text = 'InkPaw ' + version
    if notes:
        ElementTree.SubElement(item, 'description', {'sparkle:descriptionFormat':'plain-text'}).text = notes
    ElementTree.SubElement(item, 'pubDate').text = format_datetime(datetime.now(timezone.utc))
    ElementTree.SubElement(item, 'sparkle:version').text = info['CFBundleVersion']
    ElementTree.SubElement(item, 'sparkle:shortVersionString').text = version
    ElementTree.SubElement(item, 'sparkle:minimumSystemVersion').text = info['LSMinimumSystemVersion']
    ElementTree.SubElement(item, 'enclosure', {
        'url': prefix + '/' + filename, 'type': 'application/octet-stream',
        'length': str(archive.stat().st_size), 'sparkle:edSignature': signature})
    dest = (output or directory) / 'appcast.xml'
    ElementTree.indent(rss)
    ElementTree.ElementTree(rss).write(dest, encoding='utf-8', xml_declaration=True)
    sign('-p', dest)
    sign('--verify', dest)


def verify_nsis(exe):
    # Only the public key and artifact are needed by this test.
    environment = {k: v for k, v in os.environ.items() if not k.startswith('TAURI_SIGNING_PRIVATE_KEY')}
    environment['INKPAW_NSIS'] = str(exe.resolve())
    subprocess.run(['cargo', 'test', '--locked', 'updates::tests::verify_distribution_installer',
                    '--', '--ignored', '--exact'], cwd=ROOT/'companion/win', check=True, env=environment)


def windows_feed(directory, version, prefix, notes=""):
    signature = (directory / (WINDOWS + '.sig')).read_text().strip()
    raw = base64.b64decode(signature, validate=True).decode()
    if not re.search(r'^trusted comment: .*?\bversion:' + re.escape(version) + r'(?:\s|$)', raw, re.M):
        raise ValueError('Missing signed version. Sign the NSIS installer with the Tauri release version.')
    verify_nsis(directory / WINDOWS)
    manifest = {
        'version': version, 'notes': notes,
        'pub_date': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'platforms': {'windows-x86_64': {'signature': signature, 'url': prefix + '/' + WINDOWS}}}
    (directory / 'latest.json').write_text(json.dumps(manifest, indent=2) + '\n')


def site_feeds(sdk, signed, output, info, key, notes):
    # Two independently signed Sparkle feeds reference byte-identical packages.
    # Reuse the already verified Windows package signature and signed version.
    version = info['InkPawDisplayVersion']
    prefix = 'https://inkpaw.wgpstudio.site/downloads'
    output.mkdir()
    make_appcast(sdk, signed, info, key, prefix, notes,
                 filename=f'InkPaw-{version}-mac.zip', output=output)
    win = json.loads((signed/'latest.json').read_text())
    if win['version'] != version or win['notes'] != notes:
        raise ValueError('Inconsistent update metadata')
    win['platforms']['windows-x86_64']['url'] = f'{prefix}/InkPaw-Setup-{version}-x64.exe'
    (output/'latest.json').write_text(json.dumps(win, indent=2) + '\n')
    checksum_list(output)


def assemble(folder, key, notes=""):
    """Only final, version-matched packages are eligible for the public channel."""
    from release_target import configure
    configure()
    info = plistlib.loads((ROOT / 'Info.plist').read_bytes())
    version = info['InkPawDisplayVersion']
    if (not re.fullmatch(r'(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)', version)
            or version != info['CFBundleShortVersionString']):
        raise ValueError('Only a stable x.y.z version can enter the public update channel')
    prefix = GITHUB + '/v' + version
    base = ROOT / subprocess.check_output(['python3', 'tools/package-name.py'], cwd=ROOT, text=True).strip()
    sdk = Path(subprocess.check_output(['python3', ROOT / 'tools/prepare-sparkle.py'], text=True).strip())
    out = folder / ('v' + version)
    if out.exists():
        raise FileExistsError(out)
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        staging = Path(temp) / 'files'
        staging.mkdir()
        for name in [DMG, MAC, WINDOWS, WINDOWS + '.sig', PORTABLE]:
            shutil.copyfile(str(base) + name[len('InkPaw'):], staging / name)
        with zipfile.ZipFile(staging / MAC, metadata_encoding='utf-8') as package:
            actual = plistlib.loads(package.read('墨爪键盘猫.app/Contents/Info.plist'))
            if info != actual or package.testzip() is not None:
                raise ValueError('Mac bundle does not match the current version')
        mac_app = Path(temp) / 'mac'
        subprocess.run(['ditto','-x','-k',staging/MAC,mac_app],check=True)
        subprocess.run(['python3',ROOT/'tests/check-dmg.py','--app',mac_app/'墨爪键盘猫.app','--dmg',staging/DMG],check=True)
        make_appcast(sdk, staging, info, key, prefix, notes)
        windows_feed(staging, version, prefix, notes)
        checksum_list(staging)
        web = Path(temp) / 'updates'
        site_feeds(sdk, staging, web, info, key, notes)
        web.rename(folder / ('site-v' + version))
        staging.rename(out)
    return out


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=ROOT / 'release')
    parser.add_argument('--mac-key', type=Path, default=Path(os.environ.get('INKPAW_SPARKLE_KEY', KEYS / 'sparkle.key')))
    parser.add_argument('--release-notes', type=Path, help='Short in-app Markdown notes shared by both update channels')
    args = parser.parse_args()
    notes = args.release_notes.read_text(encoding='utf-8') if args.release_notes else ''
    if len(notes)>32768:
        parser.error('Release notes exceed 32768 characters')
    print(assemble(args.directory, args.mac_key, notes))
