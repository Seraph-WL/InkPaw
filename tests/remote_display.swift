import Cocoa
import ScreenCaptureKit

// Build with companion/mac/*.swift except main.swift, in a test bundle with Resources/web.
@main enum RemoteDisplayCheck {
    struct Failure: Error { let message: String }
    static func expect(_ result: Bool, _ message: String) throws {
        if !result { throw Failure(message: message) }
    }

    @available(macOS 14.0, *)
    @MainActor static func capturedPetPixels(on screen: NSScreen, panel: NSPanel) async throws -> Int {
        let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? UInt32
        guard let display = content.displays.first(where: { $0.displayID == id }),
              let window = content.windows.first(where: { $0.windowID == CGWindowID(panel.windowNumber) }) else {
            throw Failure(message: "test pet or display missing from ScreenCaptureKit")
        }
        // Allowlist just our test window. No other apps, menus, windows or pointer are captured.
        let filter = SCContentFilter(display: display, including: [window])
        filter.includeMenuBar = false
        let config = SCStreamConfiguration()
        let w = Int(screen.frame.width / 2), h = Int(screen.frame.height / 2)
        config.width = w; config.height = h
        config.showsCursor = false
        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        var pixels = [UInt8](repeating: 0, count: w * h * 4)
        return pixels.withUnsafeMutableBytes { bytes in
            let context = CGContext(data: bytes.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
            var visible = 0
            for i in stride(from: 0, to: bytes.count, by: 4)
                where bytes[i + 3] > 128 && max(bytes[i], bytes[i+1], bytes[i+2]) > 75 { visible += 1 }
            return visible
        }
    }

    @MainActor static func run() async throws {
        let builtin = CGRect(x: 0, y: 57, width: 1512, height: 892)
        let upper = CGRect(x: -1301, y: 982, width: 3440, height: 1440)
        let cropped = CGRect(x: 1501, y: 262, width: 324, height: 332)
        try expect(PanelPlacement.origin(for: cropped, in: [builtin, upper]) == CGPoint(x: 1188, y: 262), "11-point residual at 0.9 scale")
        let external = CGRect(x: -950, y: 1080, width: 324, height: 332)
        try expect(PanelPlacement.origin(for: external, in: [builtin, upper]) == external.origin, "external layout kept")
        try expect(PanelPlacement.origin(for: external, in: [builtin]) == CGPoint(x: 0, y: 617), "virtual display removed")
        let seam = CGRect(x: 1300, y: 300, width: 360, height: 368)
        try expect(PanelPlacement.origin(for: seam, in: [builtin, builtin.offsetBy(dx: 1512, dy: 0)]) == seam.origin, "spanning adjoining monitors")
        try expect(PanelPlacement.origin(for: cropped, in: []) == cropped.origin, "empty display list")
        let suite = "local.inkpaw.displaycheck." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let app = AppDelegate(defaults: defaults)
        app.statusReports = false
        app.cats = [CatPanel(app: app, index: 0), CatPanel(app: app, index: 1)]
        defer { app.cats.forEach { $0.panel.orderOut(nil) } }
        let screens = NSScreen.screens
        // Prefer the primary if its right edge is exposed, reflecting the reported monitor layout.
        let screen = screens.first(where: { s in !screens.contains { $0.frame.contains(CGPoint(x: s.frame.maxX + 2, y: s.frame.midY)) } })!
        let area = screen.visibleFrame
        let stale = CGPoint(x: area.maxX - 11, y: area.midY - 166)
        let otherScreen = screens.first { $0 != screen } ?? screen
        // AppKit snaps a fractional window origin on odd-sized work areas.
        // Use whole points so this checks relocation independently of rounding.
        let other = CGPoint(x: otherScreen.visibleFrame.midX.rounded() - 162, y: otherScreen.visibleFrame.midY.rounded() - 166)
        for (key, value) in [("originX", stale.x), ("originY", stale.y), ("cat2.originX", other.x), ("cat2.originY", other.y)] {
            defaults.set(Double(value), forKey: key)
        }
        app.applyScale(0.9, keepOrigin: false)
        let main = app.main.panel
        let recovered = main.frame.origin
        try expect(area.contains(main.frame), "startup recovery places whole pet on screen")
        try expect(app.cats[1].panel.frame.origin == other && defaults.double(forKey: "originX") == stale.x, "valid companion and saved placement preserved")
        main.orderFrontRegardless()
        for _ in 0..<120 {
            if app.main.pageReady { break }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        try expect(app.main.pageReady && main.isVisible, "real WK desktop pet loaded and visible")
        try await Task.sleep(nanoseconds: 700_000_000)
        main.setFrameOrigin(stale)
        try await Task.sleep(nanoseconds: 250_000_000)
        var before: Int?
        if #available(macOS 14, *), CGPreflightScreenCaptureAccess() {
            before = try await capturedPetPixels(on: screen, panel: main)
        }
        app.applicationDidChangeScreenParameters(Notification(name: NSApplication.didChangeScreenParametersNotification))
        try expect(main.frame.origin == recovered && app.cats[1].panel.frame.origin == other, "live screen change restores only lost pet")
        try await Task.sleep(nanoseconds: 350_000_000)
        if #available(macOS 14, *), let before {
            let after = try await capturedPetPixels(on: screen, panel: main)
            print("ScreenCaptureKit display allowlisted to test pet, visible pet pixels", before, "->", after)
            try expect(after > before + 200, "captured display shows the recovered pet")
        } else { print("SKIP display capture: permission or macOS 14 required") }
        if screens.count > 1 {
            app.recoverPanelPositions(in: [area])
            try expect(area.contains(app.cats[1].panel.frame) && main.frame.origin == recovered, "disconnected companion recovers, other cat stays")
            let companion = app.cats[1].panel.frame.origin
            app.resetPosition(on: otherScreen)
            try expect(otherScreen.visibleFrame.contains(main.frame), "explicit recall to chosen shared display")
            try expect(app.cats[1].panel.frame.origin == companion && defaults.double(forKey: "cat2.originX") == other.x,
                       "explicit recall preserves the other display's companion and saved placement")
        }
        app.resetPosition()
        let pointerScreen = screens.first { $0.frame.contains(NSEvent.mouseLocation) } ?? NSScreen.main!
        try expect(pointerScreen.visibleFrame.contains(main.frame), "menu/settings recall to pointer display")
        try expect(defaults.object(forKey: "originX") == nil, "explicit reset clears saved coordinates")
        print("PASS startup, native display-change delegate, valid companion, simulated virtual display loss, pointer-display recall, \(screens.count) live displays")
    }

    @MainActor static func main() {
        let application = NSApplication.shared
        application.setActivationPolicy(.accessory)
        Task { @MainActor in
            do { try await run(); exit(0) }
            catch { fputs("FAIL \(error)\n", stderr); exit(1) }
        }
        application.run()
    }
}
