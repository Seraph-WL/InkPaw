#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/InkPaw.iconset
# Keep inline miniatures and the favicon in lockstep with the checked-in master.
python3 - <<'SYNC'
from pathlib import Path
import re
import xml.etree.ElementTree as ET
source=Path('assets/inkpaw-icon-master.svg').read_bytes()
root=ET.fromstring(source)
assert root.get('viewBox')=='0 0 512 512'
inner=source.decode().split('>',1)[1].rsplit('</svg>',1)[0].strip()
for file,symbol in [('site/index.html','i-brand'),('companion/web/settings.html','i-brand-inkpaw')]:
    p=Path(file)
    pattern=rf'<symbol id="{symbol}"[^>]*>.*?</symbol>'
    logo=f'<symbol id="{symbol}" viewBox="{root.get("viewBox")}" stroke="none">\n    {inner}\n    </symbol>'
    text,n=re.subn(pattern,lambda _:logo,p.read_text(),flags=re.S)
    assert n==1
    p.write_text(text)
Path('site/favicon.svg').write_bytes(source)
SYNC
xcrun swiftc -parse-as-library tools/build-app-icons.swift -o build/build-app-icons
build/build-app-icons
iconutil -c icns build/InkPaw.iconset -o assets/InkPaw.icns
python3 - <<'PY'
from pathlib import Path
import struct
sizes=(16,24,32,48,64,128,256)
imgs=[Path(f'build/inkpaw-{x}.png').read_bytes() for x in sizes]
header=struct.pack('<HHH',0,1,len(imgs)); offset=6+16*len(imgs)
for n,img in zip(sizes,imgs):
    header+=struct.pack('<BBBBHHII',n%256,n%256,0,0,1,32,len(img),offset)
    offset+=len(img)
Path('assets/InkPaw.ico').write_bytes(header+b''.join(imgs))
PY
cp assets/InkPaw.ico companion/win/icons/icon.ico
cp build/inkpaw-512.png companion/win/icons/icon.png
cp build/inkpaw-32.png companion/win/icons/tray.png
cp build/inkpaw-128.png companion/web/update-icon.png
cp build/InkPaw.iconset/icon_512x512@2x.png assets/inkpaw-icon-master.png
xcrun swift companion/win/installer-art/render.swift
