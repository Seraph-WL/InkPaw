"""Check both hosts' version metadata and name the local package for this build."""
import json
from pathlib import Path
import plistlib

win = Path("companion/win")
version = json.loads((win / "package.json").read_text())["version"]
lock = json.loads((win / "package-lock.json").read_text())
mac = plistlib.loads(Path("Info.plist").read_bytes())
base, _, prerelease = version.partition("-")
if (mac["CFBundleShortVersionString"] != base or mac["InkPawDisplayVersion"] != version
        or lock["version"] != version or lock["packages"][""]["version"] != version):
    raise SystemExit("Mac 和 Windows 的版本不一致，请检查 Info.plist 和 package*.json")
if prerelease.startswith("dev.") and prerelease != "dev." + mac["CFBundleVersion"]:
    raise SystemExit("开发版构建编号与 CFBundleVersion 不一致")
print(Path("build/development/墨爪-开发版") if prerelease else Path("release") / ("墨爪-" + version))
