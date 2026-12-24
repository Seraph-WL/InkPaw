import AppKit
import ServiceManagement
import WebKit

// Only local views receive actions. The fake desktop records every external
// request, including Finder, System Settings, relaunch and quit.
@MainActor private final class Desktop {
    var opened = [URL](), revealed = [URL](), restarted = [URL]()
    var quit = 0, requests = 0, installs = 0
    var cancelInstall = false
    var launchSuccess = true
    var success = true
    var front = true
    var target = CGRect(x:-1900,y:90,width:704,height:682)
    let area = CGRect(x:-2400,y:0,width:1440,height:900)
    func system(temporary: Bool = false) -> PermissionSystem {
        PermissionSystem(appURL: Bundle.main.bundleURL, temporary: temporary,
            open: { self.opened.append($0); return self.success },
            reveal: { self.revealed.append($0) },
            desk: { PermissionDesk(front:self.front,area:self.area,target:self.front ? self.target : nil,avoid:[]) },
            quit: { self.quit += 1 },
            restart: { url, completion in self.restarted.append(url); completion(self.launchSuccess,nil) },
            requestAccess:{ self.requests += 1 },install:{ done in self.installs += 1; done(self.cancelInstall ? .cancelled : self.success ? .installed : .failed) })
    }
}

@main @MainActor
private enum PermissionCheck {
    struct Failure: Error { let reason: String }

    static func expect(_ result: Bool, _ reason: String) throws {
        if !result { throw Failure(reason: reason) }
    }

    static func wait(_ reason: String, until condition: () async throws -> Bool) async throws {
        for _ in 0..<160 {
            if try await condition() { return }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        throw Failure(reason: reason)
    }

    static func click(_ button: NSButton) throws {
        guard let action = button.action, NSApp.sendAction(action,to:button.target,from:button) else {
            throw Failure(reason:"no action on " + button.title)
        }
    }

    static func pictures(_ guide: InputPermissionGuide, defaults: UserDefaults, name: String) throws {
        guard let panel = guide.panel, let card = panel.contentView as? PermissionCard else {
            throw Failure(reason:name + " not presented")
        }
        var titles = Set<String>()
        for lang in ["zh","en","ja","zh-TW","ko"] {
            defaults.set(lang,forKey:"language")
            guide.refresh()
            try expect(guide.panel === panel, "changing language created a duplicate guide")
            titles.insert(card.heading.stringValue)
            for child in card.subviews {
                try expect(card.bounds.contains(child.frame), "\(name) \(lang) clipped \(child)")
            }
            try expect(!card.primary.frame.intersects(card.secondary.frame) && !card.close.frame.intersects(card.heading.frame),
                       "\(name) \(lang) overlapping controls")
            guard let out = ProcessInfo.processInfo.environment["PERMISSION_SHOTS"] else { continue }
            let folder = URL(fileURLWithPath: out, isDirectory:true)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories:true)
            for (theme,appearance) in [("light",NSAppearance.Name.aqua),("dark",.darkAqua)] {
                panel.appearance = NSAppearance(named: appearance)
                card.needsDisplay = true
                card.layoutSubtreeIfNeeded()
                let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(card.bounds.width*2),
                    pixelsHigh:Int(card.bounds.height*2),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,
                    isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
                bitmap.size = card.bounds.size
                card.cacheDisplay(in:card.bounds,to:bitmap)
                guard let data = bitmap.representation(using:.png,properties:[:]), data.count > 1200 else {
                    throw Failure(reason:"empty guide")
                }
                try data.write(to:folder.appendingPathComponent("\(name)-\(lang)-\(theme).png"))
            }
        }
        try expect(titles.count == 5, "\(name) missing localization: \(titles)")
        defaults.set("zh",forKey:"language")
        guide.refresh()
    }

