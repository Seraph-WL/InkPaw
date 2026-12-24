import AppKit

// No window titles, pixels or accessibility queries. Use the frontmost
// System Settings process and window bounds only while its guide is open.
struct PermissionDesk {
    let front: Bool
    let area: CGRect
    let target: CGRect?
    let avoid: [CGRect]

    @MainActor static func current() -> PermissionDesk {
        let screens = NSScreen.screens
        let front = NSWorkspace.shared.frontmostApplication
        let settings = front?.bundleIdentifier == "com.apple.systempreferences"
        var frames: [CGRect] = []
        if settings, let pid = front?.processIdentifier, let primary = screens.first,
           let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],
                                                    kCGNullWindowID) as? [[String:Any]] {
            frames = windows.compactMap { info in
                guard info[kCGWindowOwnerPID as String] as? pid_t == pid,
                      info[kCGWindowLayer as String] as? Int == 0,
                      (info[kCGWindowAlpha as String] as? Double ?? 1) > 0,
                      let bounds = info[kCGWindowBounds as String] as? [String:Any],
                      let rect = CGRect(dictionaryRepresentation: bounds as CFDictionary),
                      rect.width > 180, rect.height > 100 else { return nil }
                return CGRect(x: rect.minX, y: primary.frame.maxY - rect.maxY, width: rect.width, height: rect.height)
            }
        }
        let main = frames.filter { $0.width >= 440 && $0.height >= 280 }.max {
            $0.width * $0.height < $1.width * $1.height
        }
        let work = main.flatMap { PanelPlacement.bestArea(for: $0, in: screens.map(\.visibleFrame)) }
            ?? screens.first(where: { $0.frame.contains(NSEvent.mouseLocation) })?.visibleFrame
            ?? NSScreen.main?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1024, height: 768)
        let own = NSApp.windows.filter { $0.isVisible && !($0.contentView is PermissionCard) }.map(\.frame)
        return PermissionDesk(front: settings, area: work, target: main, avoid: frames.filter { $0 != main } + own)
    }

    func frame(for size: CGSize) -> CGRect {
        let room = area.insetBy(dx: 10, dy: 10)
        let w = min(size.width,room.width), h = min(size.height,room.height)
        func rect(_ x: CGFloat, _ y: CGFloat) -> CGRect {
            CGRect(x: max(room.minX,min(x.rounded(),room.maxX-w)),
                   y: max(room.minY,min(y.rounded(),room.maxY-h)), width:w, height:h)
        }
        guard let target else {
            return front ? rect(room.minX,room.minY) : rect(room.midX - w/2,room.midY - h/2)
        }
        let middle = target.midX-w/2, level = target.midY-h/2
        let below = target.minY-h-10, above = target.maxY+10
        let left = target.minX-w-10, right = target.maxX+10
        let choices = [
            rect(middle,below), rect(right,level), rect(left,level), rect(middle,above),
            rect(target.minX,below), rect(target.maxX-w,below),
            rect(right,target.minY), rect(left,target.minY), rect(left,target.maxY-h), rect(right,target.maxY-h),
            rect(target.minX,above), rect(target.maxX-w,above)
        ]
        // On a short display prefer the sidebar over the permission switches.
        let list = target.divided(atDistance: min(220,target.width/3), from: .minXEdge).remainder
        func score(_ r: CGRect) -> CGFloat {
            func overlap(_ window: CGRect) -> CGFloat {
                let part = r.intersection(window)
                return part.isEmpty ? 0 : part.width*part.height
            }
            return overlap(list)*100 + overlap(target)*10 + avoid.reduce(0) { $0 + overlap($1) }
        }
        return choices.min { score($0) < score($1) }!
    }
}

@MainActor
struct PermissionSystem {
    let appURL: URL
    let temporary: Bool
    let open: (URL) -> Bool
    let reveal: (URL) -> Void
    let desk: () -> PermissionDesk
    let quit: () -> Void
    let restart: (URL, @escaping (Bool, Error?) -> Void) -> Void

    var requestAccess: () -> Void = {}
    enum InstallResult { case installed, cancelled, failed }
    var install: (@escaping (InstallResult) -> Void) -> Void = { $0(.failed) }

