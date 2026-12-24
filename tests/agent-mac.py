"""Run with python3 tests/agent-mac.py on macOS. Uses only temporary listeners."""
import http.client
import json
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MAIN = r'''
import Darwin
import Foundation
setbuf(stdout, nil)
let obs = try OBSServer()
let agent = try OBSServer(agent: { fields in
    print(String(decoding: try! JSONEncoder().encode(fields), as: UTF8.self))
})
print(agent.port, agent.token, obs.port, obs.token, agent.relayToken)
_ = readLine()
agent.stop()
obs.stop()
'''


def exercise(server):
    port, token, obs_port, obs_token, relay = server.stdout.readline().split()
    assert len({token,obs_token,relay})==3
    bound = subprocess.check_output(
        ["lsof", "-nP", "-a", "-p", str(server.pid), "-iTCP", "-sTCP:LISTEN", "-Fn"], text=True)
    assert sorted(line for line in bound.splitlines() if line.startswith("n")) == sorted(
        [f"n127.0.0.1:{port}", f"n127.0.0.1:{obs_port}"]), bound

    def request(expected, fields=None, *, method="POST", path="/agent/status", target=port,
                bearer=token, headers=None):
        options = {"Content-Type": "application/json"}
        if bearer:
            options["Authorization"] = "Bearer " + bearer
        options.update(headers or {})
        body = json.dumps(fields if fields is not None else {"state": "idle"}).encode()
        conn = http.client.HTTPConnection("127.0.0.1", int(target), timeout=3)
        try:
            conn.request(method, path, body if method == "POST" else None, options)
            response = conn.getresponse()
            assert response.status == expected, (expected, response.status)
            if expected == 200:
                assert response.headers["Cache-Control"] == "no-store"
                assert json.loads(response.read()) == {}
        finally:
            conn.close()

    request(405, target=obs_port, bearer=obs_token)
    request(404, method="GET", path=f"/{token}/")
    request(404, method="GET")
    request(404, path="/agent")
    request(400, headers={"Host": f"localhost:{port}"})
    request(403, bearer=None)
    request(403, bearer=obs_token)
    request(403, headers={"Origin": f"http://127.0.0.1:{port}"})
    request(403, headers={"Origin": "https://example.invalid"})
    request(400, headers={"authorization": "Bearer " + token})  # Duplicate header
    request(400, headers={"Content-Type": "text/plain"})
    request(400, headers={"Content-Length": "4097"})
    for bad in [{}, {"state": "other"}, {"state": "say", "note": "  "},
                {"state": "desk", "note": "other"}, {"state": "coding", "tool": "x" * 65},
                {"state": "say", "note": "x" * 281}]:
        request(400, bad)
    scoped={"source":"codex","state":"thinking","session":"a"*24}
    for denied in [{"state":"say","note":"hidden"},{"state":"desk","note":"sage"},
                   {**scoped,"note":"extra"},{**scoped,"source":"Claude Code"},
                   {**scoped,"session":"file:///example"},{**scoped,"state":"say"}]:
        request(400,denied,bearer=relay)
    request(200,scoped,bearer=relay)
    request(200,{"state":"waiting","source":"untrusted","session":"raw","prompt":"discard"})

    def cli(stdin, *args):
        run = subprocess.run(["node", ROOT / "packages/inkpaw-mcp/cli.js", *args],
                             input=stdin, capture_output=True, text=True, timeout=8, check=True,
                             env={**os.environ, "INKPAW_PORT": port, "INKPAW_TOKEN": token})
        assert not run.stderr and token not in run.stdout
        return [json.loads(line) for line in run.stdout.splitlines()]

    coding = {"state": "coding", "tool": "Codex", "note": "检查"}
    bubble = "🐾" * 280  # Force the listener to continue reading beyond its first 1024 bytes.
    calls = [("inkpaw_set_state", coding), ("inkpaw_say", {"text": bubble}),
             ("inkpaw_apply_desk", {"theme": "mint"})]
    replies = cli("".join(json.dumps({"jsonrpc": "2.0", "id": i, "method": "tools/call",
                                      "params": {"name": name, "arguments": args}}) + "\n"
                          for i, (name, args) in enumerate(calls)))
    assert [(r["id"], r["result"]["isError"]) for r in replies] == [(0, False), (1, False), (2, False)]
    hook = cli('{"prompt":"discard"}\n', "--hook", "thinking")
    assert hook == [{"continue": True}]

    # Verify exactly which updates reached the Swift callback, including discarded fields.
    events, _ = server.communicate("\n", timeout=5)
    assert server.returncode == 0
    assert [json.loads(line) for line in events.splitlines()] == [
        scoped, {"state": "waiting"}, coding, {"state": "say", "note": bubble},
        {"state": "desk", "note": "mint"}, {"state": "thinking"}]


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="inkpaw-agent-") as directory:
        main = Path(directory) / "main.swift"
        main.write_text(MAIN)
        executable = Path(directory) / "server"
        subprocess.run(["swiftc", "-swift-version", "5", ROOT / "companion/mac/OBS.swift",
                        main, "-o", executable], check=True)
        with subprocess.Popen([executable], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as server:
            try:
                exercise(server)
            finally:
                if server.poll() is None:
                    server.kill()
    print("Mac agent loopback, OBS isolation, request validation, MCP tools and hook passed")
