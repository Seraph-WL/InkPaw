"""Exercise OBS through real TCP sockets: both implementations on macOS, Rust on Windows."""
import base64
import concurrent.futures
import http.client
import json
import platform
import socket
import struct
import subprocess
import tempfile
import time
import urllib.parse
import zlib
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
RUST = ROOT / "companion/win/src/obs.rs"
SWIFT = ROOT / "companion/mac/OBS.swift"

SWIFT_MAIN = r'''
import Darwin
import Foundation
setbuf(stdout, nil)
var service: OBSServer? = try OBSServer()
let port = service!.port, token = service!.token
print(service!.url)
while let line = readLine() {
    switch line {
    case "status": print(service?.hasRecentClient == true)
    case "busy":
        do { _ = try OBSServer(port: port, token: token); print(false) } catch { print(true) }
    case "stop": service?.stop(); service = nil; print("stopped")
    case "restart": service = try OBSServer(port: port, token: token); print(service!.url)
    case "quit": exit(0)
    default: print(service?.publish(dataURL: line) == true)
    }
}
'''
RUST_MAIN = r'''
use std::io::{self, BufRead};
fn main() {
    let first = obs::ObsServer::start(0, None).unwrap();
    let (port, token) = (first.port, first.token.clone());
    println!("{}", first.url());
    let mut service = Some(first);
    for line in io::stdin().lock().lines().map_while(Result::ok) {
        match line.as_str() {
            "status" => println!("{}", service.as_ref().is_some_and(|s| s.has_recent_client())),
            "busy" => println!("{}", obs::ObsServer::start(port, Some(&token)).is_err()),
            "stop" => { drop(service.take()); println!("stopped"); }
            "restart" => {
                let next = obs::ObsServer::start(port, Some(&token)).unwrap();
                println!("{}", next.url());
                service = Some(next);
            }
            "quit" => break,
            _ => println!("{}", service.as_ref().is_some_and(|s| s.publish_data_url(&line))),
        }
    }
}
'''


def make_png(pixel):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    header = struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(b"\x00" + pixel)) + chunk(b"IEND", b"")


def run(kind, path):
    path.mkdir()
    windows = platform.system() == "Windows"
    executable = path / ("server.exe" if windows else "server")
    if kind == "swift":
        main = path / "main.swift"
        main.write_text(SWIFT_MAIN)
        subprocess.run(["xcrun", "swiftc", "-swift-version", "5", str(SWIFT), str(main), "-o", str(executable)], check=True)
    else:
        main = path / "main.rs"
        main.write_text("#[path = " + json.dumps(RUST.as_posix(), ensure_ascii=False) + "] mod obs;\n" + RUST_MAIN, encoding="utf-8")
        subprocess.run(["rustc", "--edition=2021", str(main), "-o", str(executable)], check=True)

    with subprocess.Popen([executable], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as server:
        def command(text):
            server.stdin.write(text + "\n")
            server.stdin.flush()
            return server.stdout.readline().strip()

        try:
            url = server.stdout.readline().strip()
            endpoint = urllib.parse.urlsplit(url)
            assert endpoint.hostname == "127.0.0.1"
            token = endpoint.path.strip("/")
            assert len(token) == 32 and set(token) <= set("abcdef0123456789")
            local = f"127.0.0.1:{endpoint.port}"
            if windows:
                bound = subprocess.check_output(["netstat", "-ano", "-p", "TCP"]).decode(errors="replace")
                listeners = [v[1] for line in bound.splitlines() if len(v := line.split()) == 5
                             and v[0] == "TCP" and v[2] == "0.0.0.0:0" and v[-1] == str(server.pid)]
                assert listeners == [local], bound
            else:
                bound = subprocess.check_output(["lsof", "-nP", "-a", "-p", str(server.pid), "-iTCP", "-sTCP:LISTEN", "-Fn"], text=True)
                assert [v for v in bound.splitlines() if v.startswith("n")] == ["n" + local], bound

            def request(path=endpoint.path, method="GET", hosts=None):
                connection = http.client.HTTPConnection(endpoint.hostname, endpoint.port, timeout=3)
                try:
                    connection.putrequest(method, path, skip_host=True)
                    for host in [local] if hosts is None else hosts:
                        connection.putheader("Host", host)
                    connection.endheaders()
                    response = connection.getresponse()
                    return response.status, response.headers, response.read()
                finally:
                    connection.close()

            assert command("status") == "false"
            assert command("busy") == "true"
            assert request(hosts=[])[0] == 400
            assert request(hosts=["localhost"])[0] == 400
            assert request(hosts=[local, local])[0] == 400
            assert request(method="POST")[0] == 405
            assert request("/frame.png")[0] == 404
            assert request(endpoint.path + "../frame.png")[0] == 404
            assert command("status") == "false"
            status, headers, html = request()
            assert status == 200 and b"fetch('frame.png'" in html
            assert headers["Cache-Control"] == "no-store" and headers["Referrer-Policy"] == "no-referrer"
            assert command("status") == "true"
            assert request(endpoint.path + "frame.png")[0] == 204
            assert command("data:image/png;base64,dGVzdA==") == "false"
            for pixel in [bytes([220, 31, 23, 255]), bytes([0, 0, 0, 0])]:
                png = make_png(pixel)
                assert command("data:image/png;base64," + base64.b64encode(png).decode()) == "true"
                status, headers, body = request(endpoint.path + "frame.png")
                assert status == 200 and headers["Content-Type"] == "image/png" and body == png
            time.sleep(3.2)
            assert command("status") == "false"
            for _ in range(3):
                with socket.create_connection((endpoint.hostname, endpoint.port), timeout=2) as idle:
                    idle.sendall(b"GET /")
                    assert command("stop") == "stopped"
                    try:
                        assert idle.recv(1) == b""
                    except ConnectionResetError:
                        pass
                with socket.socket() as probe:
                    assert probe.connect_ex((endpoint.hostname, endpoint.port)) != 0
                assert command("restart") == url
                assert command("status") == "false"
                assert request(endpoint.path + "frame.png")[0] == 204
            print(f"{kind}: OBS loopback, routing, frames, idle expiry, shutdown and saved-address restart passed")
        finally:
            if server.poll() is None:
                server.stdin.write("quit\n")
                server.stdin.flush()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="inkpaw-obs-") as directory, concurrent.futures.ThreadPoolExecutor(2) as pool:
        kinds = ("rust",) if platform.system() == "Windows" else ("swift", "rust")
        jobs = [pool.submit(run, kind, Path(directory) / kind) for kind in kinds]
        for job in jobs:
            job.result()
