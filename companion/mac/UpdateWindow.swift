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
            let rect = NSRect(x:0,y:0,width:626,height:484)
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.userContentController.add(WeakScriptHandler(self),name:"update")
            let browser = WKWebView(frame:rect,configuration:config)
            web = browser
            let pane = NSWindow(contentRect:rect,styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
            pane.contentMinSize = NSSize(width:430,height:340)
            pane.isReleasedWhenClosed = false
            pane.delegate = self
            pane.level = .floating
            pane.contentView = browser
            pane.center()
            panel = pane
            browser.loadBundledPage("update-dialog")
        }
        if manual { NSApp.activate(ignoringOtherApps:true) }
        if manual || NSApp.isActive { panel?.makeKeyAndOrderFront(nil) }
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
