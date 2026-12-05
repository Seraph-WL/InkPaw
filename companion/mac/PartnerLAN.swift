import Darwin
import Foundation

/// Transports fixed-size encrypted room packets. Only the settings page owns the session key.
final class PartnerLAN {
    let id: String, port: UInt16, address: String
    private let fd: Int32
    private var lastPulse: TimeInterval = 0
    init(id: String) throws {
        let fd = socket(AF_INET, SOCK_DGRAM, 0)
        guard fd >= 0 else { throw POSIXError(.ENETDOWN) }
        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); addr.sin_family = sa_family_t(AF_INET)
        var n = socklen_t(MemoryLayout<sockaddr_in>.size)
        let bound = withUnsafeMutablePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, n) == 0 && getsockname(fd, $0, &n) == 0 }
        }
        guard bound, fcntl(fd, F_SETFL, O_NONBLOCK) == 0 else { Darwin.close(fd); throw POSIXError(.EADDRNOTAVAIL) }
        self.fd = fd; self.id = id; self.port = UInt16(bigEndian: addr.sin_port)
        var interfaces: UnsafeMutablePointer<ifaddrs>?
        var choices: [(Bool, String)] = []
        if getifaddrs(&interfaces) == 0 {
            var node = interfaces
            while let current = node {
                let i = current.pointee; node = i.ifa_next
                guard let p = i.ifa_addr, p.pointee.sa_family == AF_INET,
                      i.ifa_flags & UInt32(IFF_UP) != 0, i.ifa_flags & UInt32(IFF_LOOPBACK) == 0 else { continue }
                var name = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
                if getnameinfo(p, socklen_t(p.pointee.sa_len), &name, socklen_t(name.count), nil, 0, NI_NUMERICHOST) == 0 {
                    choices.append((String(cString: i.ifa_name).hasPrefix("en"), String(cString: name)))
                }
            }
            freeifaddrs(interfaces)
        }
        self.address = choices.first(where: { $0.0 })?.1 ?? choices.first?.1 ?? "127.0.0.1"
    }
    deinit { Darwin.close(fd) }
    func send(_ message: [String: Any]) {
        guard let ip = message["ip"] as? String, let p = message["port"] as? Int, (1...65535).contains(p),
              let bytes = message["bytes"] as? [UInt8], bytes.count == 34 else { return }
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); address.sin_family = sa_family_t(AF_INET)
        address.sin_port = UInt16(p).bigEndian
        guard inet_pton(AF_INET, ip, &address.sin_addr) == 1 else { return }
        let top = UInt32(bigEndian: address.sin_addr.s_addr) >> 24
        guard top > 0, top < 224 else { return }
        withUnsafePointer(to: &address) { dest in
            dest.withMemoryRebound(to: sockaddr.self, capacity: 1) { target in
                bytes.withUnsafeBytes { _ = sendto(fd, $0.baseAddress, $0.count, 0, target, socklen_t(MemoryLayout<sockaddr_in>.size)) }
            }
        }
    }
    func poll(_ notify: ([String: Any]) -> Void) {
        let now = ProcessInfo.processInfo.systemUptime
        if now-lastPulse >= 2 { lastPulse=now; notify(["id":id,"type":"pulse"]) }
        var bytes = [UInt8](repeating: 0, count: 35)
        var addr = sockaddr_in(), n = socklen_t(MemoryLayout<sockaddr_in>.size)
        let got = withUnsafeMutablePointer(to: &addr) { origin in
            origin.withMemoryRebound(to: sockaddr.self, capacity: 1) { source in recvfrom(fd, &bytes, bytes.count, 0, source, &n) }
        }
        guard got == 34 else { return }
        var ip = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
        guard inet_ntop(AF_INET,&addr.sin_addr,&ip,socklen_t(ip.count)) != nil else { return }
        notify(["id":id,"type":"packet","ip":String(cString:ip),"port":UInt16(bigEndian:addr.sin_port),"bytes":Array(bytes.prefix(got))])
    }
}
