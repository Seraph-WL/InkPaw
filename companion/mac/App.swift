import AppKit
import GameController
import WebKit

let designSize = CGSize(width: 360, height: 368)

enum FullscreenDisplays {
    // AppKit coordinates throughout. Window Server lists visible windows from front to back.
    static func isCovered(_ screen: CGRect, windows: [CGRect], safeTop: CGFloat = 0) -> Bool {
        let center = CGPoint(x: screen.midX, y: screen.midY)
        guard let front = windows.first(where: { $0.contains(center) }) else { return false }
        let content = CGRect(x: screen.minX, y: screen.minY, width: screen.width, height: screen.height - safeTop)
        return front.insetBy(dx: -1, dy: -1).contains(content)
    }

    static func screenIndex(for panel: CGRect, on screens: [CGRect]) -> Int? {
        var best: Int?, largest: CGFloat = 0
        for (index, screen) in screens.enumerated() {
            let part = panel.intersection(screen)
            guard !part.isEmpty else { continue }
            let area = part.width * part.height
            if area > largest { best = index; largest = area }
        }
        return best
    }

    @MainActor static func hiddenCats(_ cats: [CatPanel]) -> Set<Int> {
        let screens = NSScreen.screens
        guard let primary = screens.first,
              let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
                as? [[String: Any]] else { return [] }
        let panels = Set(cats.map { $0.panel.windowNumber })
        let windows: [CGRect] = list.compactMap { info in
            guard info[kCGWindowLayer as String] as? Int == 0,
                  !panels.contains(info[kCGWindowNumber as String] as? Int ?? -1),
                  (info[kCGWindowAlpha as String] as? Double ?? 1) > 0,
                  let bounds = info[kCGWindowBounds as String] as? [String: Any],
                  let rect = CGRect(dictionaryRepresentation: bounds as CFDictionary) else { return nil }
            return CGRect(x: rect.minX, y: primary.frame.maxY - rect.maxY, width: rect.width, height: rect.height)
        }
        let presentation = NSApp.currentSystemPresentationOptions.contains(.fullScreen)
        let covered = screens.map { isCovered($0.frame, windows: windows, safeTop: presentation ? $0.safeAreaInsets.top : 0) }
        let frames = screens.map(\.frame)
        return Set(cats.compactMap { cat in
            guard !cat.dragging, let screen = screenIndex(for: cat.panel.frame, on: frames), covered[screen] else { return nil }
            return cat.index
        })
    }
}

