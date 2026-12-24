"""Bundle the Windows installer from the unmodified portable build, not vice versa."""
from pathlib import Path
from release_updates import verify_nsis
import base64
import json
import os
import shutil
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WIN = ROOT / "companion/win"
KEYS = Path.home() / "Library/Application Support/InkPawBuild/updates"
TARGET = "x86_64-pc-windows-gnu"


def setup():
    version = json.loads((WIN / "package.json").read_text())["version"]
    base = ROOT / subprocess.check_output(["python3", "tools/package-name.py"], cwd=ROOT, text=True).strip()
    installer = Path(str(base) + "-Windows-x64-setup.exe")
    cli = WIN / "node_modules/.bin/tauri"
    if not cli.exists():
        cli = shutil.which("tauri")
    if not cli:
        raise SystemExit("Install the locked Tauri CLI with npm ci in companion/win")
    # The CLI writes the NSIS bundle type *into* the executable. Never patch
    # cargo's cached output or leave that marker inside the portable zip.
    target = ROOT / "build/installer"
    dist = target / TARGET / "release"
    dist.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(str(base) + "-Windows-x64.zip") as portable:
        source = portable.read("InkPaw.exe")
        if b"__TAURI_BUNDLE_TYPE_VAR_UNK" not in source:
            raise SystemExit("The portable executable was already patched. Rebuild with a fresh cargo target.")
        (dist / "InkPaw.exe").write_bytes(source)
        (dist / "WebView2Loader.dll").write_bytes(portable.read("WebView2Loader.dll"))
    environment = {**os.environ, "CARGO_TARGET_DIR": str(target)}
    if not environment.get("TAURI_SIGNING_PRIVATE_KEY"):
        key = KEYS / "tauri.key"
        if not key.is_file():
            raise SystemExit("Set TAURI_SIGNING_PRIVATE_KEY before creating an update installer")
        environment["TAURI_SIGNING_PRIVATE_KEY"] = str(key)
        if (KEYS / "tauri.pass").is_file():
            environment["TAURI_SIGNING_PRIVATE_KEY_PASSWORD"] = (KEYS / "tauri.pass").read_text().strip()
    # The helper comes from this exact portable payload, not a stale staging build.
    with zipfile.ZipFile(str(base) + "-Windows-x64.zip") as portable:
        (dist / "inkpaw-connect.exe").write_bytes(portable.read("inkpaw-connect.exe"))
    config = {"bundle":{"useLocalToolsDir":True, "resources":{
        "../../"+(dist / "inkpaw-connect.exe").relative_to(ROOT).as_posix():"inkpaw-connect.exe"}}}
    subprocess.run([cli, "bundle", "--target", TARGET, "--ci", "--config", json.dumps(config)],
                   cwd=WIN, env=environment, check=True)
    exe = dist / "bundle/nsis" / f"InkPaw_{version}_x64-setup.exe"
    # The CLI restores dist/InkPaw.exe on success. Check the actual payload,
    # not the restored working file. These artifacts have no Windows signing
    # step on macOS, so the only binary difference is Tauri's bundle marker.
    archiver = os.environ.get("SEVENZIP") or shutil.which("7zz") or shutil.which("7z")
    if not archiver:
        raise SystemExit("Install 7-Zip (7zz or 7z) to verify the NSIS payload")
    with zipfile.ZipFile(str(base) + "-Windows-x64.zip") as portable:
        for entry in portable.namelist():
            expected = portable.read(entry)
            if entry == "InkPaw.exe":
                expected = expected.replace(b"__TAURI_BUNDLE_TYPE_VAR_UNK", b"__TAURI_BUNDLE_TYPE_VAR_NSS")
            actual = subprocess.check_output([archiver, "x", "-so", exe, entry])
            if expected != actual:
                raise SystemExit(f"Incorrect or missing NSIS payload file: {entry}")
    signature = exe.with_suffix(".exe.sig")
    signed = base64.b64decode(signature.read_text().strip(), validate=True).decode()
    if f"\tversion:{version}\n" not in signed:
        raise SystemExit("NSIS updater signature did not bind the matching version")
    verify_nsis(exe)
    shutil.copyfile(exe, installer)
    shutil.copyfile(signature, installer.with_suffix(".exe.sig"))
    print(installer)


if __name__ == "__main__":
    setup()
