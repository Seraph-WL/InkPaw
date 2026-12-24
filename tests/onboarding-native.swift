// Compile with companion/mac/*.swift except main.swift, next to a copy of web/.
// Real WKWebView rendering, native menus and responder events, with no input
// monitors, system event injection, actual permission requests or user profile.
import AppKit
import WebKit

@MainActor
private final class WelcomeBridge: NSObject, WKScriptMessageHandler {
    weak var pet: CatPanel?
    var ready = false
    var permissionRequests = 0
    var namingChanges = [Bool]()

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let data = message.body as? [String: Any] else { return }
        if data["probe"] != nil { ready = true; return }
        if data["onboardingPermission"] != nil { permissionRequests += 1; return }
        if let naming = data["onboardingName"] as? Bool { namingChanges.append(naming) }
        pet?.userContentController(controller, didReceive: message)
    }
}

@main @MainActor
private enum FirstRun {
    struct Failure: Error { let reason: String }
    enum Finish { case skip, button, enter }

    static func expect(_ value: Bool, _ message: String) throws {
        if !value { throw Failure(reason: message) }
    }

    static func wait(_ reason: String, until condition: () async throws -> Bool) async throws {
        for _ in 0..<200 {
            if try await condition() { return }
            try await Task.sleep(nanoseconds: 40_000_000)
        }
        throw Failure(reason: reason)
    }

    static func page(_ pet: CatPanel, _ expression: String) async throws {
        try await wait(expression) {
            guard pet.pageReady else { return false }
            return try await pet.webView.evaluateJavaScript(expression) as? Bool == true
        }
    }

    static func gesture(_ app: AppDelegate, point: String, hit: String, drag: CGFloat = 0) async throws {
        let pet = app.main, panel = pet.panel
        guard let xy = try await pet.webView.evaluateJavaScript(point) as? [Double], xy.count == 2 else {
            throw Failure(reason: "missing projected target for " + hit)
        }
        let at = CGPoint(x: xy[0].rounded(), y: panel.frame.height - xy[1].rounded())
        app.updatePointer(for: pet, position: panel.convertPoint(toScreen: at), change: .zero)
        try await wait("native target " + hit) { pet.hit == hit && panel.ignoresMouseEvents == (hit == "none") }
        guard hit != "none" else { return }
        try await Task.sleep(nanoseconds: 85_000_000)
        func send(_ type: NSEvent.EventType, dx: CGFloat = 0) {
            let event = NSEvent.mouseEvent(with: type, location: CGPoint(x: at.x + dx, y: at.y), modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: panel.windowNumber, context: nil,
                eventNumber: 2, clickCount: 1, pressure: 1)!
            panel.sendEvent(event)
        }
        send(.leftMouseDown)
        try await Task.sleep(nanoseconds: 55_000_000)
        if drag != 0 { send(.leftMouseDragged, dx: drag) }
        send(.leftMouseUp)
    }

    static func click(_ app: AppDelegate, _ control: String) async throws {
        try await page(app.main, "document.getElementById('welcome-\(control)').getBoundingClientRect().width>0")
        let point = """
            (()=>{const r=document.getElementById('welcome-\(control)').getBoundingClientRect();
            return r.width && r.height ? [r.x+r.width/2, r.y+r.height/2] : null})()
            """
        try await gesture(app, point: point, hit: "welcome")
    }

    static func performMenu(_ app: AppDelegate, _ title: String) throws {
        let menu = NSMenu()
        app.buildMenu(menu)
        guard let item = menu.item(withTitle: InkLanguage.text(title, defaults: app.defaults)),
              let action = item.action, NSApp.sendAction(action, to: item.target, from: item) else {
            throw Failure(reason: "unreachable menu " + title)
        }
    }

