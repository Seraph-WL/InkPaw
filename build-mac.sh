#!/bin/sh
set -eu
cd "$(dirname "$0")"
package=$(python3 tools/package-name.py)
case "$#:${1:-}" in
  0:) target_dir=build/package ;;
  1:--preview) target_dir=build/review ;;
  *) echo "Usage: $0 [--preview]" >&2; exit 2 ;;
esac
mkdir -p "$target_dir"
stage=$(mktemp -d "$target_dir/.build-XXXXXX")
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
mkdir -p "$app/Contents/Resources/inkpaw-mcp"
cp packages/inkpaw-mcp/cli.js packages/inkpaw-mcp/package.json "$app/Contents/Resources/inkpaw-mcp/"
./tools/sign-mac.sh "$app"
if [ "$target_dir" = build/package ]; then
  mkdir -p "$(dirname "$package")"
  ditto -c -k --sequesterRsrc --keepParent "$app" "$stage/macOS.zip"
fi
target="$target_dir/墨爪键盘猫.app"
if [ -d "$target" ]; then mv "$target" "$stage/previous.app"; fi
if ! mv "$app" "$target"; then
  if [ -d "$stage/previous.app" ]; then mv "$stage/previous.app" "$target"; fi
  exit 1
fi
if [ -f "$stage/macOS.zip" ]; then mv "$stage/macOS.zip" "$package-macOS.zip"; fi
