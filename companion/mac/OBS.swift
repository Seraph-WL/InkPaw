import Darwin
import Foundation

/// A token-scoped OBS browser source. Only the latest scene PNG is held, in memory.
final class OBSServer {
    let port: UInt16
    let token: String
    // A new, status-only credential per run. Never persisted in tool configuration.
    let relayToken = UUID().uuidString.replacingOccurrences(of:"-",with:"").lowercased()
    var url: String { "http://127.0.0.1:\(port)/\(token)/" }
    var hasRecentClient: Bool { state.hasRecentClient }

    private let state = OBSFrames()
    private let source: DispatchSourceRead
    private let closed = DispatchSemaphore(value: 0)
    private let workers = DispatchGroup()
    private let stopLock = NSLock()
    private var stopped = false

    init(port preferredPort: UInt16 = 0, token savedToken: String? = nil, agent: (([String:String]) -> Void)? = nil) throws {
        let token = savedToken ?? UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        guard token.utf8.count == 32, token.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) }) else {
            throw POSIXError(.EINVAL)
        }
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { throw Self.socketError() }
        var transferred = false
        defer { if !transferred { Darwin.close(fd) } }
        var enabled: Int32 = 1
        guard setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &enabled, socklen_t(MemoryLayout.size(ofValue: enabled))) == 0,
              fcntl(fd, F_SETFL, O_NONBLOCK) == 0 else { throw Self.socketError() }
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = preferredPort.bigEndian
        address.sin_addr.s_addr = inet_addr("127.0.0.1")
        var length = socklen_t(MemoryLayout<sockaddr_in>.size)
        try withUnsafeMutablePointer(to: &address) { pointer in
            try pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                guard Darwin.bind(fd, $0, length) == 0,
                      listen(fd, 16) == 0,
                      getsockname(fd, $0, &length) == 0 else { throw Self.socketError() }
            }
        }
        self.port = UInt16(bigEndian: address.sin_port)
        self.token = token
        let port = self.port, relayToken = self.relayToken, state = self.state, closed = self.closed, workers = self.workers
        source = DispatchSource.makeReadSource(fileDescriptor: fd, queue: DispatchQueue(label: "local.inkpaw.obs.listener", qos: .utility))
        source.setEventHandler {
            // Bound each batch so cancellation can always run on this queue.
            for _ in 0..<16 {
                let client = accept(fd, nil, nil)
                guard client >= 0 else { return }
                guard state.add(client) else { Darwin.close(client); continue }
                DispatchQueue.global(qos: .utility).async(group: workers) {
                    defer { state.remove(client) }
                    OBSHTTP.serve(client, port: port, token: token, relayToken: relayToken, state: state, agent: agent)
                }
            }
        }
        source.setCancelHandler { Darwin.close(fd); closed.signal() }
        transferred = true
        source.resume()
    }

    @discardableResult func publish(png: Data) -> Bool { state.publish(png) }

    @discardableResult func publish(dataURL: String) -> Bool {
        let prefix = "data:image/png;base64,"
        guard dataURL.hasPrefix(prefix), dataURL.utf8.count <= prefix.utf8.count + (OBSFrames.limit + 2) / 3 * 4,
              let png = Data(base64Encoded: String(dataURL.dropFirst(prefix.count))) else { return false }
        return publish(png: png)
    }

    func stop() {
        stopLock.lock()
        defer { stopLock.unlock() }
        guard !stopped else { return }
        stopped = true
        state.stop()
        source.cancel()
        closed.wait()
        workers.wait() // Release accepted sockets as well as the listener before returning.
    }

    deinit { stop() }

    private static func socketError() -> POSIXError {
        POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
    }
}

