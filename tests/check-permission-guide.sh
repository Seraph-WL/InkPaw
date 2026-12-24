#!/bin/zsh
# Disposable bundle, simulated permission state, no global events or OS actions.
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d "${TMPDIR:-/tmp}/inkpaw-permission.XXXXXXXX")
trap 'rm -r "$temp"' EXIT
contents="$temp/墨爪测试.app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
cp Info.plist "$contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier local.inkpaw.permission.$(uuidgen)" "$contents/Info.plist"
cp assets/InkPaw.icns "$contents/Resources/"
cp -R companion/web "$contents/Resources/web"
sources=(companion/mac/*.swift)
swiftc -swift-version 5 -framework Cocoa -framework WebKit -framework GameController \
  ${sources:#*/main.swift} tests/input-permission-guide.swift -o "$contents/MacOS/InkPaw"
codesign --force --sign - "$temp/墨爪测试.app"
swiftc companion/mac/MacInstallLocation.swift tests/installation-copy.swift -o "$temp/check-copy"
"$temp/check-copy" "$temp/墨爪测试.app"
"$contents/MacOS/InkPaw"
