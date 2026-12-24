import Cocoa
import WebKit

private struct Failure: Error { let reason: String }
private let directory = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
private func path(_ name: String) -> URL { directory.appendingPathComponent(name) }
private func now() -> Double { ProcessInfo.processInfo.systemUptime }
private func write(_ value: String, _ name: String) throws {
    try value.write(to: path(name), atomically: true, encoding: .utf8)
}
private func read(_ name: String) -> String? { try? String(contentsOf: path(name), encoding: .utf8) }
private func require(_ value: Bool, _ reason: String) throws { if !value { throw Failure(reason: reason) } }

private let clickTag: Int64 = 0x1C4A0000

private final class Receiver: NSView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {
        let time = now()
        guard let tag = event.cgEvent?.getIntegerValueField(.eventSourceUserData),
              tag > clickTag, tag < clickTag + 0x10000 else { return }
        try! write("\(tag - clickTag) \(time)", "click")
    }
}

@main private enum CloseCheck {
    @MainActor static func frame() -> CGRect {
        let screen = NSScreen.screens.first(where: { $0.frame.contains(NSEvent.mouseLocation) }) ?? NSScreen.screens[0]
        let area = screen.visibleFrame
        return CGRect(x: area.midX - 240, y: area.midY - 195, width: 480, height: 390)
    }
    @MainActor static func receiver() throws -> NSWindow {
        let window = NSWindow(contentRect: frame(), styleMask: [.titled], backing: .buffered, defer: false)
        window.title = "InkPaw test click receiver"
        window.animationBehavior = .none
        window.contentView = Receiver(frame: CGRect(origin: .zero, size: window.frame.size))
        window.makeKeyAndOrderFront(nil)
        // The receiver is an accessory app and may start behind the foreground application.
        window.orderFrontRegardless()
        let f = window.frame
        let lowerID = window.windowNumber
        try write("\(lowerID) \(f.minX) \(f.minY) \(f.width) \(f.height)", "receiver")
        let point = CGPoint(x: f.midX, y: f.midY)
        var clicked = 0, disappeared = 0
        // Probe and send from this independent native application, even if InkPaw's UI thread is busy.
        let timer = Timer(timeInterval: 0.002, repeats: true) { _ in MainActor.assumeIsolated {
            guard let request = read("sample")?.split(separator: " "), request.count == 2,
                  let sample = Int(request[0]), let upperID = UInt32(request[1]) else { return }
            if sample != clicked && top(point) == lowerID {
                let hit = now()
                do {
                    try click(point, expected: lowerID, tag: clickTag + Int64(sample))
                    clicked = sample
                    try write("\(sample) \(hit)", "hit")
                } catch { return }
            }
            if sample != disappeared {
                let info = CGWindowListCopyWindowInfo([.optionIncludingWindow], upperID) as? [[String: Any]]
                if info?.first?[kCGWindowIsOnscreen as String] as? Bool != true {
                    disappeared = sample
                    try? write("\(sample) \(now())", "visual")
                }
            }
        } }
        RunLoop.main.add(timer, forMode: .common)
        return window
    }
    @MainActor static func wait(_ message: String, until ready: () -> Bool) async throws {
        let deadline = now() + 5
        while !ready() {
            if now() >= deadline { throw Failure(reason: message) }
            try await Task.sleep(nanoseconds: 2_000_000)
        }
    }
    @MainActor static func top(_ point: CGPoint) -> Int { NSWindow.windowNumber(at: point, belowWindowWithWindowNumber: 0) }
    @MainActor static func click(_ point: CGPoint, expected: Int, tag: Int64 = 0) throws {
        try require(top(point) == expected, "another window covered the test point; no input sent")
        let screenPoint = CGPoint(x: point.x, y: NSScreen.screens[0].frame.maxY - point.y)
        for type in [CGEventType.leftMouseDown, .leftMouseUp] {
            let event = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: screenPoint, mouseButton: .left)!
            event.setIntegerValueField(.mouseEventClickState, value: 1)
            event.setIntegerValueField(.eventSourceUserData, value: tag)
            event.post(tap: .cghidEventTap)
        }
    }
    @MainActor static func run() async throws {
        try require(CGPreflightPostEventAccess(), "post-event access is required for the real mouse test")
        let mouse = CGEvent(source: nil)?.location
        defer { if let mouse { CGWarpMouseCursorPosition(mouse) } }
        try await wait("receiver did not start") { read("receiver") != nil }
        let spec = read("receiver")!.split(separator: " ").compactMap { Double($0) }
        let frame = CGRect(x: spec[1], y: spec[2], width: spec[3], height: spec[4])
        let point = CGPoint(x: frame.midX, y: frame.midY)
        let defaults = UserDefaults.standard
        let app = AppDelegate(defaults: defaults)
        app.statusReports = false
        app.cats = [CatPanel(app: app, index: 0)]
        app.settings.show()
        let pane = app.settings.window!, page = app.settings.view!
        pane.setFrame(frame, display: true)
        let button = pane.standardWindowButton(.closeButton)!
        let center = button.convert(CGPoint(x: button.bounds.midX, y: button.bounds.midY), to: nil)
        let close = pane.convertPoint(toScreen: center)
        let end = now() + 10
        while (try? await page.evaluateJavaScript("document.readyState==='complete' && !!document.getElementById('save-cat')")) as? Bool != true {
            try require(now() < end, "settings page failed to load")
            try await Task.sleep(nanoseconds: 20_000_000)
        }
        let count = Int(CommandLine.arguments[3])!
        let baseline = CommandLine.arguments.contains("--measure-only")
        let cleanupDelay = Double(CommandLine.arguments[4])! / 1000
        var probing = false, down = 0.0, closeNotification = 0.0
        let monitor = NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { event in
            if event.window === pane { down = now() }
            return event
        }
        let observer = NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: pane, queue: .main) { _ in
            MainActor.assumeIsolated {
                closeNotification = now()
                // An independent receiver can still click while the closing host runs slow cleanup.
                if cleanupDelay > 0 && probing { Thread.sleep(forTimeInterval: cleanupDelay) }
            }
        }
        defer {
            if let monitor { NSEvent.removeMonitor(monitor) }
            NotificationCenter.default.removeObserver(observer)
        }
        var samples = [Double]()
        var hits = [Double]()
        var visuals = [Double]()
        for n in 1...count {
            app.settings.show()
            try require(app.settings.window === pane && app.settings.view === page, "duplicate native window or WebView")
            try await wait("reopened settings did not own the test point") { top(point) == pane.windowNumber && pane.isKeyWindow }
            if n % 3 == 0 {
                _ = try await page.evaluateJavaScript("document.getElementById('save-cat').click(); true")
            }
            if n % 3 == 1 {
                // Close and reopen in the same run-loop turn to catch stale preview/visibility work.
                pane.performClose(nil)
                app.settings.show()
                try await wait("rapid reopen lost native mouse input") { top(point) == pane.windowNumber && pane.isKeyWindow }
            }
            try await wait("native close button covered") { top(close) == pane.windowNumber }
            let panelID = pane.windowNumber
            probing = true; down = 0; closeNotification = 0
            let start = now()
            try write("\(n) \(panelID)", "sample")
            try click(close, expected: panelID)
            do {
                try await wait("receiver missed real mouse-down") { read("click")?.hasPrefix("\(n) ") == true }
            } catch {
                throw Failure(reason: "sample \(n) missed click, red=\(down-start), close=\(closeNotification-start), hit=\(read("hit") ?? "-"), receipt=\(read("click") ?? "-"), visual=\(read("visual") ?? "-"), top=\(top(point)), receiver=\(Int(spec[0]))")
            }
            try await wait("closed window still onscreen") { read("visual")?.hasPrefix("\(n) ") == true }
            probing = false
            func elapsed(_ file: String) throws -> Double {
                let fields = read(file)?.split(separator: " ")
                guard let fields, fields.first == Substring(String(n)), let t = Double(fields[1]) else {
                    throw Failure(reason: "missing receiver report: " + file)
                }
                return (t - start) * 1000
            }
            hits.append(try elapsed("hit"))
            samples.append(try elapsed("click"))
            visuals.append(try elapsed("visual"))
            if samples.last! > 100 {
                print(String(format: "sample %d (%%3=%d), native red mouseDown=%.1f, willClose=%.1f, hit=%.1f, mouseDown=%.1f, disappeared=%.1f ms", n, n % 3, (down-start)*1000, (closeNotification-start)*1000, hits.last!, samples.last!, visuals.last!))
            }
            try require(!pane.isVisible && app.stats.window?.isVisible != true, "close activated another InkPaw window")
        }
        try require(!(defaults.array(forKey: "catShelf") ?? []).isEmpty, "saved cat missing")
        func report(_ family: String, _ numbers: [Double]) {
            let ordered = numbers.sorted()
            let p95 = ordered[Int(ceil(Double(ordered.count) * 0.95))-1]
            print(String(format: "%@ N=%d median=%.1f p95=%.1f max=%.1f ms", family, numbers.count,
                         (ordered[(ordered.count - 1) / 2] + ordered[ordered.count / 2]) / 2, p95, ordered.last!))
        }
        report("WindowServer hit passed through", hits)
        report("Actual receiver mouseDown", samples)
        report("WindowServer offscreen confirmed by", visuals)
        if baseline { return }
        // A delayed message from the retained page cannot bring a new window forward after close.
        _ = try await page.evaluateJavaScript("window.webkit.messageHandlers.settings.postMessage({careAction:'stats'}); true")
        try await Task.sleep(nanoseconds: 120_000_000)
        try require(app.stats.window?.isVisible != true, "late settings action raised the stats window")
        let p95 = samples.sorted()[Int(ceil(Double(count) * 0.95)) - 1]
        try require(p95 < 200 && samples.max()! < 1000, "real click latency exceeded p95 200 ms or maximum 1 s")
        print("PASS close via system red button, rapid reopen, shelf save, one settings window and no stats activation")
    }
    @MainActor static func main() {
        let application = NSApplication.shared
        application.setActivationPolicy(.accessory)
        if CommandLine.arguments[1] == "receiver" {
            do { let window = try receiver(); withExtendedLifetime(window) { application.run() } }
            catch { fputs("Receiver failed: \(error)\n", stderr); exit(1) }
        } else {
            Task { @MainActor in
                do { try await run(); exit(0) }
                catch { fputs("Close check failed: \(error)\n", stderr); exit(1) }
            }
            application.run()
        }
    }
}