private final class OBSFrames {
    static let limit = 8 * 1024 * 1024
    private let lock = NSLock()
    private var clients = Set<Int32>()
    private var latest: Data?
    private var lastRequest: TimeInterval?
    private var stopped = false
    var hasRecentClient: Bool {
        lock.lock()
        defer { lock.unlock() }
        return lastRequest.map { ProcessInfo.processInfo.systemUptime - $0 < 3 } ?? false
    }
    func add(_ fd: Int32) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard !stopped, clients.count < 8 else { return false }
        clients.insert(fd)
        return true
    }
    func remove(_ fd: Int32) {
        lock.lock()
        defer { lock.unlock() }
        clients.remove(fd)
        Darwin.close(fd)
    }
    func frameForRequest() -> Data? {
        lock.lock()
        defer { lock.unlock() }
        guard !stopped else { return nil }
        lastRequest = ProcessInfo.processInfo.systemUptime
        return latest
    }
    func publish(_ png: Data) -> Bool {
        guard png.count <= Self.limit, png.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]) else { return false }
        lock.lock()
        defer { lock.unlock() }
        guard !stopped else { return false }
        latest = png
        return true
    }
    func stop() {
        lock.lock()
        defer { lock.unlock() }
        stopped = true
        latest = nil
        lastRequest = nil
        for fd in clients { shutdown(fd, SHUT_RDWR) }
    }
}

private enum OBSHTTP {
    static let page = Data("""
    <!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>墨爪 OBS</title>
    <style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}img{width:100%;height:100%;object-fit:contain;display:block}img:not([src]){display:none}</style>
    <img alt=""><script>
    const image = document.querySelector('img');
    let current;
    async function poll() {
      let next;
      try {
        const frame = await fetch('frame.png', {cache:'no-store'});
        if (frame.status === 200) next = URL.createObjectURL(await frame.blob());
      } catch (_) {}
      if (next) image.src = next;
      else image.removeAttribute('src');
      if (current) URL.revokeObjectURL(current);
      current = next;
      setTimeout(poll, next ? 80 : 250);
    }
    poll();
    </script></html>
    """.utf8)

