import AppKit
import WebKit

extension WKWebView {
    @discardableResult
    func loadBundledPage(_ name: String) -> Bool {
        guard let page = Bundle.main.url(forResource: name, withExtension: "html", subdirectory: "web") else {
            return false
        }
        loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        return true
    }
}

// The desktop panel stays nonactivating. A click in the one-time naming
// control can temporarily make it key without activating the application.
final class PetPanel: NSPanel {
    var acceptsName = false
    override var canBecomeKey: Bool { acceptsName }
    override var canBecomeMain: Bool { false }

    override func sendEvent(_ event: NSEvent) {
        if acceptsName, event.type == .leftMouseDown, let view = contentView as? WebCatView,
           view.cat?.hit == "welcome", !ignoresMouseEvents {
            makeKey()
            makeFirstResponder(view)
        }
        super.sendEvent(event)
    }
}

@MainActor
final class CatPanel: NSObject {
    // Diagnostics need the rendered head, including the camera's view offset.
    // A fixed pixel can fall on the chest as the seated pose breathes.
    static let projectedEyes = """
        (() => {
            if (!window.cat?.state?.ticks) return null;
            const eyes = K.V();
            if (!K.cat.art.eyeCenter(eyes)) return null;
            eyes.project(K.camera);
            return [Math.round((1 + eyes.x) * innerWidth / 2),
                    Math.round((1 - eyes.y) * innerHeight / 2)];
        })()
        """

    let index: Int
    weak var app: AppDelegate?
    let webView: WebCatView
    let panel: PetPanel
    private(set) var pageReady = false
    var hit = "none"
    var dragging = false
    var peek: DesktopPeek?
    var fullscreenPeekActive = false
    private var unlocked = false
    var lastFriend: CGPoint?
    var lastCursor = CGPoint(x: -1, y: -1)

    var isMain: Bool { index == 0 }
    var prefix: String { index > 0 ? "cat\(index + 1)." : "" }

    init(app: AppDelegate, index: Int, webDirectory: URL? = Bundle.main.resourceURL?.appendingPathComponent("web")) {
        self.index = index
        self.app = app

        let configuration = ModelResource.configuration(webDirectory: webDirectory)
        configuration.userContentController.addUserScript(WKUserScript(source: "window.inkPawWaitForCoat = true",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.suppressesIncrementalRendering = true
        webView = WebCatView(frame: .zero, configuration: configuration)
        panel = PetPanel(contentRect: .zero, styleMask: [.nonactivatingPanel, .borderless],
                        backing: .buffered, defer: false)
        super.init()

        if app.headless { panel.alphaValue = 0 }
        panel.contentView = webView
        panel.collectionBehavior = [.stationary, .ignoresCycle, .canJoinAllSpaces, .fullScreenAuxiliary]
        panel.level = app.alwaysOnTop ? NSWindow.Level(rawValue: NSWindow.Level.floating.rawValue + 1) : .normal
        panel.backgroundColor = .clear
        panel.isOpaque = false
        panel.hasShadow = false
        panel.hidesOnDeactivate = false
        panel.isMovable = false
        panel.becomesKeyOnlyIfNeeded = true

        webView.cat = self
        webView.underPageBackgroundColor = .clear
        webView.setValue(false, forKey: "drawsBackground")
        webView.autoresizingMask = [.height, .width]
        webView.navigationDelegate = self
        configuration.userContentController.add(WeakScriptHandler(self), name: "cat")
        updateMouseTarget()
        if !webView.loadBundledPage("index") { app.log("Missing bundled scene for panel \(index + 1)") }
    }

    func updateNamingFocus() {
        let enabled = isMain && app?.naming == true && app?.passesClicks == false && peek == nil
        if panel.acceptsName && !enabled {
            panel.makeFirstResponder(nil)
            if panel.isKeyWindow { panel.resignKey() }
        }
        panel.acceptsName = enabled
    }

    func updateMouseTarget() {
        updateNamingFocus()
        // The panel and the page must agree until mouse-up. Releasing
        // Option while pressing a prop must not invalidate the captured tap.
        guard !webView.trackingPress else { return }
        if pageReady, let held = app?.altHeld, held != unlocked {
            unlocked = held
            js("cat.unlock(\(held))")
        }
        let target: Bool
        switch hit {
        case "welcome": target = isMain && app?.onboarding == true && peek == nil
        case "peek": target = peek != nil
        case "pet", "drag", "desk", "cup", "lamp", "press", "mail": target = peek == nil
        default: target = false
        }
        let interactive = target && app?.passesClicks != true
        panel.ignoresMouseEvents = !interactive
    }

    func pagePoint(screen point: CGPoint) -> CGPoint {
        let frame = panel.frame
        return CGPoint(x: (point.x - frame.minX).rounded(), y: (frame.maxY - point.y).rounded())
    }

    var headOnScreen: CGPoint {
        let frame = panel.frame
        return CGPoint(x: frame.origin.x + 0.49 * frame.width, y: frame.origin.y + 0.64 * frame.height)
    }

    func js(_ script: String) {
        if pageReady { webView.evaluateJavaScript(script, completionHandler: nil) }
    }
}

extension CatPanel: WKScriptMessageHandler, WKNavigationDelegate {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let payload = message.body as? [String: Any] else { return }
        app?.catMessage(self, payload)
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        lastCursor = CGPoint(x: -1, y: -1)
        pageReady = true
        unlocked = false
        app?.pageLoaded(self)
        updateMouseTarget()
    }

    private func resetPage(_ reason: String) {
        pageReady = false
        if isMain { app?.setNaming(false) }
        hit = "none"
        webView.cancelPress()
        updateMouseTarget()
        app?.log("Panel \(index + 1): \(reason)")
    }

    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        resetPage(error.localizedDescription)
    }

    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        resetPage(error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        resetPage("Restarting scene after WebKit process exit")
        view.loadBundledPage("index")
    }
}
