#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "$#:${1:-}" in
  0:|1:--setup) ;;
  *) echo "Usage: $0 [--setup]" >&2; exit 2 ;;
esac
python3 tools/i18n.py check --desktop-only
package=$(python3 tools/package-name.py)
mkdir -p build "$(dirname "$package")"
# On a Mac, put the x86_64-w64-mingw32 tools from llvm-mingw on PATH.
target=x86_64-pc-windows-gnu
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER="$PWD/tools/mingw-link.sh"
export CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc
export CXX_x86_64_pc_windows_gnu=x86_64-w64-mingw32-g++
export CARGO_TARGET_DIR="$PWD/build/cargo"
cargo build --manifest-path packages/inkpaw-connect/Cargo.toml --locked --release --target "$target"
# build.rs stages the web assets without pet-art/*.png before Tauri embeds them.
(cd companion/win && cargo build --release --locked --target "$target" --features custom-protocol)
loader=$(find "$CARGO_TARGET_DIR/$target/release/build" -path "*/out/x64/WebView2Loader.dll" -print -quit)
stage=$(mktemp -d "$PWD/build/windows-XXXXXX")
trap 'rm -rf "$stage"' EXIT
archive="$stage/windows.zip"
cp "build/cargo/$target/release/inkpaw.exe" "$stage/InkPaw.exe"
cp "build/cargo/$target/release/inkpaw-connect.exe" "$stage/"
cp "$loader" "$stage/WebView2Loader.dll"
mkdir -p "$stage/inkpaw-mcp"
cp packages/inkpaw-mcp/cli.js packages/inkpaw-mcp/package.json "$stage/inkpaw-mcp/"
(cd "$stage" && zip -q -X "$archive" InkPaw.exe inkpaw-connect.exe WebView2Loader.dll inkpaw-mcp/cli.js inkpaw-mcp/package.json)
zip -q -X -j "$archive" companion/NOTICE.txt companion/web/THREE_LICENSE
mv "$archive" "$package-Windows-x64.zip"
if [ "${1:-}" = "--setup" ]; then
  python3 tools/package-nsis.py
fi
