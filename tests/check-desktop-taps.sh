#!/bin/zsh
# Compile a disposable responder test. No application bundle, global input
# monitors, system event injection, user preferences or visible test windows.
set -eu
cd "$(dirname "$0")/.."
tmpdir=$(mktemp -d "${TMPDIR:-/tmp}/inkpaw-gestures.XXXXXXXX")
trap 'rm -r "$tmpdir"' EXIT
sources=(companion/mac/*.swift)
cp -R companion/web "$tmpdir/web"
swiftc -swift-version 5 -framework Cocoa -framework WebKit -framework GameController \
    ${sources:#*/main.swift} tests/mouse-feedback-native.swift -o "$tmpdir/gestures"
"$tmpdir/gestures" --gestures-only