    static func serve(_ fd: Int32, port: UInt16, token: String, relayToken: String, state: OBSFrames, agent: (([String:String]) -> Void)?) {
        var enabled: Int32 = 1
        var timeout = timeval(tv_sec: 2, tv_usec: 0)
        // Accepted sockets may inherit the listener's nonblocking flag on Darwin.
        guard fcntl(fd, F_SETFL, 0) == 0,
              setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &enabled, socklen_t(MemoryLayout.size(ofValue: enabled))) == 0,
              setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout.size(ofValue: timeout))) == 0,
              setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &timeout, socklen_t(MemoryLayout.size(ofValue: timeout))) == 0 else { return }
        var pending = Data()
        guard let request = readHeader(fd, rest: &pending) else { return }
        let lines = request.components(separatedBy: "\r\n")
        let first = lines[0].components(separatedBy: " ")
        guard first.count == 3, ["HTTP/1.0","HTTP/1.1"].contains(first[2]) else { reply(fd, "400 Bad Request"); return }
        var hosts = [String]()
        for line in lines.dropFirst() {
            guard let colon = line.firstIndex(of: ":"), colon != line.startIndex,
                  !line[..<colon].contains(where: { $0.isWhitespace }) else { reply(fd, "400 Bad Request"); return }
            if line[..<colon].lowercased() == "host" {
                hosts.append(line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces))
            }
        }
        guard hosts == ["127.0.0.1:\(port)"] else { reply(fd, "400 Bad Request"); return }
        // Independent listener and token. Never accept commands on the OBS port.
        if let agent {
            guard first[0] == "POST", first[1] == "/agent/status" else { reply(fd,"404 Not Found"); return }
            var headers = [String:String]()
            for line in lines.dropFirst() {
                guard let colon = line.firstIndex(of:":") else { return }
                let key = line[..<colon].lowercased()
                guard headers[key] == nil else { reply(fd,"400 Bad Request"); return }
                headers[key] = line[line.index(after:colon)...].trimmingCharacters(in:.whitespaces)
            }
            let managed = headers["authorization"] == "Bearer \(relayToken)"
            guard managed || headers["authorization"] == "Bearer \(token)", headers["origin"] == nil else {
                reply(fd,"403 Forbidden"); return
            }
            guard headers["transfer-encoding"] == nil,
                  headers["content-type"]?.lowercased().components(separatedBy:";").first == "application/json",
                  let length = Int(headers["content-length"] ?? ""), (1...4096).contains(length) else {
                reply(fd,"400 Bad Request"); return
            }
            let deadline = ProcessInfo.processInfo.systemUptime + 2
            while pending.count < length {
                var bytes = [UInt8](repeating:0,count:length-pending.count)
                guard ProcessInfo.processInfo.systemUptime < deadline else { return }
                let n = recv(fd,&bytes,bytes.count,0)
                guard n > 0 else { return }
                pending.append(contentsOf:bytes.prefix(n))
            }
            guard pending.count == length,
                  let fields = try? JSONDecoder().decode([String:String].self,from:pending),
                  let state = fields["state"],
                  ["thinking","coding","working","waiting","done","error","idle","say","desk"].contains(state),
                  (fields["tool"]?.unicodeScalars.count ?? 0) <= 64,
                  (fields["note"]?.unicodeScalars.count ?? 0) <= 280,
                  state != "say" || fields["note"]?.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty == false,
                  state != "desk" || ["cream","sage","dark","pink","mint"].contains(fields["note"] ?? "") else {
                reply(fd,"400 Bad Request"); return
            }
            if managed {
                guard state != "say", state != "desk", fields.count == 3,
                      let source=fields["source"], (1...16).contains(source.utf8.count),
                      source.utf8.allSatisfy({ (97...122).contains($0) }),
                      let session=fields["session"], session.utf8.count == 24,
                      session.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) })
                else { reply(fd,"400 Bad Request"); return }
                agent(fields)
            } else {
                agent(fields.filter { ["state","tool","note"].contains($0.key) })
            }
            reply(fd,"200 OK",type:"application/json",body:Data("{}".utf8))
            return
        }
        guard first[0] == "GET" else { reply(fd, "405 Method Not Allowed", extra: "Allow: GET\r\n"); return }
        switch first[1] {
        case "/\(token)/":
            _ = state.frameForRequest()
            reply(fd, "200 OK", type: "text/html; charset=utf-8", body: page)
        case "/\(token)/frame.png":
            if let png = state.frameForRequest() { reply(fd, "200 OK", type: "image/png", body: png) }
            else { reply(fd, "204 No Content") }
        default:
            reply(fd, "404 Not Found")
        }
    }

    private static func readHeader(_ fd: Int32, rest: inout Data) -> String? {
        let deadline = ProcessInfo.processInfo.systemUptime + 2
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 1024)
        let terminator = Data([13, 10, 13, 10])
        while data.count < 8192, ProcessInfo.processInfo.systemUptime < deadline {
            let start = max(data.count - 3, 0)
            let n = recv(fd, &buffer, buffer.count, 0)
            guard n > 0 else { return nil }
            data.append(contentsOf: buffer.prefix(n))
            if let end = data.range(of: terminator, in: start..<data.count) {
                guard end.upperBound <= 8192 else { return nil }
                rest = Data(data[end.upperBound...])
                return String(data: data[..<end.lowerBound], encoding: .utf8)
            }
        }
        return nil
    }
    private static func reply(_ fd: Int32, _ status: String, type: String = "text/plain", body: Data = Data(), extra: String = "") {
        let policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src blob:; frame-ancestors 'none'"
        let length = status == "204 No Content" ? "" : "Content-Length: \(body.count)\r\n"
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\n\(length)Cache-Control: no-store\r\nConnection: close\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: \(policy)\r\n\(extra)\r\n"
        if write(fd, Data(header.utf8)) { _ = write(fd, body) }
    }

    private static func write(_ fd: Int32, _ data: Data) -> Bool {
        data.withUnsafeBytes { bytes -> Bool in
            guard let base = bytes.baseAddress else { return true }
            var offset = 0
            while offset < bytes.count {
                let n = send(fd, base.advanced(by: offset), bytes.count - offset, 0)
                guard n > 0 else { return false }
                offset += n
            }
            return true
        }
    }
}
