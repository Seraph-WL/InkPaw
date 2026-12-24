"""Package a signed InkPaw app in a read-only, drag-to-Applications disk image."""
import argparse
from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
VOLUME = "InkPaw"
BACKGROUND = ".background.tiff"
HDIUTIL = "/usr/bin/hdiutil"

# Universal wheels compatible with the Python 3.9 in the Xcode command-line
# tools. Use Python's zip importer so no installer or global packages are needed.
WHEELS = {
    "47/bf/b1c10362a0d670ee8ae086d92c3ab795fca2a927e4ff25e7cd15224d3863/ds_store-1.3.1-py3-none-any.whl":
        "fbacbb0bd5193ab3e66e5a47fff63619f15e374ffbec8ae29744251a6c8f05b5",
    "39/a1/4136777ed6a56df83e7c748ad28892f0672cbbcdc3b3d15a57df6ba72443/mac_alias-2.2.2-py3-none-any.whl":
        "504ab8ac546f35bbd75ad014d6ad977c426660aa721f2cd3acf3dc2f664141bd",
}


def finder_tools():
    cache = ROOT / "build/dependencies"
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        for key, digest in WHEELS.items():
            wheel = cache / Path(key).name
            source = wheel if wheel.exists() else Path(tmp) / wheel.name
            if not source.exists():
                subprocess.run(["curl", "-fsSL", "--retry", "3", "--max-time", "120",
                                "--proto", "=https", "--proto-redir", "=https",
                                "-o", source, "https://files.pythonhosted.org/packages/" + key], check=True)
            if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
                raise SystemExit(f"Unexpected SHA-256 for {source}")
            if source != wheel:
                os.replace(source, wheel)
            sys.path.insert(0, str(wheel))
    from ds_store import DSStore
    from mac_alias import Alias
    return DSStore, Alias


@contextmanager
def mounted(image, directory, readonly=False):
    volume = Path(directory).resolve() / VOLUME
    volume.mkdir()
    args = ["-readonly"] if readonly else []
    subprocess.run([HDIUTIL, "attach", "-quiet", "-noautoopen", "-nobrowse",
                    "-mountpoint", volume, *args, image], check=True)
    if not volume.is_mount():
        raise RuntimeError(f"Expected a mounted disk image at {volume}")
    try:
        yield volume
    finally:
        # File services can briefly hold a new volume after the copy finishes.
        for attempt in range(6):
            result = subprocess.run([HDIUTIL, "detach", "-quiet", volume])
            if result.returncode == 0:
                break
            if attempt == 5:
                result.check_returncode()
            time.sleep(1)


def write_layout(volume, app_name, store, alias_type):
    # Keep the HFS file and volume identifiers, but never embed a temporary
    # mount path (which can also contain the build machine's username).
    alias = alias_type.for_file(str(volume / BACKGROUND))
    alias.volume.posix_path = f"/Volumes/{VOLUME}".encode()
    with store.open(str(volume / ".DS_Store"), "w+") as entries:
        root = entries["."]
        root["vSrn"] = ("long", 1)
        root["icvl"] = ("type", b"icnv")
        root["bwsp"] = {
            "WindowBounds": "{{200, 180}, {620, 400}}",
            "ContainerShowSidebar": False, "ShowSidebar": False, "SidebarWidth": 0,
            "ShowStatusBar": False, "ShowToolbar": False, "ShowPathbar": False,
            "ShowTabView": False, "PreviewPaneVisibility": False,
        }
        root["icvp"] = {
            "viewOptionsVersion": 1, "arrangeBy": "none",
            "backgroundType": 2, "backgroundImageAlias": alias.to_bytes(),
            # Finder 27 discards the icon view (including the image) without these fields.
            "backgroundColorRed": 1.0, "backgroundColorGreen": 1.0, "backgroundColorBlue": 1.0,
            "gridOffsetX": 0.0, "gridOffsetY": 0.0, "gridSpacing": 80.0,
            "scrollPositionX": 0.0, "scrollPositionY": 0.0,
            "showIconPreview": False, "showItemInfo": False, "labelOnBottom": True,
            "iconSize": 96.0, "textSize": 14.0,
        }
        entries[app_name]["Iloc"] = (139, 180)
        entries["Applications"]["Iloc"] = (481, 180)


def build(app, output):
    output = output.parent.resolve() / output.name
    if not app.is_dir() or app.suffix != ".app" or output.suffix != ".dmg" or app in output.parents:
        raise SystemExit("Expected an app directory and a separate .dmg destination")
    subprocess.run(["codesign", "--verify", "--deep", "--strict", "--all-architectures", app], check=True)
    store, alias_type = finder_tools()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as directory:
        work = Path(directory)
        editable = work / "writable.dmg"
        final = work / "release.dmg"
        background = work / "artwork.tiff"
        subprocess.run(["xcrun", "swift", ROOT / "tools/dmg-artwork.swift", background], check=True)
        size_kib = int(subprocess.check_output(["du", "-skA", app]).split()[0])
        size_mib = (size_kib + 1023) // 1024 + 24
        subprocess.run([HDIUTIL, "create", "-quiet", "-size", f"{size_mib}m", "-fs", "HFS+",
                        "-layout", "SPUD", "-volname", VOLUME, "-nospotlight", editable], check=True)
        with mounted(editable, work) as volume:
            subprocess.run(["ditto", app, volume / app.name], check=True)
            (volume / "Applications").symlink_to("/Applications")
            shutil.copyfile(background, volume / BACKGROUND)
            shutil.copyfile(app / "Contents/Resources/InkPaw.icns", volume / ".VolumeIcon.icns")
            subprocess.run(["SetFile", "-a", "C", volume], check=True)
            write_layout(volume, app.name, store, alias_type)
        subprocess.run([HDIUTIL, "convert", "-quiet", editable, "-format", "UDZO",
                        "-imagekey", "zlib-level=9", "-o", final], check=True)
        subprocess.run([HDIUTIL, "verify", "-quiet", final], check=True)
        os.replace(final, output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    build(args.app.resolve(), args.output)