    static func verifyDrag(_ card: PermissionCard, install: Bool = false) throws {
        let mouse = { (r: CGRect) in CGPoint(x:r.midX, y:r.midY) }
        for area in [card.icon.frame,card.heading.frame,card.detail.frame,CGRect(x:78,y:28,width:4,height:8)] {
            let point = mouse(area)
            let hit = card.hitTest(card.convert(point,to:card.superview))
            try expect(hit === card,"title, text, icon and whitespace start a drag")
            guard let item = card.draggingItem(at:point), let writer = item.item as? NSURL else {
                throw Failure(reason:"missing URL pasteboard writer")
            }
            let board = NSPasteboard.withUniqueName()
            defer { board.releaseGlobally() }
            try expect(board.writeObjects([writer]),"private drag pasteboard")
            let files = board.readObjects(forClasses: [NSURL.self],options:[.urlReadingFileURLsOnly:true]) as? [URL]
            try expect(board.types?.contains(.fileURL) == true && files?.count == 1 &&
                       files?.first?.standardizedFileURL == Bundle.main.bundleURL.standardizedFileURL &&
                       item.draggingFrame.width > card.bounds.width/2 && item.draggingFrame.contains(point),
                       "drag keeps the grip point and carries one actual bundle")
        }
        for button in [card.primary,card.secondary,card.close] {
            let point=card.convert(mouse(button.frame),to:card.superview)
            try expect(card.hitTest(point) === button, "buttons stay clickable")
        }
        let mask=card.operations(for:.outsideApplication)
        try expect(card.operations(for:.withinApplication).isEmpty && !mask.contains(.move) &&
                   mask == (install ? .copy : [.copy,.link,.generic]),"system and installer masks differ")
    }

    static func loginPolicy() async throws {
        let domain="local.inkpaw.logincheck."+UUID().uuidString
        let defaults=UserDefaults(suiteName:domain)!
        defer { defaults.removePersistentDomain(forName:domain) }
        var state:SMAppService.Status = .notFound
        var attempts=0
        let item=LoginItem(defaults:defaults,available:true,status:{state},change:{ enabled in
            attempts+=1
            if attempts==1 { throw CocoaError(.fileWriteUnknown) }
            state=enabled ? .enabled : .notRegistered
        })
        defaults.set(true, forKey:"onboarded")
        item.noteFirstLaunch()
        try expect(!item.applyInitialDefault() && attempts==0,"do not infer consent from an existing profile")
        defaults.removeObject(forKey:"onboarded")
        item.noteFirstLaunch()
        try expect(DesktopPreferences.isNewProfile(defaults),"pending login default does not skip onboarding")
        defaults.set(0.90, forKey:"catScale")
        try expect(item.applyInitialDefault() && !defaults.bool(forKey:LoginItem.initialized) && attempts==0,"not found is retryable")
        state = .notRegistered
        var refreshed=false
        item.startDefaultRegistration { refreshed=true }
        try expect(attempts==1 && !defaults.bool(forKey:LoginItem.initialized),"transient register failure is not a choice")
        try await wait("delayed login registration") { refreshed }
        try expect(state == .enabled && attempts==2 && defaults.bool(forKey:LoginItem.initialized),"retry registers the freshly installed copy")
        item.set(false)
        try expect(!item.applyInitialDefault() && attempts==3 && state == .notRegistered,"manual off survives restart")
        defaults.removeObject(forKey:LoginItem.initialized)
        defaults.removeObject(forKey:"catScale")
        item.noteFirstLaunch()
        state = .requiresApproval
        try expect(!item.applyInitialDefault() && attempts==3 && item.settings["approval"] as? Bool == true &&
                   item.settings["on"] as? Bool == false,"pending approval is not reported as active")
        defaults.removeObject(forKey:LoginItem.initialized)
        item.noteFirstLaunch()
        state = .notRegistered
        try expect(!item.applyInitialDefault() && attempts==4 && state == .enabled,"first launch registers by default")
        state = .notRegistered
        try expect(!item.applyInitialDefault() && attempts==4,"external opt-out survives launch")
        state = .enabled
        let stuck = LoginItem(defaults:defaults,available:true,status:{state},change:{_ in})
        stuck.set(false)
        try expect(stuck.settings["on"] as? Bool == true && stuck.settings["status"] as? String != "", "failed manual removal must be visible")
        state = .notRegistered
        try expect(stuck.settings["status"] as? String == "", "clear a stale error after the OS applies the requested state")
        print("PASS first-launch login, temporary failure, retry, pending approval and manual opt-out")
    }