    static var live: Self {
        Self(appURL: Bundle.main.bundleURL.resolvingSymlinksInPath(), temporary: MacInstallLocation.isTemporary ||
                !Bundle.main.bundleURL.resolvingSymlinksInPath().path.hasPrefix("/Applications/"),
             open: { NSWorkspace.shared.open($0) },
             reveal: { NSWorkspace.shared.activateFileViewerSelecting([$0]) },
             desk: { PermissionDesk.current() }, quit: { NSApp.terminate(nil) },
             restart: { url, completion in
                 let config = NSWorkspace.OpenConfiguration()
                 config.createsNewApplicationInstance = true
                 NSWorkspace.shared.openApplication(at: url, configuration: config) { instance, error in
                     DispatchQueue.main.async { completion(instance != nil,error) }
                 }
             }, requestAccess: {
                 if !CGPreflightListenEventAccess() { _ = CGRequestListenEventAccess() }
             }, install: { done in
                 let source = Bundle.main.bundleURL
                 guard let identifier = Bundle.main.bundleIdentifier,
                       let target = try? AppInstallation.destination(in:InputPermissionGuide.applicationsURL, identifier:identifier) else {
                     let alert = NSAlert()
                     alert.messageText = InkLanguage.text(/*i18n*/ "应用程序中有多份墨爪，请先保留一份。")
                     alert.runModal()
                     done(.cancelled)
                     return
                 }
                 if NSWorkspace.shared.runningApplications.contains(where: {
                     $0.processIdentifier != ProcessInfo.processInfo.processIdentifier && $0.bundleIdentifier == identifier
                 }) {
                     let alert = NSAlert()
                     alert.messageText = InkLanguage.text(/*i18n*/ "请先退出正在运行的墨爪，再重试安装。")
                     alert.runModal()
                     done(.cancelled)
                     return
                 }
                 let replace = FileManager.default.fileExists(atPath:target.path)
                 if replace {
                     let alert = NSAlert()
                     alert.messageText = InkLanguage.text("应用程序中已有墨爪，要替换它吗？")
                     alert.informativeText = InkLanguage.text("保留现有设置和陪伴记录。")
                     alert.addButton(withTitle:InkLanguage.text("替换"))
                     alert.addButton(withTitle:InkLanguage.text("取消"))
                     guard alert.runModal() == .alertFirstButtonReturn else { done(.cancelled); return }
                 }
                 Task {
                     let copy = await Task.detached(priority:.userInitiated) {
                         try? AppInstallation.install(from:source,to:target,replace:replace)
                     }.value
                     guard let copy else { done(.failed); return }
                     let config = NSWorkspace.OpenConfiguration()
                     config.createsNewApplicationInstance = true
                     NSWorkspace.shared.openApplication(at:target,configuration:config) { instance,error in
                         let ok = error == nil && instance?.bundleURL?.standardizedFileURL == target.standardizedFileURL
                         copy.finish(launched:ok)
                         DispatchQueue.main.async { done(ok ? .installed : .failed) }
                     }
                 }
             })
    }
}

@MainActor
final class InputPermissionGuide {
    enum Source { case welcome, settings, installation }
    enum Stage { case missing, failed, rejected, dropped, restart, install, installFailed }
    static let privacyURL = URL(string:"x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")!
    static let applicationsURL = URL(fileURLWithPath: "/Applications", isDirectory: true)
    static let resumeKey = "resumeInputWelcome"

    private weak var app: AppDelegate?
    private let system: PermissionSystem
    private(set) var panel: NSPanel?
    private(set) var source: Source?
    private(set) var stage: Stage = .missing
    private var nextPoll: TimeInterval = 0
    private var moving = false
    private var dragging = false
    private var initiallyConnected = false
    private var layoutKey = ""
    private var uptime: TimeInterval { ProcessInfo.processInfo.systemUptime }

    init(app: AppDelegate, system: PermissionSystem) {
        self.app = app
        self.system = system
    }

    func showInstallation() {
        source = .installation
        stage = .install
        render(on: system.desk())
    }

    func show(_ from: Source) {
        guard let app, !system.temporary, !app.links.blocked else { return }
        if source != .welcome { source = from }
        if from == .welcome {
            // The OS may ask for Quit & Reopen before we can see the grant.
            app.defaults.set(true, forKey: Self.resumeKey)
        }
        openSettings()
    }

    private func openSettings() {
        guard let app, source != nil, source != .installation else { return }
        dragging = false
        initiallyConnected = app.keyboardAllowed
        nextPoll = 0
        if !initiallyConnected {
            stage = app.input.needsRestart ? .restart : .missing
            render(on:system.desk())
            if stage == .missing { system.requestAccess() }
        }
        let opened = system.open(Self.privacyURL)
        stage = opened ? .missing : .failed
        // A previously attached event tap can remain active after the user
        // removes the privacy entry. An explicit request must still offer
        // the file, but must not issue another permission prompt.
        if opened && app.keyboardAllowed && source != .settings { dismiss(); return }
        poll(at: uptime)
    }