    static func edges(_ app: AppDelegate) async throws {
        let pet = app.main, panel = pet.panel
        let area = panel.screen!.visibleFrame
        panel.setFrameOrigin(CGPoint(x: (area.midX - panel.frame.width / 2).rounded() + 8, y: area.minY))
        let home = panel.frame.origin
        try performMenu(app, "桌边探头")
        try await page(pet, "cat.state.peek==='right' && K.cat.outfit.peeking")
        try expect(abs(panel.frame.maxX - area.maxX) <= 1 && !panel.canBecomeKey, "tray peek must be flush and nonactivating")
        try performMenu(app, "回到桌面")
        try await page(pet, "cat.state.peek===null && !K.cat.outfit.peeking")
        try expect(panel.frame.origin == home, "tray restores desktop")
        let chest = """
            (()=>{const p=K.cat.art.mesh.getObjectByName('Chest').getWorldPosition(K.V()).project(K.camera);
            return [(1+p.x)*innerWidth/2, (1-p.y)*innerHeight/2]})()
            """
        for side in ["left", "right"] {
            let left = side == "left"
            try await page(pet, "cat.hitTest(...\(chest),true)==='drag'")
            let dx = left ? area.minX-panel.frame.minX : area.maxX-panel.frame.maxX
            try await gesture(app, point: chest, hit: "drag", drag: dx)
            try await page(pet, "cat.state.peek==='\(side)' && K.cat.outfit.peeking")
            try expect(abs(left ? panel.frame.minX-area.minX : panel.frame.maxX-area.maxX) < 1, "drag reaches " + side)
            let head = left ? "[20,innerHeight/2]" : "[innerWidth-20,innerHeight/2]"
            try await page(pet, "cat.hitTest(...\(head),true)==='peek'")
            try await gesture(app, point: "[innerWidth/2,innerHeight/2]", hit: "none")
            try await gesture(app, point: head, hit: "peek", drag: left ? 0 : -90)
            try await page(pet, "cat.state.peek===null && !K.cat.outfit.peeking")
            try expect(panel.frame.origin == (left ? home : CGPoint(x: area.maxX-panel.frame.width-90, y: home.y)),
                       "click or inward drag exits " + side)
        }
        print("PASS native tray, both raycast edge peeks, empty pass-through, click and inward drag")
    }