    static func placement() throws {
        let area = CGRect(x:-1600,y:-200,width:1600,height:1000)
        let pane = CGRect(x:-1120,y:-160,width:640,height:920)
        let beside = CGRect(x:-1580,y:-160,width:425,height:920)
        let size = CGSize(width:398,height:128)
        for neighbor in [beside,beside.offsetBy(dx:1130,dy:0)] {
            let desk = PermissionDesk(front:true,area:area,target:pane,avoid:[neighbor])
            let guide = desk.frame(for:size)
            try expect(area.contains(guide) && !guide.intersects(neighbor) && !guide.intersects(pane),
                       "avoid side-by-side windows on a left-hand display")
        }
        let tight = PermissionDesk(front:true,area:area,target:area,avoid:[]).frame(for:size)
        try expect(area.contains(tight) && tight.minX == area.minX+10, "full display prefers sidebar")
        try expect(MacInstallLocation.isTemporary, "test bundle lives in a temporary directory")
        for path in ["/private/tmp/InkPaw.app", "/private/var/folders/xx/T/InkPaw.app",
                     "/Users/Test/.Trash/InkPaw.app","/other/AppTranslocation/hash/d/InkPaw.app"] {
            try expect(MacInstallLocation.transient(path:path,readOnly:false,local:true,removable:false),path)
        }
        try expect(MacInstallLocation.transient(path:"/Volumes/InkPaw/InkPaw.app",readOnly:true,local:true,removable:false),
                   "read-only volume")
        try expect(!MacInstallLocation.transient(path:"/Users/Test/My Apps/InkPaw.app",readOnly:false,local:true,removable:false),
                   "a persistent installation need not live in /Applications")
        print("PASS adjacent displays, window avoidance, temporary and persistent locations")
    }

    static func installer() throws {
        let domain = "local.inkpaw.installtest." + UUID().uuidString
        let defaults = UserDefaults(suiteName:domain)!
        defer { defaults.removePersistentDomain(forName:domain) }
        let desk = Desktop()
        let app = AppDelegate(defaults:defaults,permissionSystem:desk.system(temporary:true),headless:true)
        var loginCalls = 0
        app.loginItem = LoginItem(defaults:defaults,available:false,status:{ loginCalls+=1;return .notRegistered },
                                  change:{ _ in loginCalls+=1 })
        app.applicationDidFinishLaunching(Notification(name:NSApplication.didFinishLaunchingNotification))
        let guide = app.permissionGuide
        let card = guide.panel!.contentView as! PermissionCard
        try expect(guide.source == .installation && app.cats.isEmpty && !app.onboarding && app.statusItem==nil,
                   "DMG launch shows installation only")
        app.loginItem.applyInitialDefault()
        app.loginItem.set(true)
        app.loginItem.set(false)
        try expect(app.loginItem.settings["disabled"] as? Bool == true && loginCalls==0, "no login service access")
        try expect((defaults.persistentDomain(forName:domain) ?? [:]).isEmpty && desk.opened.isEmpty && desk.revealed.isEmpty,
                   "no persisted defaults, automatic folder or settings actions")
        try verifyDrag(card,install:true)
        try pictures(guide,defaults:defaults,name:"install")
        desk.cancelInstall=true
        try click(card.primary)
        try expect(guide.stage == .install && card.primary.isEnabled && card.close.isEnabled && desk.quit==0, "cancelling replacement never reports a copy failure")
        desk.cancelInstall=false
        desk.success=false
        try click(card.primary)
        try expect(desk.installs == 2 && guide.stage == .installFailed,"copy failure keeps drag fallback")
        try click(card.secondary)
        try expect(desk.opened == [InputPermissionGuide.applicationsURL] && desk.revealed == [Bundle.main.bundleURL],"folder fallback")
        desk.success=true
        try click(card.primary)
        try expect(desk.quit == 1 && desk.installs == 3,"verified launch exits source")
        try click(card.close)
        try expect(desk.quit==2 && guide.panel==nil && desk.restarted.isEmpty,"closing exits only the temporary copy")
        app.applicationWillTerminate(Notification(name:NSApplication.willTerminateNotification))
        print("PASS installation-only launch, actual app payload, no profiles, updates or login writes")
    }

