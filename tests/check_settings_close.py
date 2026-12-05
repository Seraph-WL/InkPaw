"""Measure real clicks between two disposable native apps on an interactive macOS desktop."""
import argparse
import os
import pathlib
import plistlib
import shutil
import subprocess
import tempfile
import time
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--source-dir", type=pathlib.Path, default=ROOT / "companion/mac")
parser.add_argument("--samples", type=int, default=24)
parser.add_argument("--measure-only", action="store_true", help="collect a baseline against earlier native sources")
parser.add_argument("--busy-ms", type=int, default=0, help="artificial main-thread delay inside willClose, in milliseconds")
args = parser.parse_args()
if args.samples < 3 or not 0 <= args.busy_ms <= 4000:
    parser.error("use at least three samples and a delay between 0 and 4000 ms")
with tempfile.TemporaryDirectory(prefix="inkpaw-close-") as temporary:
    temp = pathlib.Path(temporary)
    identifier = "local.inkpaw.closecheck." + uuid.uuid4().hex
    binaries = {}
    for name in ("host", "receiver"):
        contents = temp / (name + ".app") / "Contents"
        (contents / "MacOS").mkdir(parents=True)
        plist = plistlib.loads((ROOT / "Info.plist").read_bytes())
        plist.update(CFBundleName="InkPaw close test " + name, CFBundleIdentifier=identifier + "." + name)
        (contents / "Info.plist").write_bytes(plistlib.dumps(plist))
        binaries[name] = contents / "MacOS" / plist["CFBundleExecutable"]
        if name == "host":
            shutil.copytree(ROOT / "companion/web", contents / "Resources/web")
    sources = sorted(p for p in args.source_dir.glob("*.swift") if p.name != "main.swift")
    subprocess.run(["xcrun", "swiftc", "-swift-version", "5", "-framework", "Cocoa", "-framework", "WebKit",
                    "-framework", "GameController", *sources, ROOT / "tests/settings_close_latency.swift",
                    "-o", binaries["host"]], check=True)
    os.link(binaries["host"], binaries["receiver"])
    receiver = subprocess.Popen([binaries["receiver"], "receiver", temp])
    try:
        deadline = time.monotonic() + 10
        while not (temp / "receiver").exists() and time.monotonic() < deadline:
            time.sleep(0.02)
        flags = ["--measure-only"] if args.measure_only else []
        subprocess.run([binaries["host"], "measure", temp, str(args.samples), str(args.busy_ms), *flags], check=True, timeout=30 + args.samples * 6)
    finally:
        receiver.terminate()
        receiver.wait(timeout=5)
        for name in binaries:
            subprocess.run(["defaults", "delete", identifier + "." + name],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
