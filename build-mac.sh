#!/bin/sh
set -eu
cd "$(dirname "$0")"
python3 tools/i18n.py check --desktop-only
package=$(python3 tools/package-name.py)
case "$#:${1:-}" in
  0:) target_dir=build/package; launch_flag=INKPAW_DISTRIBUTION ;;
  1:--preview) target_dir=build/review; launch_flag=INKPAW_PREVIEW ;;
  *) echo "Usage: $0 [--preview]" >&2; exit 2 ;;
esac
mkdir -p "$target_dir"
stage=$(mktemp -d "$target_dir/.build-XXXXXX")
trap 'rm -rf "$stage"' EXIT
app="$stage/墨爪键盘猫.app"
sdk=$(python3 tools/prepare-sparkle.py)
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/web" "$app/Contents/Frameworks" build/arch
ditto "$sdk/Sparkle.framework" "$app/Contents/Frameworks/Sparkle.framework"
cp "$sdk/LICENSE" "$app/Contents/Resources/Sparkle-LICENSE.txt"
# One self-contained status receiver for every supported coding tool.
export CARGO_TARGET_DIR="$PWD/build/cargo"
for target in aarch64-apple-darwin x86_64-apple-darwin; do
  MACOSX_DEPLOYMENT_TARGET=13.0 cargo build --manifest-path packages/inkpaw-connect/Cargo.toml --locked --release --target "$target"
done
lipo -create "$CARGO_TARGET_DIR/aarch64-apple-darwin/release/inkpaw-connect" \
  "$CARGO_TARGET_DIR/x86_64-apple-darwin/release/inkpaw-connect" -output "$app/Contents/MacOS/inkpaw-connect"
for arch in arm64 x86_64; do
  xcrun swiftc -O -swift-version 5 -target "$arch-apple-macosx13.0" -framework Cocoa -framework WebKit -framework GameController \
    -F "$sdk" -framework Sparkle -Xlinker -rpath -Xlinker '@executable_path/../Frameworks' \
    -D INKPAW_UPDATES -D "$launch_flag" companion/mac/*.swift -o "build/arch/InkPaw-$arch"
done
lipo -create build/arch/InkPaw-arm64 build/arch/InkPaw-x86_64 -output "$app/Contents/MacOS/InkPaw"
cp Info.plist "$app/Contents/"
cp assets/InkPaw.icns companion/NOTICE.txt "$app/Contents/Resources/"
# Only the root PNGs are modeling references. Keep figures/*.coat.png and portraits.
rsync -a --exclude='/pet-art/*.png' companion/web/ "$app/Contents/Resources/web/"
mkdir -p "$app/Contents/Resources/inkpaw-mcp"
cp packages/inkpaw-mcp/cli.js packages/inkpaw-mcp/package.json "$app/Contents/Resources/inkpaw-mcp/"
python3 tools/check-mac-architectures.py "$app"
./tools/sign-mac.sh "$app"
if [ "$target_dir" = build/package ]; then
  mkdir -p "$(dirname "$package")"
  ditto -c -k --sequesterRsrc --keepParent "$app" "$stage/macOS.zip"
  python3 tools/build-dmg.py --app "$app" --output "$stage/macOS.dmg"
fi
target="$target_dir/墨爪键盘猫.app"
if [ -d "$target" ]; then mv "$target" "$stage/previous.app"; fi
if ! mv "$app" "$target"; then
  if [ -d "$stage/previous.app" ]; then mv "$stage/previous.app" "$target"; fi
  exit 1
fi
if [ -f "$stage/macOS.zip" ]; then
  mv "$stage/macOS.zip" "$package-macOS.zip"
  mv "$stage/macOS.dmg" "$package-macOS.dmg"
fi
