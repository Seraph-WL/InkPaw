"""Check native support without starting an Intel process on Apple silicon."""

import pathlib
import plistlib
import subprocess
import sys


def check(app):
    contents = app / "Contents"
    with (contents / "Info.plist").open("rb") as source:
        info = plistlib.load(source)
    executable = contents / "MacOS" / info["CFBundleExecutable"]
    helper = contents / "MacOS/inkpaw-connect"
    # Scan libraries and plug-ins too, including executables without a suffix.
    magic = {0xFEEDFACE, 0xFEEDFACF, 0xCAFEBABE, 0xCAFEBABF}
    seen = set()
    for path in contents.rglob("*"):
        if not path.is_file():
            continue
        with path.open("rb") as source:
            header = source.read(4)
        if not any(int.from_bytes(header, endian) in magic for endian in ("big", "little")):
            continue
        arches = subprocess.check_output(["/usr/bin/lipo", "-archs", path], text=True).split()
        if "arm64" not in arches or (path in [executable, helper] and "x86_64" not in arches):
            raise SystemExit(f"Incomplete macOS architectures for {path}: {' '.join(arches)}")
        seen.add(path)
        print(path.relative_to(contents), *arches)
    if executable not in seen:
        raise SystemExit(f"Missing Mach-O executable {executable}")


if __name__ == "__main__":
    check(pathlib.Path(sys.argv[1]))
