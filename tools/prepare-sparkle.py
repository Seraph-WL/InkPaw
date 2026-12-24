"""Fetch the pinned official Sparkle SDK once, outside packaged web assets."""
from pathlib import Path
import hashlib
import os
import shutil
import subprocess
import tempfile

VERSION = "2.11.0"
SHA256 = "34940e60a4f8a0b1c3bcbb8a6ecc15a0708b55d0b667e9a3bfc732df354bb89e"
FILE = f"Sparkle-{VERSION}.tar.xz"
URL = f"https://github.com/sparkle-project/Sparkle/releases/download/{VERSION}/{FILE}"


def prepare():
    cache = Path(__file__).resolve().parents[1] / "build/dependencies"
    cache.mkdir(parents=True, exist_ok=True)
    archive = cache / FILE
    sdk = cache / f"sparkle-{VERSION}"
    with tempfile.TemporaryDirectory(dir=cache) as staging:
        work = Path(staging)
        source = archive if archive.exists() else work / FILE
        if not source.exists():
            subprocess.run(["curl", "-fsSL", "--retry", "3", "--max-time", "600",
                            "--proto", "=https", "--proto-redir", "=https",
                            "-o", source, URL], check=True)
        if hashlib.sha256(source.read_bytes()).hexdigest() != SHA256:
            raise SystemExit(f"Unexpected SHA-256 for {source}")
        if source != archive:
            os.replace(source, archive)
        # Always use a fresh extraction of the verified archive, even offline.
        subprocess.run(["tar", "-xJf", archive, "-C", work], check=True)
        subprocess.run(["codesign", "--verify", "--deep", "--strict", "--all-architectures",
                        work / "Sparkle.framework"], check=True)
        if sdk.exists():
            if sdk.is_symlink() or sdk.parent != cache:
                raise SystemExit("Invalid Sparkle cache")
            shutil.rmtree(sdk)
        ready = work / "sdk"
        ready.mkdir()
        for filename in ("bin", "LICENSE", "Sparkle.framework"):
            os.replace(work / filename, ready / filename)
        os.replace(ready, sdk)
    return sdk


if __name__ == "__main__":
    print(prepare())
