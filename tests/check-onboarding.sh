#!/bin/zsh
# Run the actual desktop page without installing event taps or requesting access.
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d "${TMPDIR:-/tmp}/inkpaw-welcome.XXXXXXXX")
trap 'rm -r "$temp"' EXIT
sources=(companion/mac/*.swift)
ln -s "$PWD/companion/web" "$temp/web"
swiftc -swift-version 5 -framework Cocoa -framework WebKit -framework GameController \
    ${sources:#*/main.swift} tests/onboarding-native.swift -o "$temp/first-run"
"$temp/first-run"
