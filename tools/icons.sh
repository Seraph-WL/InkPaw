#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/InkPaw.iconset
# Use the undistorted face from the full character drawing at every icon size.
source_image=build/inkpaw-icon-master.png
swift - <<'SWIFT'
import AppKit
import CoreGraphics
let input = URL(fileURLWithPath: "companion/web/pet-art/inkpaw.png")
guard let bitmap = NSBitmapImageRep(data: try Data(contentsOf: input)), let img = bitmap.cgImage else {exit(1)}
let size = 1024
let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: size * 4,
    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.translateBy(x: 0, y: CGFloat(size))
ctx.scaleBy(x: 1, y: -1)
// Coordinates are measured on the 345 × 460 reference, from the top-left.
let scale = CGFloat(size) / 212
ctx.scaleBy(x: scale, y: scale)
ctx.translateBy(x: -53, y: 12)
let mask = CGMutablePath()
mask.move(to: CGPoint(x: 48, y: 0))
mask.addLine(to: CGPoint(x: 265, y: 0))
mask.addLine(to: CGPoint(x: 265, y: 133))
mask.addQuadCurve(to: CGPoint(x: 227, y: 157), control: CGPoint(x: 249, y: 154))
mask.addQuadCurve(to: CGPoint(x: 159, y: 174), control: CGPoint(x: 202, y: 174))
mask.addQuadCurve(to: CGPoint(x: 89, y: 157), control: CGPoint(x: 119, y: 174))
mask.addQuadCurve(to: CGPoint(x: 48, y: 137), control: CGPoint(x: 71, y: 148))
mask.closeSubpath()
ctx.addPath(mask); ctx.clip()
ctx.translateBy(x: 0, y: 460); ctx.scaleBy(x: 1, y: -1)
ctx.interpolationQuality = .high
ctx.draw(img, in: CGRect(x: 0, y: 0, width: 345, height: 460))
let out = NSBitmapImageRep(cgImage: ctx.makeImage()!)
try out.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "build/inkpaw-icon-master.png"))
SWIFT
for n in 16 32 128 256 512; do
    sips -z "$n" "$n" "$source_image" --out "build/InkPaw.iconset/icon_${n}x${n}.png" >/dev/null
    double=$((n*2))
    sips -z "$double" "$double" "$source_image" --out "build/InkPaw.iconset/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns build/InkPaw.iconset -o assets/InkPaw.icns
python3 - <<'PY'
from pathlib import Path
import struct
sizes=(16,32,64,128,256)
paths=['16x16','32x32','32x32@2x','128x128','256x256']
imgs=[Path(f'build/InkPaw.iconset/icon_{x}.png').read_bytes() for x in paths]
header=struct.pack('<HHH',0,1,len(imgs)); offset=6+16*len(imgs)
for n,img in zip(sizes,imgs):
    header+=struct.pack('<BBBBHHII',n%256,n%256,0,0,1,32,len(img),offset)
    offset+=len(img)
Path('assets/InkPaw.ico').write_bytes(header+b''.join(imgs))
PY
cp assets/InkPaw.ico companion/win/icons/icon.ico
cp build/InkPaw.iconset/icon_256x256.png companion/win/icons/icon.png
cp build/InkPaw.iconset/icon_32x32@2x.png companion/win/icons/tray.png
