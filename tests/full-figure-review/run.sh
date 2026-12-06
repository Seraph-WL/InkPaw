#!/bin/bash
# Usage: BPY_PYTHON=... tests/full-figure-review/run.sh model.blend output-directory
set -eu
cd "$(dirname "$0")/../.."
python=${BPY_PYTHON:-build/blender-python/bin/python}
model=${1:?Provide the full-body .blend file}
output=${2:?Provide an output directory}
mkdir -p build/full-figure-review "$output"
work=$(mktemp -d build/full-figure-review/run.XXXXXX)
"$python" tests/full-figure-review/blender_views.py "$model" "$work/views"
"$python" tests/full-figure-review/compare.py companion/web/pet-art/inkpaw.png "$work/views" "$output"
sources=()
for src in companion/mac/*.swift; do [[ "$src" == */main.swift ]] || sources+=("$src"); done
xcrun swiftc -swift-version 5 -parse-as-library -framework Cocoa -framework WebKit -framework GameController "${sources[@]}" tests/full-figure-review/native.swift -o "$work/record"
"$work/record" "$work/frames" companion/web/index.html tests/full-figure-review/drive.js
"$python" tests/full-figure-review/contact_sheet.py "$work/frames" "$output"