    static func relaunch() throws {
        let domain = "local.inkpaw.resumetest." + UUID().uuidString
        let defaults = UserDefaults(suiteName:domain)!
        defer { defaults.removePersistentDomain(forName:domain) }
        let desk = Desktop()
        defaults.set(0.8, forKey:"catScale")
        defaults.set(true, forKey:InputPermissionGuide.resumeKey)
        for resume in [true,false] {
            let app = AppDelegate(defaults: defaults,permissionSystem:desk.system(),headless:true)
            app.statusReports=false
            app.manuallyHidden=true
            app.loadDesktopPanels()
            try expect(resume == app.onboarding && app.permissionGuide.panel==nil, "resume welcome only once, without automatic permission UI")
            app.main.webView.configuration.userContentController.removeScriptMessageHandler(forName:"cat")
            app.main.webView.navigationDelegate=nil
            app.main.webView.stopLoading()
            app.main.panel.orderOut(nil)
        }
        try expect(desk.opened.isEmpty && desk.revealed.isEmpty, "no permission actions on relaunch")
        defaults.removePersistentDomain(forName:domain)
        for pass in 0...2 {
            let host = AppDelegate(defaults:defaults,permissionSystem:desk.system(),headless:true)
            host.statusReports = false
            host.manuallyHidden = true
            host.loadDesktopPanels()
            try expect(host.onboarding == (pass < 2), "interrupted first launch resumes until skipped or completed")
            if pass == 1 { host.catMessage(host.main, ["onboarded":true]) }
            host.main.webView.navigationDelegate = nil
            host.main.webView.stopLoading()
            host.main.panel.orderOut(nil)
        }
        print("PASS single welcome resumption after permission relaunch and interrupted launch")
    }

