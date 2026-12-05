#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d "${TMPDIR:-/tmp}/inkpaw-display.XXXXXX")
trap 'rm -rf "$temp"' EXIT
contents="$temp/InkPawDisplayCheck.app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
ln -s "$PWD/companion/web" "$contents/Resources/web"
cp Info.plist "$contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier local.inkpaw.displaycheck.$(uuidgen)" "$contents/Info.plist"
sources=(companion/mac/*.swift)
xcrun swiftc -swift-version 5 -framework Cocoa -framework WebKit -framework GameController \
    ${sources:#*/main.swift} tests/remote_display.swift -o "$contents/MacOS/InkPaw"
"$contents/MacOS/InkPaw"
