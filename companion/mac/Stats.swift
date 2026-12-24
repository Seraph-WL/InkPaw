import AppKit
import WebKit

@MainActor
final class StatsWindow: NSObject {
    private weak var app: AppDelegate?
    private(set) var window: NSWindow?
    private(set) var view: WKWebView?
    private var ready = false
    private var openWeekly = false

    init(app: AppDelegate) {
        self.app = app
    }

    func show(weekly: Bool = false) {
        openWeekly = weekly
        if window == nil {
            let browser = WKWebView(frame: CGRect(origin: .zero, size: CGSize(width: 380, height: 720)))
            let card = NSWindow(contentRect: browser.bounds, styleMask: [.closable, .miniaturizable, .titled],
                                backing: .buffered, defer: false)
            view = browser
            window = card
            browser.navigationDelegate = self
            browser.configuration.userContentController.add(WeakScriptHandler(self), name: "stats")
            browser.setValue(false, forKey: "drawsBackground")
            card.contentView = browser
            card.isReleasedWhenClosed = false
            card.title = title
            card.center()
            browser.loadBundledPage("stats")
        }
        if window?.isMiniaturized == true { window?.deminiaturize(nil) }
        NSApp.activate(ignoringOtherApps: true)
        window?.makeKeyAndOrderFront(nil)
        if ready { refresh() }
    }

    private var title: String {
        InkLanguage.text("今日陪伴手账", defaults: app?.defaults ?? .standard)
    }

    func refresh() {
        app?.cats.first?.js("cat.saveMemory(); cat.portrait()")
        memoryChanged()
    }

    func memoryChanged() {
        guard ready, let app, window?.isVisible == true else { return }
        window?.title = title
        let custom = app.defaults.dictionary(forKey: "custom") ?? [:]
        let definition = custom["definition"] as? [String: Any] ?? custom
        var shape: [String: String] = [:]
        for key in ["species", "silhouette"] { shape[key] = definition[key] as? String }
        var profile: [String: Any] = ["coat": app.coat, "custom": shape, "tune": app.tune]
        if openWeekly {
            profile["weekly"] = true
            openWeekly = false
        }
        let arguments: [String: Any] = [
            "saved": app.memoryJSON,
            "language": InkLanguage.setting(app.defaults),
            "system": InkLanguage.system,
            "profile": profile
        ]
        view?.callAsyncJavaScript("initStats(JSON.parse(saved), language, system, profile)", arguments: arguments,
                                  in: nil, in: .page, completionHandler: nil)
    }

    func showPortrait(_ dataURL: String) {
        guard ready, dataURL.hasPrefix("data:image/png;base64,") else { return }
        view?.callAsyncJavaScript("showPortrait(url)", arguments: ["url": dataURL], in: nil, in: .page, completionHandler: nil)
    }
}

extension StatsWindow: WKNavigationDelegate, WKScriptMessageHandler {
    func webView(_ browser: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        refresh()
    }

    func userContentController(_ sender: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let request = message.body as? [String: Any] else { return }
        if let save = request["save"] as? [String: Any],
           let file = save["name"] as? String, let bytes = save["base64"] as? String {
            app?.saveToPictures(name: file, base64: bytes)
        } else if request["readWeekly"] as? Bool == true {
            app?.cats.first?.js("cat.readWeekly()")
        } else if request["refresh"] != nil {
            refresh()
        }
    }
}
