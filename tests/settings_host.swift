import Cocoa
import WebKit

// Build as a separate app with the companion/mac sources except main.swift. Run twice, first
// without arguments, then with --restore to check the frame recovered by another process.
@main enum CareHostCheck {
    struct Failure: Error { let message: String }
    static let resized = CGSize(width: 516, height: 406)
    static func check(_ yes: Bool, _ message: String) throws {
        guard yes else { throw Failure(message: message) }
    }
    @MainActor static func wait(line: UInt = #line, _ condition: @escaping @MainActor () async throws -> Bool) async throws {
        for _ in 0..<45 {
            if (try? await condition()) == true { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw Failure(message: "Timed out waiting for the condition at line \(line)")
    }
    @MainActor static func run() async throws {
        let restored = CommandLine.arguments.contains("--restore")
        let suite = "local.inkpaw.care-check." + UUID().uuidString
        let prefs = UserDefaults(suiteName: suite)!
        defer { prefs.removePersistentDomain(forName: suite) }
        if !restored {
            NSWindow.removeFrame(usingName: "InkPawCareWorkspace")
            let old = NSWindow(contentRect: CGRect(x: 10, y: 50, width: 720, height: 520),
                               styleMask: [.titled, .resizable], backing: .buffered, defer: false)
            old.saveFrame(usingName: "InkPawCareWindow")
        }
        let app = AppDelegate(defaults: prefs)
        app.statusReports = false
        let cat = CatPanel(app: app, index: 0)
        app.cats = [cat]
        cat.panel.setFrame(CGRect(x: 20, y: 30, width: 360, height: 368), display: false)
        cat.panel.alphaValue = 0.01
        cat.panel.orderFrontRegardless()
        app.settings.show()
        let window = app.settings.window!, view = app.settings.view!
        window.alphaValue = 0.02
        if restored {
            try check(window.contentView!.bounds.size == resized, "restarted process restores user-selected size")
            print("PASS resized content restored across separate launches")
            window.close()
            NSWindow.removeFrame(usingName: "InkPawCareWorkspace")
            NSWindow.removeFrame(usingName: "InkPawCareWindow")
            return
        }
        let area = window.contentRect(forFrameRect: window.screen!.visibleFrame)
        let expected = CGSize(width: min(1080, area.width), height: min(720, area.height))
        try check(window.contentView!.bounds.size == expected, "new layout ignores legacy 720-wide autosave")
        try check(window.contentMinSize == CGSize(width: min(420,area.width), height: min(360,area.height)), "content minimum")
        try await wait {
            guard cat.pageReady else { return false }
            return try await view.evaluateJavaScript("location.pathname.endsWith('/settings.html') && document.readyState==='complete'") as? Bool == true
        }
        let guest = CatPanel(app: app, index: 1)
        app.cats.append(guest)
        try await wait { guest.pageReady }
        _ = try await guest.webView.evaluateJavaScript("window.shopUpdates=[];const apply=cat.options;cat.options=p=>{shopUpdates.push(p.shopDecor);return apply(p)};true")
        for selection in ["moss", "lamp", "unknown"] {
            let expected = selection == "unknown" ? "" : selection
            app.catMessage(cat, ["memory": ["wardrobe": ["owned": ["lamp", "moss"], "decor": selection]]])
            try await wait { try await guest.webView.evaluateJavaScript("window.shopUpdates.at(-1)") as? String == expected }
        }
        print("PASS secondary cat received decor-only changes and cleared an unknown decor")
        guest.panel.orderOut(nil)
        app.cats = [cat]
        _ = try await cat.webView.evaluateJavaScript("window.calls=[];window.cat.record=(seconds)=>calls.push(['record',seconds]);1")
        view.loadHTMLString("""
        <script>window.calls=[];window.inkPreview={setOpen:b=>calls.push(b)};window.initCare=p=>window.prefs=p;</script>
        """, baseURL: nil)
        func runJS(_ script: String) async throws -> Any? { try await view.evaluateJavaScript(script) }
        func preview(_ open: Bool, line: UInt = #line) async throws {
            do { try await wait(line: line) { try await runJS("window.calls?.at(-1)") as? Bool == open } }
            catch {
                let details = try? await runJS("JSON.stringify([location.href,document.readyState,typeof window.inkPreview,window.calls,typeof window.prefs])")
                throw Failure(message: "Preview at line \(line) wanted \(open); visible \(window.isVisible), minimized \(window.isMiniaturized), web \(String(describing: details))")
            }
        }
        func action(_ name: String) async throws {
            _ = try await runJS("window.webkit.messageHandlers.settings.postMessage({careAction:'\(name)'});1")
        }
        try await preview(true)
        try await wait { cat.pageReady }
        window.setContentSize(CGSize(width: area.width + 600, height: area.height + 400))
        app.settings.show()
        try check(window.screen!.visibleFrame.insetBy(dx: -1, dy: -1).contains(window.frame), "oversized window fitted to actual work area")
        window.setContentSize(resized)
        if let other = NSScreen.screens.first(where: { $0 != window.screen }) {
            let work = other.visibleFrame
            window.setFrameOrigin(CGPoint(x: work.midX - resized.width / 2, y: work.midY - resized.height / 2))
            app.settings.show()
            try check(window.screen == other && window.contentView!.bounds.size == resized, "moving between displays preserves logical size")
        }
        window.performClose(nil)
        try await preview(false)
        app.settings.show()
        try await preview(true)
        try check(app.settings.window === window && window.contentView!.bounds.size == resized, "close/show reuses adjusted window")
        window.miniaturize(nil)
        try await preview(false)
        app.settings.show()
        try await preview(true)
        try check(app.settings.window === window && !window.isMiniaturized, "restore same minimized window")
        try await action("pomodoro")
        try await wait { try await runJS("window.prefs.pomodoro") as? Bool == true }
        try check(app.pomodoro, "native pomodoro started")
        try await action("pomodoro")
        try await wait { try await runJS("window.prefs.pomodoro") as? Bool == false }
        try check(!app.pomodoro, "native pomodoro stopped")
        try await action("gif")
        try await wait { try await cat.webView.evaluateJavaScript("calls.filter(x=>x[0]==='record' && x[1]===3).length") as? Int == 1 }
        prefs.set(100.0, forKey: "originX")
        prefs.set(100.0, forKey: "originY")
        try await action("resetPosition")
        try await wait { prefs.object(forKey: "originX") == nil && prefs.object(forKey: "originY") == nil }
        try await action("stats")
        try await wait { app.stats.window?.isVisible == true }
        let stats = app.stats.window
        try check(cat.panel.isVisible && window.isVisible, "opening stats retains the cat and settings windows")
        try await action("stats")
        try await preview(true)
        try check(app.stats.window === stats && cat.panel.isVisible, "stats window reused; focus loss keeps preview active")
        try check(try await cat.webView.evaluateJavaScript("calls.filter(x=>x[0]==='record').length") as? Int == 1, "exactly one GIF request")
        window.close()
        app.stats.window?.orderOut(nil)
        cat.panel.orderOut(nil)
        print("PASS migration, work-area fit, reuse, minimize/close/restore preview, four settings actions and native state feedback")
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