    static func welcome(_ app: AppDelegate, _ bridge: WelcomeBridge, _ finish: Finish) async throws {
        let pet = app.main
        try await page(pet, "!!K.cat.art.mesh && !document.querySelector('#welcome').hidden && cat.state.ticks>1")
        try await page(pet, "document.querySelector('#welcome').dataset.stage==='keys' && document.querySelector('#welcome-permission').hidden===\(app.keyboardAllowed)")
        try expect(!pet.panel.isKeyWindow && !pet.panel.canBecomeKey && app.onboarding, "no automatic focus")
        try expect(bridge.permissionRequests == 0, "no automatic request")
        if finish == .skip {
            try await click(app, "skip")
            try await wait("skip persists without keys") { app.defaults.bool(forKey: "onboarded") }
            try expect(!app.onboarding && bridge.namingChanges.isEmpty && bridge.permissionRequests == 0, "skip avoids permission and naming")
            print("PASS native skip without input monitoring")
            return
        }
        if !app.keyboardAllowed {
            _ = try await pet.webView.evaluateJavaScript("window.webkit.messageHandlers.cat.postMessage({probe:true});1")
            try await wait("permission interceptor installed") { bridge.ready }
            try await click(app, "permission")
            try await wait("permission control delivers one intercepted request") { bridge.permissionRequests == 1 }
            try expect(!pet.panel.isKeyWindow, "permission button must not focus the pet")
            app.keyboardAllowed = true
            try await page(pet, "document.querySelector('#welcome-permission').hidden")
            print("PASS real permission control and permission update without a system prompt")
        }
        for (index, code) in [0, 38, 4].enumerated() {
            app.handleKey(code, down: true)
            app.handleKey(code, down: false)
            try await page(pet, "document.querySelector('#welcome-count').textContent==='\(index+1)/3'")
        }
        try await page(pet, "document.querySelector('#welcome').dataset.stage==='gift' && K.life.mem.postcard.firstGlyph")
        try await page(pet, "document.querySelector('#welcome').dataset.stage==='pet'")
        try await gesture(app, point: CatPanel.projectedEyes, hit: "pet")
        try await page(pet, "document.querySelector('#welcome').dataset.stage==='heart'")
        try await wait("name gate") { app.naming && pet.panel.canBecomeKey }
        try expect(!pet.panel.isKeyWindow, "the editor only takes focus on click")
        try await click(app, "name")
        try await page(pet, "document.activeElement.id==='welcome-name'")
        try await page(pet, "document.activeElement.selectionStart===0 && document.activeElement.selectionEnd===document.activeElement.value.length")
        let eventCount = app.input.eventCount
        func type(_ ch: String, code: Int) async throws {
            for type in [NSEvent.EventType.keyDown, .keyUp] {
                if code != 36 { app.handleKey(code, down: type == .keyDown) }
                let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                    windowNumber: pet.panel.windowNumber, context: nil, characters: ch, charactersIgnoringModifiers: ch,
                    isARepeat: false, keyCode: UInt16(code))!
                pet.panel.sendEvent(event)
                try await Task.sleep(nanoseconds: 40_000_000)
            }
        }
        for (ch, code) in [("n", 45), ("i", 34), ("a", 0)] { try await type(ch, code: code) }
        try await page(pet, "document.querySelector('#welcome-name').value==='nia'")
        if finish == .enter {
            _ = try await pet.webView.evaluateJavaScript("""
                document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter',isComposing:true,bubbles:true}));1
                """)
            try await page(pet, "!document.querySelector('#welcome').hidden && document.activeElement.id==='welcome-name'")
            try await type("\r", code: 36)
        } else {
            try await click(app, "save")
        }
        try await wait("name completion persists") { app.defaults.bool(forKey: "onboarded") }
        try await page(pet, "document.querySelector('#welcome').hidden")
        try await page(pet, "K.life.mem.petName==='nia'")
        let recorded = try await pet.webView.evaluateJavaScript("K.life.today().keys") as? Int
        try expect(recorded == 3, "expected three welcome keystrokes, got \(recorded ?? -1)")
        try expect(bridge.namingChanges == [true,false] && eventCount == app.input.eventCount, "name must never feed global activity")
        try expect(!app.onboarding && !app.naming && !pet.panel.canBecomeKey && !pet.panel.isKeyWindow, "editor returns focus")
        print("PASS three key transitions, gift, pet, heart, name, \(finish) and focus return")
    }

    static func run(_ finish: Finish) async throws {
        let suite = "local.inkpaw.first-run." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        for fresh in [true, false] {
            let app = AppDelegate(defaults: defaults, headless: true)
            app.statusReports = false
            app.keyboardAllowed = finish == .enter
            app.loadDesktopPanels()
            let pet = app.main, bridge = WelcomeBridge()
            let controller = pet.webView.configuration.userContentController
            controller.removeScriptMessageHandler(forName: "cat")
            bridge.pet = pet
            controller.add(bridge, name: "cat")
            try expect(pet.panel.alphaValue == 0, "the onboarding probe must be invisible before its first frame")
            defer { pet.panel.orderOut(nil); controller.removeScriptMessageHandler(forName: "cat") }
            if fresh {
                try await welcome(app, bridge, finish)
            } else {
                try await page(pet, "!!K.cat.art.mesh && cat.state.ticks>2 && document.querySelector('#welcome').hidden")
                try expect(!app.onboarding && !app.naming, "completed or skipped guide must stay closed on relaunch")
                if finish != .skip {
                    try await page(pet, "K.life.mem.petName==='nia' && K.life.mem.wardrobe.collectedGlyphs.includes('初')")
                }
                if finish == .button { try await edges(app) }
                if finish == .enter {
                    for outfit in ["sweater", "raincoat", "sweater+office+sakura"] {
                        defaults.set(outfit, forKey: "wardrobe")
                        try expect(app.options(for: pet)["wardrobe"] as? String == outfit, "wardrobe slots survive bridge")
                    }
                }
                print("PASS isolated relaunch after \(finish)")
            }
        }
    }

    static func main() {
        let application = NSApplication.shared
        application.setActivationPolicy(.accessory)
        Task { @MainActor in
            do { try await run(.skip); try await run(.button); try await run(.enter); exit(0) }
            catch { fputs("FAIL \(error)\n", stderr); exit(1) }
        }
        application.run()
    }
}
