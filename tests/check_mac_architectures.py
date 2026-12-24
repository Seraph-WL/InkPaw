"""Test the release scan with Mach-O object files. Never launch a translated process."""
from pathlib import Path
import plistlib
import subprocess
import sys
import tempfile
import unittest


SCAN = Path(__file__).resolve().parents[1] / "tools/check-mac-architectures.py"


@unittest.skipUnless(sys.platform == "darwin", "Requires the macOS toolchain")
class ReleaseArchitectures(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.app = Path(folder.name) / "墨爪检测.app"
        self.contents = self.app / "Contents"
        self.main = self.contents / "MacOS/InkPaw"
        self.main.parent.mkdir(parents=True)
        (self.contents / "Info.plist").write_bytes(plistlib.dumps({"CFBundleExecutable": "InkPaw"}))
        subprocess.run(["xcrun", "clang", "-arch", "arm64", "-arch", "x86_64",
                        "-c", "-x", "c", "-", "-o", self.main], input=b"int fixture;", check=True)

    def scan(self):
        return subprocess.run([sys.executable, SCAN, self.app], text=True, capture_output=True)

    def thin(self, arch, destination):
        subprocess.run(["/usr/bin/lipo", self.main, "-thin", arch, "-output", destination], check=True)

    def test_nested_intel_helper(self):
        helper = self.contents / "PlugIns/Preview.bundle/Contents/MacOS/Preview"
        helper.parent.mkdir(parents=True)
        self.thin("arm64", helper)
        result = self.scan()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(str(helper.relative_to(self.contents)), result.stdout)
        self.thin("x86_64", helper)
        result = self.scan()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(f"{helper}: x86_64", result.stderr)

    def test_main_requires_both_architectures(self):
        narrow = self.app.parent / "arm"
        self.thin("arm64", narrow)
        narrow.replace(self.main)
        result = self.scan()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(f"{self.main}: arm64", result.stderr)


if __name__ == "__main__":
    unittest.main()
