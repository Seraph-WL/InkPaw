#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/InkPaw.iconset
source_image=build/inkpaw-icon-master.png
xcrun swiftc companion/mac/StatusPaw.swift tools/build-app-icons.swift -o build/build-app-icons
build/build-app-icons
for n in 16 32 128 256 512; do
    sips -z "$n" "$n" "$source_image" --out "build/InkPaw.iconset/icon_${n}x${n}.png" >/dev/null
    double=$((n*2))
    sips -z "$double" "$double" "$source_image" --out "build/InkPaw.iconset/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns build/InkPaw.iconset -o assets/InkPaw.icns
for n in 16 24 32 48 64 128 256; do
    sips -z "$n" "$n" "$source_image" --out "build/inkpaw-$n.png" >/dev/null
done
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
cp build/InkPaw.iconset/icon_512x512.png companion/win/icons/icon.png
