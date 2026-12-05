#!/bin/sh
set -eu
cd "$(dirname "$0")"
package=$(python3 tools/package-name.py)
mkdir -p build/package "$(dirname "$package")"
stage=$(mktemp -d build/package/.build-XXXXXX)
trap 'rm -rf "$stage"' EXIT
app="$stage/墨爪键盘猫.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/web" build/arch
for arch in arm64 x86_64; do
  xcrun swiftc -O -swift-version 5 -target "$arch-apple-macosx13.0" -framework Cocoa -framework WebKit -framework GameController companion/mac/*.swift -o "build/arch/InkPaw-$arch"
done
lipo -create build/arch/InkPaw-arm64 build/arch/InkPaw-x86_64 -output "$app/Contents/MacOS/InkPaw"
cp Info.plist "$app/Contents/"
cp assets/InkPaw.icns companion/NOTICE.txt "$app/Contents/Resources/"
cp -R companion/web/* "$app/Contents/Resources/web/"
./tools/sign-mac.sh "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" "$stage/macOS.zip"
target="build/package/墨爪键盘猫.app"
if [ -d "$target" ]; then mv "$target" "$stage/previous.app"; fi
if ! mv "$app" "$target"; then
  if [ -d "$stage/previous.app" ]; then mv "$stage/previous.app" "$target"; fi
  exit 1
fi
mv "$stage/macOS.zip" "$package-macOS.zip"