    func poll(at now: TimeInterval) {
        guard let source, source != .installation, let app, now >= nextPoll else { return }
        nextPoll = now + 0.35
        if app.links.paused { dismiss(); return }
        if !app.keyboardAllowed { initiallyConnected = false }
        if app.keyboardAllowed && !initiallyConnected { dismiss(); return }
        if app.links.secure { panel?.orderOut(nil); return }
        guard !dragging else { return }
        let desk = system.desk()
        // TCC can show a system prompt or open Settings without a visible
        // window frame. Keep the draggable icon reachable in either case.
        if app.input.needsRestart { stage = .restart }
        else if stage == .restart { stage = .missing }
        render(on: desk)
    }

    func refresh() {
        guard let source else { return }
        if source == .installation { render(on: system.desk()) }
        else { nextPoll = 0; poll(at: uptime) }
    }

    func dismiss() {
        let prior = source
        stop()
        if prior == .welcome, let app {
            app.defaults.removeObject(forKey: Self.resumeKey)
            if !app.keyboardAllowed { app.cats.first?.js("cat.inputPermission(false,false)") }
        }
    }

    func stop() {
        source = nil
        panel?.orderOut(nil)
        panel = nil
        layoutKey = ""
        dragging = false
    }

    private func render(on desk: PermissionDesk) {
        guard let app else { return }
        let card: PermissionCard
        if let existing = panel?.contentView as? PermissionCard { card = existing }
        else {
            card = PermissionCard(url: system.appURL)
            let window = NSPanel(contentRect: .zero, styleMask: [.nonactivatingPanel,.borderless],
                                 backing: .buffered, defer: false)
            if app.headless { window.alphaValue = 0 }
            window.contentView = card
            window.backgroundColor = .clear
            window.isOpaque = false
            window.hasShadow = true
            window.hidesOnDeactivate = false
            window.isMovable = false
            window.isReleasedWhenClosed = false
            window.collectionBehavior = [.stationary,.ignoresCycle,.canJoinAllSpaces,.fullScreenAuxiliary]
            window.level = NSWindow.Level(rawValue: NSWindow.Level.floating.rawValue + 3)
            panel = window
            card.primary.target = self
            card.primary.action = #selector(primaryAction)
            card.secondary.target = self
            card.secondary.action = #selector(secondaryAction)
            card.close.target = self
            card.close.action = #selector(closeAction)
            card.onDrag = { [weak self] active in self?.dragging = active }
            card.onDrop = { [weak self] operation in
                guard let self, let source, source != .installation else { return }
                // The drop result describes the destination, not TCC permission.
                stage = operation.isEmpty ? .rejected : .dropped
                refresh()
            }
        }
        let width = min(398, desk.area.width - 20)
        let key = "\(stage):\(width):\(InkLanguage.setting(app.defaults)):\(InkLanguage.system)"
        if key != layoutKey {
            layoutKey = key
            card.configure(stage, width: width, defaults: app.defaults)
            panel?.title = card.heading.stringValue
        }
        var placement = desk.frame(for: card.fittingSize)
        // A file picker or authentication sheet may temporarily replace
        // Settings as the frontmost window. Don't jump to the screen centre.
        if source != .installation, desk.target == nil, let previous=panel?.frame,
           !previous.isEmpty, desk.area.contains(previous) {
            let stable = CGRect(x:previous.minX,y:previous.maxY-placement.height,
                                width:placement.width,height:placement.height)
            if desk.area.contains(stable) { placement=stable }
        }
        if panel?.frame != placement { panel?.setFrame(placement, display: true) }
        if panel?.isVisible == false { panel?.orderFrontRegardless() }
    }

    @objc private func primaryAction() {
        switch stage {
        case .install, .installFailed:
            guard !moving, let card = panel?.contentView as? PermissionCard else { return }
            moving = true
            card.primary.isEnabled = false
            card.close.isEnabled = false
            system.install { [weak self] result in
                guard let self else { return }
                moving = false
                if result == .installed { system.quit(); return }
                card.primary.isEnabled = true
                card.close.isEnabled = true
                stage = result == .cancelled ? .install : .installFailed
                refresh()
            }
        case .restart:
            guard app?.input.needsRestart == true else { refresh(); return }
            app?.relaunch()
        case .failed, .missing, .rejected, .dropped: openSettings()
        }
    }

    @objc private func secondaryAction() {
        if stage == .restart { openSettings() }
        else if source == .installation {
            if !system.open(Self.applicationsURL) { system.reveal(system.appURL) }
        } else { system.reveal(system.appURL) }
    }

    @objc private func closeAction() {
        let installation = source == .installation
        dismiss()
        if installation { system.quit() }
    }
}