@dynamicMemberLookup
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    let defaults: UserDefaults
    private let keys = DesktopPreferences()
    lazy var settings = SettingsWindow(app: self)
    lazy var stats = StatsWindow(app: self)
    lazy var links = CompanionLinks(self)
    let permissionSystem: PermissionSystem
    lazy var permissionGuide = InputPermissionGuide(app: self, system: permissionSystem)
    lazy var loginItem = LoginItem(defaults: defaults, available: !permissionSystem.temporary)
    lazy var updateWindow = UpdateWindow(app:self)
    lazy var updates: DesktopUpdates = {
        let driver = DesktopUpdates(defaults:defaults) { [weak self] result in
            self?.settings.receive("inkUpdateResult", result.filter { $0.key != "notes" })
            self?.updateWindow.refresh()
        }
        driver.canCheckInBackground = { [weak self] in
            guard let self else { return false }
            return !self.onboarding && !self.permissionSystem.temporary && !self.cats.isEmpty
        }
        driver.present = { [weak self] in self?.updateWindow.show(manual:false) }
        return driver
    }()
    lazy var input = DesktopInput(host: self)

    var cats = [CatPanel]()
    var main: CatPanel { cats[0] }
    var panel: NSPanel { main.panel }
    var statusItem: NSStatusItem?
    private var mainAsleep = false
    var manuallyHidden = false
    var fullscreenHiddenCats: Set<Int> = []
    var altHeld = false {
        didSet {
            if altHeld != oldValue { cats.forEach { $0.updateMouseTarget() } }
        }
    }
    var passesClicks: Bool { links.blocked || (clickThrough && !altHeld) }
    var pomodoro = false
    var onboarding = false
    var relaunchInFlight = false
    private(set) var naming = false
    var keyboardAllowed = true {
        didSet {
            if oldValue != keyboardAllowed {
                cats.first?.js("cat.inputPermission(\(keyboardAllowed))")
                permissionGuide.refresh()
            }
        }
    }
    var statusReports = true

    private var ticks: Timer?
    private var reportTimer: Timer?
    var previousPointer: CGPoint?
    private var nextKeyCheck: TimeInterval = 0
    var lastVisibilityCheck = Date.distantPast
    private var nextCapture: TimeInterval = 0
    var obs: OBSServer?
    var obsError = ""
    private var shopOwned: [String] = []
    private var shopDecor = ""
    private var deskGlyphs: [String] = []
    private let companionCoats = ["inkpaw","orange","ragdoll"]
    lazy var deskControllerEnabled = defaults.dictionary(forKey: "deskKit")?["controller"] as? String == "gamepad"

    // WKWebView tests need an ordered window for rendering and responder events.
    // The test host opts out of desktop presentation before creating any views.
    let headless: Bool
    init(defaults: UserDefaults = .standard, permissionSystem: PermissionSystem? = nil, headless: Bool = false) {
        self.headless = headless
        self.defaults = defaults
        self.permissionSystem = permissionSystem ?? .live
        super.init()
    }

    subscript<T>(dynamicMember member: KeyPath<DesktopPreferences, DesktopSetting<T>>) -> T {
        get {
            let setting = keys[keyPath: member]
            return defaults.object(forKey: setting.name) as? T ?? setting.initial
        }
        set { defaults.set(newValue, forKey: keys[keyPath: member].name) }
    }

    var scale: CGFloat {
        get { CGFloat(defaults.object(forKey: "catScale") as? Double ?? 0.9) }
        set { defaults.set(Double(newValue), forKey: "catScale") }
    }

    private func readCoat(at key: String, initial: String) -> String {
        switch defaults.string(forKey: key) {
        case nil, "bluewhale": return initial
        case let stored?: return stored
        }
    }

    var coat: String {
        get { readCoat(at: "coat", initial: "inkpaw") }
        set { defaults.set(newValue, forKey: "coat") }
    }
    var coat2: String {
        get { readCoat(at: "cat2.coat", initial: "orange") }
        set { defaults.set(newValue, forKey: "cat2.coat") }
    }
    private lazy var tuning = DesktopPreferences.tuning(defaults.dictionary(forKey: "tune") ?? [:])
    var tune: [String: Any] {
        get { tuning }
        set {
            tuning = DesktopPreferences.tuning(newValue)
            defaults.set(tuning, forKey: "tune")
        }
    }
    var clickThrough: Bool {
        get { defaults.bool(forKey: "clickThrough") }
        set {
            defaults.set(newValue, forKey: "clickThrough")
            cats.forEach { $0.updateMouseTarget() }
        }
    }
    var catCount: Int {
        let saved = defaults.integer(forKey: "catCount")
        return min(companionCoats.count, max(1, saved))
    }

    func loadDesktopPanels() {
        let resume = defaults.bool(forKey: InputPermissionGuide.resumeKey)
        // Saving the initial scale and journal must not count as completing the guide.
        let fresh = DesktopPreferences.isNewProfile(defaults)
        let completed = defaults.object(forKey: "onboarded") as? Bool
        onboarding = fresh || completed == false || (resume && completed == nil)
        if fresh { defaults.set(false, forKey: "onboarded") }
        if resume { defaults.removeObject(forKey: InputPermissionGuide.resumeKey) }
        if defaults.object(forKey: "catScale") == nil, let width = defaults.object(forKey: "width") as? Double {
            scale = min(1.7, max(0.5, width / designSize.width))
        }
        if defaults.object(forKey: "clickThrough") == nil, let through = defaults.object(forKey: "through") as? Bool {
            clickThrough = through
        }
        cats = [CatPanel(app: self, index: 0)]
        applyScale(scale, keepOrigin: false)
        if catCount > 1 { setCatCount(catCount) } else { refreshFullscreenVisibility(force: true) }
        if let memory = defaults.data(forKey: "memory"),
           let stored = try? JSONSerialization.jsonObject(with: memory) as? [String: Any] { syncShopOptions(stored) }
    }

    private let desktopSession = DesktopSession()

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        // A copy on a disk image is an installation source. Do not register
        // it, advance the real profile or start any integrations or updates.
        if permissionSystem.temporary {
            permissionGuide.showInstallation()
            return
        }
        startDesktop()
    }

    private func startDesktop(attempt: Int = 0) {
        #if INKPAW_DISTRIBUTION
        let name = (Bundle.main.bundleIdentifier ?? "local.inkpaw.desktop") + ".session"
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do {
            guard try desktopSession.acquire(file) else {
                // A permission relaunch starts its successor first, then lets the
                // previous process flush its journal (up to two seconds).
                if attempt >= 30 { NSApp.terminate(nil); return }
                DispatchQueue.main.asyncAfter(deadline: .now()+0.1) { [weak self] in
                    self?.startDesktop(attempt: attempt + 1)
                }
                return
            }
        } catch {
            // A filesystem error is distinct from a live owner.
            log("Desktop session lock unavailable: \(error.localizedDescription)")
        }
        loginItem.noteFirstLaunch()
        #endif
        loadDesktopPanels()
        if defaults.bool(forKey: "obsEnabled") { setOBS(true) }

        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem = item
        item.button?.target = self
        item.button?.action = #selector(openFromStatus(_:))
        item.button?.sendAction(on: [.rightMouseUp, .leftMouseUp])
        item.button?.toolTip = InkLanguage.text("墨爪 · 点开养猫设置，右键打开菜单", defaults: defaults)
        links.start()
        #if INKPAW_DISTRIBUTION
        loginItem.startDefaultRegistration { [weak self] in self?.settings.refresh() }
        updates.schedule()
        #endif
        updateStatusTitle()

        let poll = Timer(timeInterval: 1 / 30.0, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.tick() }
        }
        ticks = poll
        RunLoop.main.add(poll, forMode: .common)
    }

    // An updater relaunch may fall inside the one-minute journal debounce.
    // Let the primary WebView deliver its last counters before AppKit exits.
    private var quitPending = false
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        updates.prepareToQuit()
        guard let primary = cats.first, primary.pageReady else { return .terminateNow }
        guard !quitPending else { return .terminateLater }
        quitPending = true
        primary.webView.evaluateJavaScript("cat.saveMemory()") { [weak self] _, error in
            if error != nil { self?.finishQuit() }
        }
        // Never strand a system logout behind a crashed or suspended WebView.
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.finishQuit() }
        return .terminateLater
    }
    private func finishQuit() {
        guard quitPending else { return }
        quitPending = false
        NSApp.reply(toApplicationShouldTerminate: true)
    }

    func applicationWillTerminate(_ notification: Notification) {
        permissionGuide.stop()
        guard !permissionSystem.temporary else { return }
        ticks?.invalidate()
        reportTimer?.invalidate()
        updates.stop()
        links.stop()
        input.stop()
        obs?.stop()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if permissionSystem.temporary { permissionGuide.showInstallation() }
        else if !cats.isEmpty { settings.show() }
        return true
    }

    @objc func openFromStatus(_ sender: NSStatusBarButton) {
        guard let event = NSApp.currentEvent, event.type == .rightMouseUp || event.modifierFlags.contains(.control) else {
            settings.show()
            return
        }
        showMenu(event, in: sender)
    }

    func setCatCount(_ requested: Int) {
        let count = max(1, min(requested, companionCoats.count))
        defaults.set(count, forKey: "catCount")
        if count < cats.count {
            for removed in cats[count...] {
                removed.panel.orderOut(nil)
                removed.webView.stopLoading()
                removed.webView.configuration.userContentController.removeScriptMessageHandler(forName: "cat")
            }
            cats.removeLast(cats.count - count)
        }
        let screens = NSScreen.screens.map(\.visibleFrame)
        while cats.count < count {
            let pet = CatPanel(app: self, index: cats.count)
            cats.append(pet)
            let size = pet.isMain ? CGSize(width: designSize.width * scale, height: designSize.height * scale) : panel.frame.size
            let fallback = pet.isMain ? defaultOrigin(for: size) : rowOrigin(for: pet, size: size)
            var frame = CGRect(origin: savedOrigin(for: pet) ?? fallback, size: size)
            frame.origin = PanelPlacement.origin(for: frame, in: screens)
            pet.panel.setFrame(frame, display: true)
        }
        for pet in cats { pet.lastFriend = nil }
        js("cat.friend(null)")
        refreshFullscreenVisibility(force: true)
        pushOptions()
    }

    func friend(of pet: CatPanel) -> CatPanel? {
        guard cats.count >= 2, cats.indices.contains(pet.index) else { return nil }
        let offset = pet.index.isMultiple(of: 2) && pet.index + 1 < cats.count ? 1 : -1
        return cats[pet.index + offset]
    }

    func pageLoaded(_ pet: CatPanel) {
        if pet.isMain {
            mainAsleep = false
            pet.js("cat.memory(" + memoryJSON + ")")
        }
        pet.lastFriend = nil
        pushOptions(to: pet)
        if pet.isMain && onboarding {
            pet.js("cat.startOnboarding({keyboardAllowed:\(keyboardAllowed)})")
        }
        if let peek = pet.peek { pet.js("cat.peek('\(peek.side.rawValue)')") }
        updateVisibility(loaded: pet)
        if pet.isMain && statusReports {
            reportTimer?.invalidate()
            let timer = Timer(timeInterval: 15, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.reportStatus() }
            }
            timer.fireDate = Date(timeIntervalSinceNow: 2)
            RunLoop.main.add(timer, forMode: .common)
            reportTimer = timer
        }
    }

    var memoryJSON: String {
        defaults.data(forKey: "memory").flatMap { String(data: $0, encoding: .utf8) } ?? "null"
    }

    private func appFolder(in location: FileManager.SearchPathDirectory) throws -> URL {
        let files = FileManager.default
        let parent = try files.url(for: location, in: .userDomainMask, appropriateFor: nil, create: true)
        let folder = parent.appendingPathComponent("墨爪键盘猫", isDirectory: true)
        try files.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    func log(_ message: String) {
        guard let file = try? appFolder(in: .applicationSupportDirectory).appendingPathComponent("log.txt") else { return }
        let bytes = Data("\(Date()) \(message)\n".utf8)
        do {
            if !FileManager.default.fileExists(atPath: file.path) { try bytes.write(to: file, options: .withoutOverwriting); return }
            let handle = try FileHandle(forWritingTo: file)
            defer { try? handle.close() }
            try handle.seekToEnd()
            try handle.write(contentsOf: bytes)
        } catch { return }
    }

    func saveToPictures(name: String, base64: String) {
        let leaf = name.components(separatedBy: CharacterSet(charactersIn: "/:")).joined(separator: "-")
        guard !leaf.hasPrefix("."), ["gif", "png"].contains((leaf as NSString).pathExtension.lowercased()),
              let bytes = Data(base64Encoded: base64) else { return }
        do {
            let file = try appFolder(in: .picturesDirectory).appendingPathComponent(leaf)
            try bytes.write(to: file, options: .atomic)
            NSWorkspace.shared.activateFileViewerSelecting([file])
            log("Saved picture \(leaf)")
        } catch { log("Could not save picture: \(error.localizedDescription)") }
    }

    func reportStatus() {
        guard statusReports, let pet = cats.first else { return }
        pet.js("cat.state.ticks=0")
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self, weak pet] in
            guard let self, let pet else { return }
            pet.webView.evaluateJavaScript("cat.state.ticks") { count, _ in
                guard let dest = try? self.appFolder(in: .applicationSupportDirectory).appendingPathComponent("status.txt") else { return }
                let keyboard = self.keyboardAllowed ? "active" : "waiting for permission"
                let access = CGPreflightListenEventAccess() ? "granted" : "missing"
                let accessibility = AXIsProcessTrusted() ? "granted" : "missing"
                let fps = (count as? NSNumber)?.stringValue ?? "?"
                let status = "\(Date()) keyboard=\(keyboard) inputMonitoring=\(access) accessibility=\(accessibility) keyEvents=\(self.input.eventCount) fps=\(fps)\n"
                try? status.write(to: dest, atomically: true, encoding: .utf8)
            }
        }
    }

    func updateStatusTitle() {
        updateStatusPaw()
        settings.refresh()
    }

    var statusPaw: StatusPaw {
        if links.paused { return .resting }
        if !keyboardAllowed { return .waiting }
        if manuallyHidden || fullscreenHiddenCats.contains(0) || mainAsleep { return .resting }
        return .online
    }

    func updateStatusPaw() {
        guard let button = statusItem?.button else { return }
        let state = statusPaw
        let label: String
        switch state {
        case .online: label = "键盘互动已连接"
        case .waiting: label = "等待系统允许键盘互动"
        case .resting: label = manuallyHidden || fullscreenHiddenCats.contains(0) ? "桌宠已隐藏" : "打盹"
        }
        button.title = ""
        button.image = state.image
        button.setAccessibilityValue(InkLanguage.text(label, defaults: defaults))
    }

    func setOBS(_ enabled: Bool) {
        obsError = ""
        if !enabled {
            obs?.stop()
            obs = nil
        } else if obs == nil {
            do {
                let port = UInt16(clamping: defaults.integer(forKey: "obsPort"))
                let server = try OBSServer(port: port, token: defaults.string(forKey: "obsToken"))
                defaults.set(server.token, forKey: "obsToken")
                defaults.set(Int(server.port), forKey: "obsPort")
                obs = server
            } catch { obsError = "无法启动本机直播源：" + error.localizedDescription }
        }
        defaults.set(obs != nil, forKey: "obsEnabled")
        pushOptions()
    }

    private func syncShopOptions(_ memory: [String: Any]) {
        let wardrobe = memory["wardrobe"] as? [String: Any] ?? [:]
        let selected = wardrobe["decor"] as? String ?? ""
        let inventory = wardrobe["owned"] as? [String] ?? []
        let decoration = inventory.contains(selected) ? selected : ""
        let glyphs = DesktopPreferences.deskGlyphs(in: wardrobe)
        if (decoration, inventory, glyphs) == (shopDecor, shopOwned, deskGlyphs) { return }
        (shopDecor, shopOwned, deskGlyphs) = (decoration, inventory, glyphs)
        cats.dropFirst().forEach { pushOptions(to: $0) }
    }

    func options(for pet: CatPanel) -> [String: Any] {
        var values: [String: Any] = [
            "board": self.keyboardColor, "cup": self.cup, "opacity": self.opacity,
            "privacy": self.privacy, "through": clickThrough, "tune": self.tune, "alwaysOnTop": self.alwaysOnTop,
            "sound": self.sound, "eye": self.eyeColor, "festival": self.festival, "collar": self.collar,
            "wardrobeOwned": shopOwned, "deskGlyphs": deskGlyphs,
            "shopDecor": shopDecor, "systemLanguage": InkLanguage.system, "language": InkLanguage.setting(defaults)
        ]
        let theme: [String: String] = ["wardrobe":"auto", "musicHeadphones":"phonesRetro", "keySound":"off"]
        for (key, initial) in theme { values[key] = defaults.string(forKey: key) ?? initial }
        for key in ["powerSave", "laowuPair", "hideFullscreen"] { values[key] = defaults.bool(forKey: key) }
        values["fullscreenPeek"] = defaults.bool(forKey: "fullscreenPeek") && !defaults.bool(forKey: "hideFullscreen")
        for key in ["deskKit", "custom", "deskColors"] { values[key] = defaults.dictionary(forKey: key) ?? [:] }
        values["keyVolume"] = defaults.object(forKey: "keyVolume") as? Double ?? 0.35
        values["hoverOpacity"] = defaults.object(forKey: "hoverOpacity") as? Double ?? 0.45
        values["coat"] = pet.isMain ? coat : (pet.index == 1 ? coat2 : companionCoats[pet.index])
        values["role"] = catCount > 1 && self.pairMode == "split" ? (pet.isMain ? "keys" : "mouse") : "both"
        values["groupSize"] = cats.count
        values["persist"] = pet.isMain
        values["obsEnabled"] = obs != nil
        values.merge(links.preferences) { _,new in new }
        values["pomodoro"] = pet.isMain && pomodoro
        values["sleepAfter"] = self.sleepAfter > 0 ? self.sleepAfter : 1_000_000_000
        return values
    }

    func js(_ script: String) { cats.forEach { $0.js(script) } }

    func pushOptions() {
        updateWindow.refresh()
        permissionGuide.refresh()
        cats.forEach { pushOptions(to: $0) }
        settings.refresh()
    }

    func pushOptions(to pet: CatPanel) {
        guard pet.pageReady else { return }
        pet.webView.callAsyncJavaScript("cat.options(prefs)", arguments: ["prefs": options(for: pet)],
                                        in: nil, in: .page, completionHandler: nil)
        links.sendMusic(to:pet)
    }

    func setNaming(_ active: Bool) {
        guard active != naming, let pet = cats.first else { return }
        naming = active
        if active {
            settings.clearPartnerTyping()
            js("cat.releaseInputs()")
        }
        input.setNaming(active)
        pet.updateNamingFocus()
    }

    func catMessage(_ pet: CatPanel, _ event: [String: Any]) {
        if let region = event["hit"] as? String {
            pet.hit = region
            pet.updateMouseTarget()
            refreshCursor(pet)
        } else if event["openWeekly"] as? Bool == true {
            stats.show(weekly: true)
        } else if pet.isMain && onboarding, event["onboarded"] as? Bool == true {
            if permissionGuide.source == .welcome { permissionGuide.dismiss() }
            defaults.removeObject(forKey: InputPermissionGuide.resumeKey)
            setNaming(false)
            onboarding = false
            defaults.set(true, forKey: "onboarded")
            pet.updateMouseTarget()
        } else if pet.isMain && onboarding, let active = event["onboardingName"] as? Bool {
            setNaming(active)
        } else if pet.isMain && onboarding && !naming && !links.blocked, event["onboardingPermission"] as? Bool == true {
            permissionGuide.show(.welcome)
        } else if pet.isMain, let asleep = event["asleep"] as? Bool {
            mainAsleep = asleep
            updateStatusPaw()
        } else if pet.isMain, let frame = event["obsFrame"] as? String {
            if obs?.hasRecentClient == true { _ = obs?.publish(dataURL: frame) }
        } else if pet.isMain, let preview = event["catPreview"] as? [String: Any] {
            settings.receive("showCatPreview", preview)
        } else if pet.isMain, let shop = event["shopState"] as? [String: Any] {
            settings.receive("showWardrobe", shop)
        } else if pet.isMain, let exported = event["profileMemory"] as? [String: Any] {
            settings.view?.callAsyncJavaScript("finishProfileExport(data)", arguments: ["data": exported],
                                               in: nil, in: .page, completionHandler: nil)
        } else if pet.isMain, let memory = event["memory"] as? [String: Any] {
            guard let data = try? JSONSerialization.data(withJSONObject: memory) else { return }
            defaults.set(data, forKey: "memory")
            if quitPending { finishQuit(); return }
            syncShopOptions(memory)
            stats.memoryChanged()
        } else if let image = event["saveFile"] as? [String: Any],
                  let filename = image["name"] as? String, let bytes = image["base64"] as? String {
            saveToPictures(name: filename, base64: bytes)
        } else if let photo = event["portrait"] as? String {
            stats.showPortrait(photo)
        } else if let action = event["friend"] as? String, ["swat", "blink"].contains(action) {
            friend(of: pet)?.js("cat.friendEvent('\(action)')")
        }
    }

    func refreshCursor(_ pet: CatPanel) {
        if pet.panel.isVisible && !pet.panel.ignoresMouseEvents && pet.hit != "welcome" {
            let cursor: NSCursor = pet.dragging ? .closedHand : ["cup", "lamp", "press", "mail", "peek"].contains(pet.hit) ? .pointingHand : .openHand
            cursor.set()
        }
    }

    func pet(_ panel: CatPanel, down: Bool, x: CGFloat) {
        panel.js("cat.pet(\(down),\(Int(x)))")
    }

    func refreshFullscreenVisibility(force: Bool = false) {
        let hide = defaults.bool(forKey: "hideFullscreen")
        let peek = !hide && defaults.bool(forKey: "fullscreenPeek")
        let covered: Set<Int> = hide || peek ? FullscreenDisplays.hiddenCats(cats) : []
        for pet in cats {
            pet.reconcileFullscreenPeek(peek && covered.contains(pet.index))
        }
        let hidden: Set<Int> = hide ? covered : []
        guard force || fullscreenHiddenCats != hidden else { return }
        fullscreenHiddenCats = hidden
        updateVisibility()
    }

    func applicationDidChangeScreenParameters(_ notification: Notification) {
        permissionGuide.refresh()
        guard !cats.isEmpty else { return }
        recoverPanelPositions(in: NSScreen.screens.map(\.visibleFrame))
        refreshFullscreenVisibility(force: true)
    }

    func tick() {
        let now = ProcessInfo.processInfo.systemUptime
        links.poll(now)
        permissionGuide.poll(at: now)
        let pressed = links.blocked ? 0 : NSEvent.pressedMouseButtons
        input.reconcileMouseButtons(pressed)
        for pet in cats where pet.webView.trackingPress {
            pet.webView.reconcilePress(leftDown: pressed & 1 != 0, at: now)
        }
        if !links.blocked && now >= nextKeyCheck {
            nextKeyCheck = now + 0.5
            input.pollKeyboard(at: now)
        }
        settings.samplePartnerTyping()
        let streaming = obs?.hasRecentClient == true
        if streaming && now >= nextCapture {
            nextCapture = now + 0.1
            cats.first?.js("cat.captureOBS()")
        }
        if Date().timeIntervalSince(lastVisibilityCheck) >= 0.5 {
            lastVisibilityCheck = Date()
            refreshFullscreenVisibility()
        }
        altHeld = !links.blocked && NSEvent.modifierFlags.contains(.option)
        let recipients = cats.filter { (!manuallyHidden && !fullscreenHiddenCats.contains($0.index)) || (streaming && $0.isMain) }
        guard !links.blocked, !recipients.isEmpty else { previousPointer = nil; return }
        if deskControllerEnabled || self.tune["gamepadOn"] as? Bool == true { input.sampleController(at: now) }
        let pointer = NSEvent.mouseLocation
        let delta = previousPointer.map { CGPoint(x: pointer.x - $0.x, y: $0.y - pointer.y) } ?? .zero
        previousPointer = pointer
        for pet in recipients { updatePointer(for: pet, position: pointer, change: delta) }
    }

    func updatePointer(for pet: CatPanel, position: CGPoint, change: CGPoint) {
        var commands = [String]()
        let cursor = pet.pagePoint(screen: position)
        if cursor != pet.lastCursor {
            pet.lastCursor = cursor
            commands.append("cat.cursor(\(Int(cursor.x)),\(Int(cursor.y)))")
        }
        if change != .zero && !pet.webView.trackingPress { commands.append("cat.mouseMove(\(change.x),\(change.y))") }
        if let neighbor = friend(of: pet) {
            let projected = pet.pagePoint(screen: neighbor.headOnScreen)
            let difference = pet.lastFriend.map { abs($0.x - projected.x) + abs($0.y - projected.y) } ?? .infinity
            if difference > 2 {
                pet.lastFriend = projected
                commands.append("cat.friend(\(Int(projected.x)),\(Int(projected.y)))")
            }
        }
        if !commands.isEmpty { pet.js(commands.joined(separator: ";")) }
        if !pet.dragging { refreshCursor(pet) }
    }

    func installMouseMonitors() { input.watchMouse() }
    func reconcileMouseButtons(_ pressed: Int) { input.reconcileMouseButtons(pressed) }
    func handleKey(_ keyCode: Int, down: Bool, capturedMs: Int64? = nil) {
        input.key(keyCode, pressed: down, milliseconds: capturedMs)
    }
    func startKeyboardTap() { input.beginKeyboard() }
}
