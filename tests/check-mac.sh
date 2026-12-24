#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
python3 tests/check_mac_architectures.py
app=build/native-check/墨爪检测.app
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
swiftc companion/mac/DesktopSession.swift tests/desktop-session.swift -o build/native-check/session
build/native-check/session
cp tests/mac_companion.swift build/native-check/main.swift
cp Info.plist "$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier local.inkpaw.check' "$app/Contents/Info.plist"
# A previous test app can still contain retired models and script files.
rsync -a --delete companion/web/ "$app/Contents/Resources/web/"
sources=(companion/mac/*.swift)
swiftc -swift-version 5 -framework Cocoa -framework WebKit -framework GameController ${sources:#*/main.swift} build/native-check/main.swift -o "$app/Contents/MacOS/InkPaw"
"$app/Contents/MacOS/InkPaw"
