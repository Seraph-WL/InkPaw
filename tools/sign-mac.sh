#!/bin/sh
set -eu
app=$1
dir="${INKPAW_SIGNING_DIR:-$HOME/Library/Application Support/InkPawBuild}"
signer="${RCODESIGN:-$dir/bin/rcodesign}"
if [ ! -x "$signer" ]; then signer=rcodesign; fi
umask 077
mkdir -p "$dir"
if [ ! -e "$dir/signer.key" ] && [ ! -e "$dir/signer.crt" ]; then
    openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days 3650 \
        -subj '/CN=InkPaw Local Release Signing/' \
        -config tools/signer.cnf -keyout "$dir/signer.key" -out "$dir/signer.crt" 2>/dev/null
fi
fingerprint=$(openssl x509 -in "$dir/signer.crt" -noout -fingerprint -sha1 | cut -d= -f2 | tr -d :)
identifier=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist")
requirement="identifier \"$identifier\" and certificate leaf = H\"$fingerprint\""
csreq -r "=$requirement" -b build/inkpaw.req
"$signer" sign --exclude 'Contents/Frameworks/Sparkle.framework' --timestamp-url none --code-requirements-file build/inkpaw.req \
    --pem-file "$dir/signer.crt" --pem-file "$dir/signer.key" "$app"
codesign --verify --strict --all-architectures -R "=$requirement" "$app"
codesign --verify --strict --deep --all-architectures "$app"
