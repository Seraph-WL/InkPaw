import AppKit
import WebKit
import QuartzCore
import ServiceManagement

@MainActor
final class SettingsWindow: NSObject {
    private weak var app: AppDelegate?
    private(set) var window: NSWindow?
    private(set) var view: WKWebView?
    private var closedGeneration=0
    private var partnerRequest: Task<Void, Never>?
    private var partnerLAN: PartnerLAN?
    private var shareTyping = false
    private var typedInInterval = false
    private var nextTypingSample: TimeInterval = 0
    // 2.1 saved a 720-point layout under InkPawCareWindow. The larger layout starts fresh once.
    private let frameName = "InkPawCareWorkspace"

    init(app: AppDelegate) {
        self.app = app
    }

    func show() {
        closedGeneration += 1
        let pane = window ?? openWorkspace()
        if pane.isMiniaturized { pane.deminiaturize(nil) }
        fit(pane)
        pane.ignoresMouseEvents = false
        if app?.headless == true {
            pane.orderFrontRegardless()
        } else {
            NSApp.activate(ignoringOtherApps: true)
            pane.makeKeyAndOrderFront(nil)
        }
        refresh()
        setPreviewOpen(true)
    }

    private var openingScreen: NSScreen? {
        NSScreen.screens.first { $0.frame.contains(NSEvent.mouseLocation) } ?? NSScreen.main
    }

    private func fit(_ window: NSWindow, centeredOn target: NSScreen? = nil) {
        guard let screen = target ?? window.screen ?? openingScreen else { return }
        let work = screen.visibleFrame
        let available = window.contentRect(forFrameRect: work).size
        window.contentMinSize = CGSize(width: min(420, available.width), height: min(360, available.height))
        var frame = window.frame
        frame.size.width = min(frame.width, work.width)
        frame.size.height = min(frame.height, work.height)
        if target != nil || !frame.intersects(work) {
            frame.origin = CGPoint(x: work.midX - frame.width / 2, y: work.midY - frame.height / 2)
        } else {
            frame.origin.x = min(max(work.minX, frame.minX), work.maxX - frame.width)
            frame.origin.y = min(max(work.minY, frame.minY), work.maxY - frame.height)
        }
        if frame != window.frame { window.setFrame(frame, display: false) }
    }

    private func setPreviewOpen(_ open: Bool) {
        view?.evaluateJavaScript("window.inkPreview?.setOpen(\(open))", completionHandler: nil)
    }

    private func openWorkspace() -> NSWindow {
        let size = CGSize(width: 1080, height: 720)
        let rect = CGRect(origin: .zero, size: size)
        let browser = WKWebView(frame: rect, configuration: ModelResource.configuration())
        let pane = NSWindow(contentRect: rect, styleMask: [.resizable, .closable, .titled, .miniaturizable, .fullSizeContentView],
                            backing: .buffered, defer: false)
        if app?.headless == true { pane.alphaValue = 0 }
        window = pane
        view = browser
        pane.delegate = self
        pane.titlebarAppearsTransparent = true
        pane.titleVisibility = .hidden
        pane.contentView = browser
        pane.title = InkLanguage.text("墨爪 · 养猫设置", defaults: app?.defaults ?? .standard)
        pane.animationBehavior = .none
        pane.isReleasedWhenClosed = false
        if pane.setFrameUsingName(frameName) { fit(pane) }
        else { fit(pane, centeredOn: openingScreen) }
        pane.setFrameAutosaveName(frameName)
        browser.uiDelegate = self
        browser.navigationDelegate = self
        browser.setValue(false, forKey: "drawsBackground")
        browser.configuration.userContentController.add(WeakScriptHandler(self), name: "settings")
        browser.loadBundledPage("settings")
        return pane
    }

    private func releaseMouseAndHide(_ pane: NSWindow) {
        pane.ignoresMouseEvents = true
        if pane.isVisible {
            pane.orderOut(nil)
            // WindowServer can otherwise retain the old input region until the next run-loop commit.
            CATransaction.flush()
        }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        releaseMouseAndHide(sender)
        return true
    }