    static func permission() async throws {
        let domain = "local.inkpaw.guidetest." + UUID().uuidString
        let defaults = UserDefaults(suiteName:domain)!
        defer { defaults.removePersistentDomain(forName:domain) }
        let desk = Desktop()
        let app = AppDelegate(defaults:defaults,permissionSystem:desk.system(),headless:true)
        app.statusReports=false
        app.loginItem=LoginItem(defaults:defaults,status:{.notRegistered},change:{_ in})
        app.input.recordKeyboardAccess(authorized:false,attached:false)
        app.loadDesktopPanels()
        let pet=app.main, guide=app.permissionGuide
        try expect(pet.panel.alphaValue == 0, "invisible test pet")
        defer { guide.stop(); pet.panel.orderOut(nil); app.settings.window?.orderOut(nil) }
        try await wait("bundled first run") {
            guard pet.pageReady else { return false }
            return try await pet.webView.evaluateJavaScript("document.querySelector('#welcome-permission').offsetWidth>0") as? Bool == true
        }
        try expect(guide.panel == nil && desk.opened.isEmpty && app.onboarding,"ordinary launch must never prompt")
        try expect(!app.updates.canCheckInBackground(), "first run must not show the updater while awaiting permission")
        _=try await pet.webView.evaluateJavaScript("document.querySelector('#welcome-permission').click();1")
        try await wait("welcome opens the simulated input pane") { guide.panel?.isVisible == true }
        let panel=guide.panel!, card=panel.contentView as! PermissionCard
        try expect(!panel.isKeyWindow && !panel.canBecomeKey && !panel.frame.intersects(desk.target), "nonactivating guide beside pane")
        try expect(desk.opened == [InputPermissionGuide.privacyURL] && desk.revealed.isEmpty,
                   "first action must only open input monitoring")
        try expect(defaults.bool(forKey:InputPermissionGuide.resumeKey),"allow a single system restart during first-run permission")
        try verifyDrag(card)
        try pictures(guide,defaults:defaults,name:"input")
        let frame = panel.frame
        card.onDrag?(true)
        desk.target.origin.x+=90
        guide.refresh()
        try expect(frame == panel.frame, "do not move the source while dragging")
        card.onDrag?(false)
        card.onDrop?([])
        try expect(guide.stage == .rejected && !app.keyboardAllowed,"rejected drop shows add instructions")
        try pictures(guide,defaults:defaults,name:"rejected")
        card.onDrop?(.link)
        try expect(guide.stage == .dropped && !app.keyboardAllowed,"drop alone does not imply permission")
        try pictures(guide,defaults:defaults,name:"dropped")
        desk.target.origin.x-=90
        guide.show(.welcome)
        defaults.set("en",forKey:"language")
        app.pushOptions()
        try await wait("live welcome and guide language change") {
            let title = try await pet.webView.evaluateJavaScript("document.getElementById('welcome-hint').textContent") as? String
            return title == InkLanguage.text("先开启输入监控，再敲 3 下",defaults:defaults)
                && card.heading.stringValue == InkLanguage.text("在「输入监控」中打开墨爪",defaults:defaults)
        }
        try click(card.primary)
        try expect(guide.panel===panel && desk.opened.count==3,"one helper even on repeat")
        let fixedPosition=panel.frame
        desk.front=false
        guide.refresh()
        try expect(panel.frame==fixedPosition,"a file picker cannot push the guide to centre screen")
        try expect(panel.isVisible && desk.requests==3,"registration and guide survive system prompt")
        desk.front=true
        desk.target.origin.x-=280
        guide.refresh()
        try expect(panel.isVisible && !panel.frame.intersects(desk.target),"follow settings window")
        try click(card.secondary)
        try expect(desk.revealed == [Bundle.main.bundleURL],"Finder only after explicit click")
        try click(card.close)
        try expect(guide.panel==nil && !defaults.bool(forKey:InputPermissionGuide.resumeKey),"explicit dismissal")
        _=try await pet.webView.evaluateJavaScript("document.querySelector('#welcome-permission').click();1")
        try await wait("reopen helper") { guide.source == .welcome }
        _=try await pet.webView.evaluateJavaScript("document.querySelector('#welcome-skip').click();1")
        try await wait("skip dismisses the helper") { guide.panel==nil && !app.onboarding }
        try expect(defaults.bool(forKey:"onboarded") && !defaults.bool(forKey:InputPermissionGuide.resumeKey),"skip persists")

        app.settings.show()
        try expect(app.settings.window?.alphaValue == 0, "invisible settings probe")
        let settings=app.settings.view!
        try await wait("settings control") {
            (try? await settings.evaluateJavaScript("document.readyState==='complete' && !!window.initCare && care.isMac")) as? Bool == true
        }
        _=try await settings.evaluateJavaScript("document.getElementById('check-update').click();1")
        try await wait("settings opens independent update window") {
            guard let pane = app.updateWindow.panel, pane.isVisible, pane.level == .floating,
                  let view = pane.contentView as? WKWebView else { return false }
            return (try? await view.evaluateJavaScript("!!window.inkUpdateDialog && !document.body.hidden")) as? Bool == true
        }
        let dialog = app.updateWindow.panel!.contentView as! WKWebView
        for (state,width) in [("current",476),("available",626),("ready",626),("current",476)] {
            let model = "window.inkUpdateDialog({status:'\(state)',version:'1.0.1',current:'1.0.0',language:'zh',autoUpdate:true,notes:'## InkPaw'});1"
            _=try await dialog.evaluateJavaScript(model)
            try await wait("native size follows "+state) {
                let fits = try await dialog.evaluateJavaScript("innerWidth===\(width) && Math.abs(document.querySelector('main').getBoundingClientRect().height-innerHeight)<2")
                return fits as? Bool == true && (state != "current" || dialog.frame.height<180)
            }
        }
        _=try await dialog.evaluateJavaScript("document.getElementById('auto').click();1")
        try await wait("auto preference from update dialog") {
            guard !app.updates.automatic else { return false }
            return try await settings.evaluateJavaScript("!document.getElementById('auto-update').checked") as? Bool == true
        }
        _=try await settings.evaluateJavaScript("document.getElementById('auto-update').click();1")
        try await wait("auto preference from settings") {
            try await dialog.evaluateJavaScript("document.getElementById('auto').checked") as? Bool == true
        }
        _=try await dialog.evaluateJavaScript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));1")
        try await wait("Escape closes update window") { app.updateWindow.panel == nil }
        print("PASS native update window, settings bridge, bidirectional preferences and Escape")
        desk.success=false
        _=try await settings.evaluateJavaScript("document.querySelector('#keyboard-access').click();1")
        try await wait("settings fallback") { guide.stage == .failed && guide.panel?.isVisible == true }
        try pictures(guide,defaults:defaults,name:"fallback")
        let second = guide.panel!.contentView as! PermissionCard
        desk.success=true
        try click(second.primary)
        app.input.recordKeyboardAccess(authorized:true,attached:false)
        try expect(guide.stage == .restart && desk.restarted.isEmpty,"granted but tap not ready")
        try await wait("settings offers explicit restart") {
            try await settings.evaluateJavaScript("!document.getElementById('keyboard-restart').hidden") as? Bool == true
        }
        try pictures(guide,defaults:defaults,name:"restart")
        desk.launchSuccess = false
        try click(second.primary)
        try expect(!app.relaunchInFlight && desk.quit==0,"retry if Launch Services cannot start a replacement")
        desk.launchSuccess = true
        try click(second.primary)
        try click(second.primary)
        try expect(desk.restarted == [Bundle.main.bundleURL, Bundle.main.bundleURL] && desk.quit==1,
                   "only one restart even when both permission controls are clicked")
        app.input.recordKeyboardAccess(authorized:true,attached:true)
        try expect(guide.panel == nil && app.keyboardAllowed,"success closes the helper")
        try await wait("settings updates the connected state") {
            try await settings.evaluateJavaScript("care.keyboardAccess && document.getElementById('keyboard-restart').hidden") as? Bool == true
        }
        guide.show(.settings)
        try expect(guide.panel?.isVisible == true,"explicit settings help remains available with cached permission")
        guide.dismiss()
        app.input.recordKeyboardAccess(authorized:false,attached:false)
        try expect(guide.panel==nil,"revocation must not automatically reopen a guide")
        guide.show(.settings)
        guide.poll(at:ProcessInfo.processInfo.systemUptime+181)
        try expect(guide.panel?.isVisible == true,"guide stays available until grant, close or pause")
        guide.show(.settings)
        app.links.togglePause()
        let before=desk.opened
        guide.show(.settings)
        try expect(guide.panel==nil && desk.opened==before && app.links.paused,"pause remains private")
        print("PASS real welcome and settings bridges, drag payload, five languages, two themes, retry, close, pause and grant")
    }

    static func main() {
        let application = NSApplication.shared
        application.setActivationPolicy(.accessory)
        Task { @MainActor in
            do { try placement(); try await loginPolicy(); try installer(); try relaunch(); try await permission(); exit(0) }
            catch { fputs("FAIL \(error)\n",stderr); exit(1) }
        }
        application.run()
    }
}
