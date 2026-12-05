"""Run the macOS hosts against another local peer and a local chat-completions stub."""
import http.server
import json
import pathlib
import plistlib
import shutil
import subprocess
import tempfile
import threading
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[1]
requests = []


class Provider(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args): pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        requests.append((self.path, self.headers.get("Authorization"), body))
        if self.path.endswith("/redirect"):
            self.send_response(307)
            self.send_header("Location", "/unexpected")
            self.end_headers()
            return
        data = json.dumps({"choices": [{"message": {"content": "<b>mock reply</b>"}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


with tempfile.TemporaryDirectory(prefix="inkpaw-partners-") as temp, http.server.ThreadingHTTPServer(("127.0.0.1", 0), Provider) as provider:
    threading.Thread(target=provider.serve_forever, daemon=True).start()
    bundle = pathlib.Path(temp) / "PartnerCheck.app/Contents"
    mac = bundle / "MacOS"
    mac.mkdir(parents=True)
    shutil.copytree(ROOT / "companion/web", bundle / "Resources/web")
    plist = plistlib.loads((ROOT / "Info.plist").read_bytes())
    identifier = "local.inkpaw.partners." + uuid.uuid4().hex
    plist["CFBundleIdentifier"] = identifier
    (bundle / "Info.plist").write_bytes(plistlib.dumps(plist))
    exe = mac / plist["CFBundleExecutable"]
    sources = [str(p) for p in (ROOT / "companion/mac").glob("*.swift") if p.name != "main.swift"]
    try:
        subprocess.run(["xcrun", "swiftc", "-swift-version", "5", "-framework", "Cocoa", "-framework", "WebKit",
                        "-framework", "GameController", *sources, ROOT / "tests/partners_wk.swift", "-o", exe], check=True)
        subprocess.run([exe, f"http://127.0.0.1:{provider.server_port}/v1/chat/completions"], check=True, timeout=95)
        assert [r[0] for r in requests] == ["/v1/chat/completions"] * 3 + ["/v1/chat/completions/redirect"]
        assert [auth for _, auth, _ in requests] == ["Bearer session-only-test"] * 2 + [None, "Bearer session-only-test"]
        assert requests[0][2] == {"model": "test-model", "stream": False, "messages": [{"role": "user", "content": "User asked explicitly"}]}
        assert requests[1][2]["messages"] == [*requests[0][2]["messages"],
                    {"role": "assistant", "content": "<b>mock reply</b>"}, {"role": "user", "content": "Next explicit turn"}]
        print("PASS provider received exactly the explicitly submitted content; no redirect or keystroke payload")
    finally:
        provider.shutdown()
        subprocess.run(["defaults", "delete", identifier], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
