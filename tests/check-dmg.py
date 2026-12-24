"""Check the shipping disk image without opening Finder or installing the app."""
import argparse
import hashlib
import os
from pathlib import Path
import plistlib
import runpy
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
builder = runpy.run_path(str(ROOT / "tools/build-dmg.py"))


def manifest(app):
    files = {}
    for path in app.rglob("*"):
        name = str(path.relative_to(app))
        if path.is_symlink():
            files[name] = ("link", os.readlink(path))
        elif path.is_file():
            files[name] = ("file", hashlib.sha256(path.read_bytes()).digest())
    return files


def check(app, image):
    store, alias_type = builder["finder_tools"]()
    subprocess.run(["hdiutil", "verify", "-quiet", image], check=True)
    info = plistlib.loads(subprocess.check_output(["hdiutil", "imageinfo", "-plist", image]))
    assert info["Format"] == "UDZO" and info["Properties"]["Checksummed"]
    with tempfile.TemporaryDirectory(prefix="inkpaw-dmg-") as work, \
            builder["mounted"](image, work, readonly=True) as volume:
        assert os.statvfs(volume).f_flag & os.ST_RDONLY
        assert {p.name for p in volume.iterdir() if not p.name.startswith(".")} == {app.name, "Applications"}
        assert os.readlink(volume / "Applications") == "/Applications"
        bundle = volume / app.name
        assert bundle.is_dir() and not bundle.is_symlink()
        assert manifest(bundle) == manifest(app)
        subprocess.run(["codesign", "--verify", "--strict", "--deep", "--all-architectures", bundle], check=True)
        assert (volume / ".VolumeIcon.icns").read_bytes() == (app / "Contents/Resources/InkPaw.icns").read_bytes()
        assert "C" in subprocess.check_output(["GetFileInfo", "-a", volume], text=True)
        with store.open(str(volume / ".DS_Store"), "r") as entries:
            root = entries["."]
            assert root["icvl"] == (b"type", b"icnv")
            window = root["bwsp"]
            assert window["WindowBounds"] == "{{200, 180}, {620, 400}}"
            assert not any(window[k] for k in ("ShowSidebar", "ShowToolbar", "ShowPathbar", "ShowStatusBar"))
            view = root["icvp"]
            assert view["backgroundType"] == 2 and view["arrangeBy"] == "none"
            assert all(view["backgroundColor"+key] == 1.0 for key in ("Red","Green","Blue"))
            assert view["iconSize"] == 96 and view["labelOnBottom"] and not view["showItemInfo"]
            assert entries[app.name]["Iloc"] == (139, 180)
            assert entries["Applications"]["Iloc"] == (481, 180)
            alias = alias_type.from_bytes(view["backgroundImageAlias"])
            assert alias.volume.name == "InkPaw" and alias.volume.posix_path == "/Volumes/InkPaw"
            background = volume / ".background.tiff"
            assert alias.target.posix_path == "/" + background.name
            assert alias.target.cnid == background.stat().st_ino
            data = subprocess.check_output(["tiffutil", "-info", background], stderr=subprocess.STDOUT, text=True)
            for width, height in [(620, 380), (1240, 760)]:
                assert f"Image Width: {width} Image Length: {height}" in data
            assert "Resolution: 144, 144" in data
    print("PASS read-only macOS DMG, signature, bundle, Applications link, Finder layout and Retina artwork")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", required=True, type=Path)
    parser.add_argument("--dmg", required=True, type=Path)
    args = parser.parse_args()
    check(args.app.resolve(), args.dmg.resolve())
