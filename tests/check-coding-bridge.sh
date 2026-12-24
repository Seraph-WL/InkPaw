#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
helper=${1:-"$PWD/build/package/墨爪键盘猫.app/Contents/MacOS/inkpaw-connect"}
dir=$(mktemp -d "${TMPDIR:-/tmp}/inkpaw-bridge.XXXXXXXX")
trap 'rm -rf "$dir"' EXIT
codesign --verify --strict --all-architectures "$helper"
xcrun swiftc -swift-version 5 companion/mac/OBS.swift companion/mac/MacInstallLocation.swift \
    companion/mac/CodingBridge.swift tests/coding-bridge.swift -o "$dir/probe"
"$dir/probe" "$helper"
