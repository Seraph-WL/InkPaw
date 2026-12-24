import AppKit
import WebKit

@MainActor
final class UpdateWindow: NSObject, NSWindowDelegate, WKScriptMessageHandler {
    private weak var app: AppDelegate?
    private(set) var panel: NSWindow?
    private var web: WKWebView?

    init(app: AppDelegate) { self.app = app }

    func show(manual: Bool) {
        guard let app else { return }
        if panel == nil {
            let detailed = ["available","ready","downloading"].contains(app.updates.state["status"] as? String ?? "")
            let rect = NSRect(x:0,y:0,width:detailed ? 626 : 476,height:detailed ? 360 : 160)
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.userContentController.add(WeakScriptHandler(self),name:"update")
            let browser = WKWebView(frame:rect,configuration:config)
            web = browser
            let pane = NSWindow(contentRect:rect,styleMask:[.titled,.closable],backing:.buffered,defer:false)
            if app.headless { pane.alphaValue = 0 }
            pane.isReleasedWhenClosed = false
            pane.delegate = self
            pane.level = .floating
            pane.contentView = browser
            pane.center()
            panel = pane
            browser.loadBundledPage("update-dialog")
        }
        if manual && !app.headless { NSApp.activate(ignoringOtherApps:true) }
        if !app.headless && (manual || NSApp.isActive) { panel?.makeKeyAndOrderFront(nil) }
        else { panel?.orderFrontRegardless() }
        if manual { app.updates.check() }
        refresh()
    }

    func refresh() {
        guard let app, let panel, panel.isVisible, let web else { return }
        panel.title = InkLanguage.text("软件更新",defaults:app.defaults)
        var data = app.updates.state
        data["autoUpdate"] = app.updates.automatic
        data["current"] = Bundle.main.inkPawVersion
        data["language"] = InkLanguage.setting(app.defaults)
        data["systemLanguage"] = InkLanguage.system
        web.callAsyncJavaScript("window.inkUpdateDialog?.(model)",arguments:["model":data],in:nil,in:.page) { _ in }
    }

    private func fit(compact:Bool, height:Int) {
        guard let panel else { return }
        let size = NSSize(width:compact ? 476 : 626, height:CGFloat(min(620,max(140,height))))
        let old = panel.frame
        var frame = panel.frameRect(forContentRect:NSRect(origin:.zero,size:size))
        guard old.size != frame.size else { return }
        frame.origin = NSPoint(x:round(old.midX-frame.width/2),y:round(old.midY-frame.height/2))
        panel.setFrame(panel.constrainFrameRect(frame,to:panel.screen),display:true)
    }

    func windowWillClose(_ notification: Notification) {
        app?.updates.later()
        web = nil
        panel = nil
    }

    func userContentController(_ controller: WKUserContentController,didReceive message:WKScriptMessage) {
        guard let app, message.webView === web, message.frameInfo.isMainFrame,
              let body = message.body as? [String:Any], let action = body["action"] as? String else { return }
        if action == "init" { refresh(); return }
        guard panel?.isVisible == true else { return }
        switch action {
        case "fit":
            if let compact = body["compact"] as? Bool, let height = body["height"] as? Int {
                fit(compact:compact,height:height)
            }
        case "check": app.updates.check()
        case "auto": if let enabled = body["enabled"] as? Bool { app.updates.setAutomatic(enabled) }
        case "download": app.updates.downloadOffer()
        case "cancel": app.updates.cancelDownload()
        case "install": app.updates.install()
        case "skip": app.updates.skip(); panel?.close()
        case "quitInstall": app.updates.deferInstall(); panel?.close()
        case "close": panel?.close()
        default: break
        }
    }
}