    func windowWillClose(_ notification: Notification) {
        guard let pane = notification.object as? NSWindow else { return }
        // close() can bypass windowShouldClose. Relinquish the surface before saving or touching WebKit.
        releaseMouseAndHide(pane)
        pane.saveFrame(usingName: frameName)
        setPreviewOpen(false)
        closedGeneration += 1
        let generation=closedGeneration
        DispatchQueue.main.asyncAfter(deadline:.now()+8) { [weak self, weak pane] in
            guard let self, let pane, let view=self.view, self.closedGeneration==generation,
                  self.window===pane, !pane.isVisible, pane.attachedSheet==nil else { return }
            view.evaluateJavaScript("window.inkCareCanRelease?.() === true") { [weak self, weak pane, weak view] result,_ in
                guard let self, let pane, let view, result as? Bool==true, self.closedGeneration==generation,
                      self.window===pane, self.view===view, !pane.isVisible, pane.attachedSheet==nil,
                      self.partnerRequest==nil, self.partnerLAN==nil else { return }
                view.configuration.userContentController.removeScriptMessageHandler(forName:"settings")
                view.navigationDelegate=nil
                view.uiDelegate=nil
                pane.delegate=nil
                pane.contentView=nil
                self.view=nil
                self.window=nil
            }
        }
    }

    func windowDidBecomeKey(_ notification: Notification) {
        // The user may have approved or disabled a login item in System Settings.
        refresh()
    }

