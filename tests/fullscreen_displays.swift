import Cocoa
import WebKit

// Compile with companion/mac sources (except main.swift) in an app bundle containing Resources/web.
@main
enum FullscreenCheck {
    struct Failure: Error { let message: String }

    static func expect(_ result: Bool, _ message: String) throws {
        if !result { throw Failure(message: message) }
    }

    @MainActor static func run() async throws {
        let left = CGRect(x: -1920, y: -180, width: 1920, height: 1080)
        let right = CGRect(x: 0, y: 0, width: 1440, height: 900)
        let ordinary = right.insetBy(dx: 50, dy: 40)
        let windows = [ordinary, left]
        try expect(FullscreenDisplays.isCovered(left, windows: windows), "fullscreen stays active on the unfocused left display")
        try expect(!FullscreenDisplays.isCovered(right, windows: windows), "ordinary window on right display")
        try expect(!FullscreenDisplays.isCovered(right, windows: [ordinary, right]), "covered background window")
        try expect(FullscreenDisplays.isCovered(right, windows: [right, ordinary]), "foreground fullscreen window")
        let notched = CGRect(x: 0, y: 0, width: 1440, height: 870)
        try expect(FullscreenDisplays.isCovered(right, windows: [notched], safeTop: 30), "native fullscreen safe area")
        try expect(!FullscreenDisplays.isCovered(right, windows: [notched]), "maximized work area")
        try expect(FullscreenDisplays.screenIndex(for: CGRect(x: -200, y: 40, width: 320, height: 280), on: [left, right]) == 0,
                   "straddling cat uses the screen containing more of its frame")
        try expect(FullscreenDisplays.screenIndex(for: CGRect(x: -60, y: 40, width: 320, height: 280), on: [left, right]) == 1,
                   "moving across the boundary reassigns the cat")
        print("PASS fullscreen geometry, focus, display safe area and cross-display drag")

        let suite = "local.inkpaw.fullscreen-check." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        defaults.set("exact", forKey: "inputMode")
        let app = AppDelegate(defaults: defaults, headless: true)
        app.statusReports = false
        app.cats = [CatPanel(app: app, index: 0), CatPanel(app: app, index: 1)]
        let display = NSScreen.screens[0].frame
        let secondary = NSScreen.screens.map(\.frame).first(where: { $0 != display })
        for cat in app.cats {
            let frame = cat.isMain ? display : secondary ?? display
            cat.panel.setFrame(CGRect(x: frame.midX - 180, y: frame.midY - 184, width: 360, height: 368), display: true)
            cat.panel.orderFrontRegardless()
        }
        defer { for cat in app.cats { cat.panel.orderOut(nil) }; app.obs?.stop() }
        for _ in 0..<100 {
            if app.cats.allSatisfy(\.pageReady) { break }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        try expect(app.cats.allSatisfy(\.pageReady), "bundled scenes loaded")
        // A real, click-through native test window exercises Window Server geometry without moving Spaces.
        func nativeWindow(on frame: CGRect) -> NSPanel {
            let window = NSPanel(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
            window.level = .normal
            window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            // The detector intentionally ignores zero-alpha windows. Keep an
            // empty transparent surface so its geometry is still testable.
            window.isOpaque = false
            window.backgroundColor = .clear
            window.hasShadow = false
            window.ignoresMouseEvents = true
            window.setFrame(frame, display: true)
            window.orderFrontRegardless()
            return window
        }
        let surface = nativeWindow(on: display)
        let workWindow = secondary.map { nativeWindow(on: $0.insetBy(dx: 75, dy: 75)) }
        defer { surface.orderOut(nil); workWindow?.orderOut(nil) }
        defaults.set(true, forKey: "hideFullscreen")
        func waitForHidden(_ expected: Set<Int>) async throws {
            for _ in 0..<15 {
                app.refreshFullscreenVisibility()
                if app.fullscreenHiddenCats == expected { return }
                try await Task.sleep(nanoseconds: 60_000_000)
            }
            throw Failure(message: "Expected hidden cats \(expected), got \(app.fullscreenHiddenCats)")
        }
        try await waitForHidden(secondary == nil ? [0, 1] : [0])
        let desktop = app.main.panel.frame.origin
        app.cats[1].enterPeek()
        app.setFullscreenOptions(hide: nil, peek: true)
        try expect(!defaults.bool(forKey: "hideFullscreen") && app.fullscreenHiddenCats.isEmpty,
                   "enabling fullscreen peek disables hide")
        try expect(app.main.peek?.automatic == true && app.cats[1].peek?.automatic == false,
                   "only the unpeeked pet on a fullscreen display auto-peeks")
        try expect(app.cats.allSatisfy { $0.panel.isVisible && !$0.panel.isKeyWindow },
                   "fullscreen peeks stay visible without activating")
        app.toggleVisible()
        try expect(app.cats.allSatisfy { !$0.panel.isVisible }, "manual hide overrides peeking")
        app.toggleVisible()
        surface.setFrame(display.insetBy(dx: 75, dy: 75), display: true)
        for _ in 0..<25 where app.main.peek != nil {
            try await Task.sleep(nanoseconds: 60_000_000)
            app.refreshFullscreenVisibility()
        }
        try expect(app.main.peek == nil && app.main.panel.frame.origin == desktop && app.cats[1].peek != nil,
                   "leaving fullscreen restores the automatic peek alone")
        app.cats[1].leavePeek()
        app.setFullscreenOptions(hide: true, peek: nil)
        try expect(!defaults.bool(forKey: "fullscreenPeek"), "enabling hide disables fullscreen peek")
        try await waitForHidden([])
        print("PASS fullscreen peek, manual peek, manual visibility and original desktop origin")
        print("PASS live Window Server bounds and return to windowed mode across \(NSScreen.screens.count) connected display(s)")
        if secondary != nil {
            surface.setFrame(display, display: true)
            try await waitForHidden([0])
        } else {
            app.fullscreenHiddenCats = [0]
            app.lastVisibilityCheck = .distantFuture
            app.updateVisibility()
        }
        try expect(!app.main.panel.isVisible && app.cats[1].panel.isVisible, "only fullscreen display hides")
        app.handleKey(0, down: true)
        // A key goes down on paw contact, a few animation frames after the event.
        var responding = false
        for _ in 0..<25 {
            try await Task.sleep(nanoseconds: 40_000_000)
            responding = try await app.cats[1].webView.evaluateJavaScript("K.keyboard.resolve('KeyA').down") as? Bool == true
            if responding { break }
        }
        try expect(responding, "second cat still responds to a key")
        app.handleKey(0, down: false)
        let server = try OBSServer()
        app.obs = server
        let url = URL(string: server.url)!.appendingPathComponent("frame.png")
        let initial = try await URLSession.shared.data(from: url)
        try expect((initial.1 as? HTTPURLResponse)?.statusCode == 204, "hidden primary scene has a waiting OBS viewer")
        var first: Data?, changed = false
        for _ in 0..<50 {
            app.tick()
            try await Task.sleep(nanoseconds: 145_000_000)
            let (data, response) = try await URLSession.shared.data(from: url)
            guard (response as? HTTPURLResponse)?.statusCode == 200, NSBitmapImageRep(data: data) != nil else { continue }
            if let first { if data != first { changed = true; break } }
            else { first = data; app.handleKey(0, down: true) }
        }
        app.handleKey(0, down: false)
        try expect(changed && !app.main.panel.isVisible, "hidden primary scene emitted two distinct decodable PNGs")
        app.toggleVisible()
        try expect(app.cats.allSatisfy { !$0.panel.isVisible }, "manual hide applies to both")
        app.toggleVisible()
        try expect(!app.main.panel.isVisible && app.cats[1].panel.isVisible, "manual show respects fullscreen display")
        surface.setFrame(display.insetBy(dx: 75, dy: 75), display: true)
        try await waitForHidden([])
        try expect(app.cats.allSatisfy { $0.panel.isVisible }, "leaving fullscreen restores both cats")
        print("PASS independent native panels, second-cat keyboard, hidden main cat OBS animation, manual hide and restore")
    }

    @MainActor static func main() {
        let instance = NSApplication.shared
        instance.setActivationPolicy(.accessory)
        Task { @MainActor in
            do { try await run(); exit(0) }
            catch { fputs("CHECK FAILED: \(error)\n", stderr); exit(1) }
        }
        instance.run()
    }
}
