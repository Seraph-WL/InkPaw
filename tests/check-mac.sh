#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
app=build/native-check/墨爪检测.app
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp tests/mac_companion.swift build/native-check/main.swift
cp Info.plist "$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier local.inkpaw.check' "$app/Contents/Info.plist"
cp -R companion/web "$app/Contents/Resources/"
sources=(companion/mac/*.swift)
swiftc -swift-version 5 -framework Cocoa -framework WebKit -framework GameController ${sources:#*/main.swift} build/native-check/main.swift -o "$app/Contents/MacOS/InkPaw"
"$app/Contents/MacOS/InkPaw"