    func windowDidMiniaturize(_ notification: Notification) { setPreviewOpen(false) }
    func windowDidDeminiaturize(_ notification: Notification) { setPreviewOpen(window?.isVisible == true); refresh() }

    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void) {
        guard let window else {completionHandler(nil);return}
        let panel=NSOpenPanel()
        panel.beginSheetModal(for:window) { response in completionHandler(response == .OK ? panel.urls : nil) }
    }
    func refresh() {
        guard let window, window.isVisible, !window.isMiniaturized,
              let view, let app, let main = app.cats.first else { return }
        var prefs=app.options(for:main)
        prefs["appVersion"]=Bundle.main.inkPawVersion
        prefs["autoUpdate"]=app.updates.automatic
        prefs["update"]=app.updates.state.filter { $0.key != "notes" }
        prefs["language"]=InkLanguage.setting(app.defaults);prefs["systemLanguage"]=InkLanguage.system
        window.title=InkLanguage.text("墨爪 · 养猫设置",defaults:app.defaults)
        prefs["login"]=app.loginItem.settings
        prefs["netEaseAccessNeeded"] = !AXIsProcessTrusted() &&
            !NSRunningApplication.runningApplications(withBundleIdentifier:NetEasePlayback.bundle).isEmpty
        prefs["isMac"]=true;prefs["keyboardAccess"]=app.keyboardAllowed
        prefs["keyboardNeedsRestart"]=app.input.needsRestart
        if let server = app.links.server {
            prefs["agentInfo"] = ["port":Int(server.port),"token":server.token,"seen":app.links.connected.sorted()] as [String:Any]
        }
        prefs["pauseShortcut"] = app.links.shortcut
        if let cli = Bundle.main.url(forResource:"cli",withExtension:"js",subdirectory:"inkpaw-mcp") { prefs["agentPath"] = cli.path }
        prefs["obs"]=["url":app.obs?.url ?? "","error":app.obsError]
        prefs["catShelf"]=app.defaults.array(forKey:"catShelf") ?? []
        if let shortcut=app.defaults.dictionary(forKey:"hideShortcut"){prefs["hideShortcut"]=shortcut}
        prefs["scale"]=app.scale; prefs["coat2"]=app.coat2
        prefs["catCount"]=app.catCount; prefs["pairMode"]=app.pairMode; prefs["sleepAfter"]=app.sleepAfter
        guard let data=try? JSONSerialization.data(withJSONObject:prefs), let json=String(data:data,encoding:.utf8) else {return}
        view.evaluateJavaScript("initCare(\(json))",completionHandler:nil)
    }

    func receive(_ callback:String,_ object:[String:Any]) {
        guard let data=try? JSONSerialization.data(withJSONObject:object),let json=String(data:data,encoding:.utf8) else{return}
        view?.evaluateJavaScript("window."+callback+"?.("+json+")",completionHandler:nil)
    }

    func clearPartnerTyping() { typedInInterval = false }
    func notePartnerTyping() { if shareTyping { typedInInterval = true } }

    func samplePartnerTyping() {
        partnerLAN?.poll { receive("inkLanEvent", $0) }
        guard shareTyping else { return }
        let now = ProcessInfo.processInfo.systemUptime
        guard now >= nextTypingSample else { return }
        nextTypingSample = now + 2
        if typedInInterval { view?.evaluateJavaScript("window.inkPartners?.typing()", completionHandler: nil) }
        typedInInterval = false
    }

    private func partnerMessage(_ body: [String: Any], app: AppDelegate) -> Bool {
        if let m = body["partnerLan"] as? [String: Any], let id = m["id"] as? String, UUID(uuidString: id) != nil {
            if m["cmd"] as? String == "open" {
                do {
                    let room = try PartnerLAN(id: id); partnerLAN = room
                    receive("inkLanEvent", ["id":id,"type":"open","ip":room.address,"port":room.port])
                } catch { receive("inkLanEvent", ["id":id,"type":"error"]) }
            } else if let room = partnerLAN, room.id == id {
                if m["cmd"] as? String == "send" { room.send(m) }
                else if m["cmd"] as? String == "close" { partnerLAN = nil }
            }
            return true
        }
        if let sharing = body["partnerShareTyping"] as? Bool {
            shareTyping = sharing
            typedInInterval = false
            nextTypingSample = ProcessInfo.processInfo.systemUptime + 2
            return true
        }
        if let action = body["partnerMotion"] as? Int {
            let poses = ["friendtyping", "curious", "stretch", "squint", "yawn"]
            if poses.indices.contains(action) { app.main.js("cat.test('\(poses[action])')") }
            return true
        }
        guard let query = body["partnerChat"] as? [String: Any], let id = query["id"] as? String,
              UUID(uuidString: id) != nil else { return false }
        guard partnerRequest == nil else { receive("inkPartnersReply", ["id": id, "error": "busy"]); return true }
        partnerRequest = Task { [weak self] in
            defer { self?.partnerRequest = nil }
            do {
                let text = try await PartnerChat.reply(to: query)
                self?.receive("inkPartnersReply", ["id": id, "text": text])
            } catch {
                self?.receive("inkPartnersReply", ["id": id, "error": (error as? PartnerChat.Failure)?.message ?? "network"])
            }
        }
        return true
    }
    private func jsonString(_ value:String)->String {
        guard let data=try? JSONEncoder().encode(value) else{return "null"}
        return String(decoding:data,as:UTF8.self)
    }
    private func apply(_ values:[String:Any], app:AppDelegate) {
        let aliases=["eye":"eyeColor","board":"keyboardColor","through":"clickThrough","coat2":"cat2.coat"]
        let keys=["language","alwaysOnTop","laowuPair","deskKit","hideShortcut","deskColors","catShelf","keySound","keyVolume","powerSave","hoverOpacity","coat","coat2","eye","board","wardrobe","musicHeadphones","custom","opacity","sound","cup","privacy","festival","collar","pairMode","sleepAfter"]
        for key in keys {
            if let value=values[key] {app.defaults.set(value,forKey:aliases[key] ?? key)}
        }
        if values["hideFullscreen"] != nil || values["fullscreenPeek"] != nil {
            app.setFullscreenOptions(hide: values["hideFullscreen"] as? Bool, peek: values["fullscreenPeek"] as? Bool)
        }
        // The collection is already updated in the settings page and only read by that page.
        if let mode = values["inputMode"] as? String, ["rhythm","exact","paused"].contains(mode) {
            app.defaults.set(mode, forKey:"inputMode")
        }
        if let goal = values["focusGoal"] as? String {
            app.defaults.set(String(goal.prefix(while:{ !$0.isNewline }).prefix(120)), forKey:"focusGoal")
        }
        if let display = values["musicDisplay"] as? String, ["notes","title","lyrics"].contains(display) {
            app.defaults.set(display,forKey:"musicDisplay")
        }
        for key in ["musicEnabled","musicPhones","agentEnabled"] {
            if let value = values[key] as? Bool { app.defaults.set(value,forKey:key) }
        }
        if !Set(values.keys).isDisjoint(with:["inputMode","musicEnabled","musicDisplay","agentEnabled"]) { app.links.configure() }
        if values.count == 1, values["catShelf"] != nil { return }
        if let kit=values["deskKit"] as? [String:Any] {app.deskControllerEnabled=kit["controller"] as? String=="gamepad"}
        if values["alwaysOnTop"] != nil {
            for cat in app.cats {cat.panel.level=app.alwaysOnTop ? NSWindow.Level(rawValue:NSWindow.Level.floating.rawValue+1) : .normal}
        }
        if values["language"] != nil {app.stats.memoryChanged();app.statusItem?.button?.toolTip=InkLanguage.text("墨爪 · 点开养猫设置，右键打开菜单")}
        if let tune=values["tune"] as? [String:Any] {app.tune=tune;app.stats.memoryChanged()}
        if let through=values["through"] as? Bool {app.clickThrough=through}
        if let scale=values["scale"] as? Double {app.applyScale(CGFloat(min(2,max(0.4,scale))),keepOrigin:true)}
        if let count=values["catCount"] as? Int {app.setCatCount(count)}
        app.pushOptions()
        if (values["coat"] != nil || values["custom"] != nil), app.stats.window?.isVisible == true { app.stats.refresh() }
    }

    private func handle(_ body: [String: Any], app: AppDelegate) {
        if let enabled = body["autoUpdate"] as? Bool {
            app.updates.setAutomatic(enabled)
            refresh()
            return
        }
        if let action=body["toolAction"] as? String {
            guard window?.isVisible == true, window?.isMiniaturized == false,
                  let ids=body["clients"] as? [String] else {return}
            app.links.manageTools(action,clients:ids)
            return
        }
        switch body["systemAction"] as? String {
        case "checkUpdate": app.updateWindow.show(manual:true); return
        case "downloadInstaller":
            guard window?.isVisible == true, window?.isMiniaturized == false, let file=app.updates.installerURL else {return}
            NSWorkspace.shared.open(file)
            return
        case "reportIssue":
            if let url = URL(string: "https://github.com/Seraph-WL/InkPaw/issues/new") { NSWorkspace.shared.open(url) }
            return
        default: break
        }
        if partnerMessage(body, app: app) { return }
        if let action = body["careAction"] as? String {
            switch action {
            case "stats":
                guard window?.isVisible == true, window?.isMiniaturized == false else { return }
                if app.stats.window?.isMiniaturized == true { app.stats.window?.deminiaturize(nil) }
                app.stats.show()
            case "gif": app.main.js("cat.record(3)")
            case "pomodoro": app.pomodoro.toggle(); app.pushOptions()
            case "lineup": app.lineUp()
            case "resetPosition": app.resetPosition()
            default: break
            }
            return
        }
        if body["systemAction"] as? String=="musicAccess" {
            if let url = URL(string:"x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
                NSWorkspace.shared.open(url)
            }
            return
        }
        if body["systemAction"] as? String=="loginItems" {SMAppService.openSystemSettingsLoginItems();return}
        if let on=body["loginSwitch"] as? Bool {
            app.loginItem.set(on)
            refresh();return
        }
        if body["systemAction"] as? String=="privacy" {
            guard window?.isVisible == true, window?.isMiniaturized == false else { return }
            app.permissionGuide.show(.settings)
            return
        }
        if body["systemAction"] as? String=="restartInput" {
            if window?.isVisible == true, app.input.needsRestart, !app.links.paused { app.relaunch() }
            return
        }
        if let on=body["obsSwitch"] as? Bool{app.setOBS(on);return}
        if let action=body["shop"] as? String, action.count<=40 {app.main.js("cat.wardrobe("+jsonString(action)+")");return}
        if let id=body["catPreview"] as? Int {app.main.js("cat.preview(\(id))");return}
        if let values=body["prefs"] as? [String:Any] {apply(values,app:app);return}
        if body["wantProfileMemory"] as? Bool == true {app.main.js("cat.exportMemory()");return}
        if let memory=body["mergeMemory"] as? [String:Any], let data=try? JSONSerialization.data(withJSONObject:memory),
           data.count<=2*1024*1024, let json=String(data:data,encoding:.utf8) {app.main.js("cat.mergeMemory(\(json))");return}
        if let text=body["export"] as? String, text.utf8.count<=8*1024*1024 {
            let save=NSSavePanel(); save.nameFieldStringValue="墨爪养猫设置.json"
            if save.runModal() == .OK, let dest=save.url {try? text.write(to:dest,atomically:true,encoding:.utf8)}
            return
        }
        if let pose=body["photo"] as? String, ["sitting","squint","sleeping","yawn","annoy","curious","board"].contains(pose) {
            app.main.js("cat.photo('\(pose)')");return
        }
        if let changes = body["tune"] as? [String: Any] {
            app.tune = app.tune.merging(changes) { _, value in value }
            app.stats.memoryChanged()
            app.pushOptions()
        } else if let preset = body["preset"] as? [String: Any] {
            app.tune = preset
            app.stats.memoryChanged()
            app.pushOptions()
        } else if body["test"] as? String == "voice" {
            app.main.js("cat.test('voice')")
        }
    }
}

extension SettingsWindow: NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    func webView(_ browser: WKWebView, didFinish navigation: WKNavigation!) {
        refresh()
        if let pane = window { setPreviewOpen(pane.isVisible && !pane.isMiniaturized) }
    }

    func userContentController(_ sender: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let host = app,
              let request = message.body as? [String: Any] else { return }
        if request["dragSettings"] as? Bool == true {
            if let window, let event = NSApp.currentEvent, event.window === window, event.type == .leftMouseDown {
                window.performDrag(with: event)
            }
            return
        }
        handle(request, app: host)
    }
}
