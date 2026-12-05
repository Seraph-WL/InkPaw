import Cocoa
import WebKit

final class WebCatView: WKWebView {
    weak var cat: CatPanel?
    var app: AppDelegate? { cat?.app }

    func pagePoint(_ event: NSEvent) -> CGPoint {
        let local = convert(event.locationInWindow, from: nil)
        return CGPoint(x: local.x - bounds.minX, y: isFlipped ? local.y - bounds.minY : bounds.maxY - local.y)
    }

    private enum Press {
        case stroke
        case move(anchorInWindow: CGPoint)
    }
    private var press: Press?

    override func hitTest(_ point: NSPoint) -> NSView? {
        frame.contains(point) ? self : nil
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func menu(for event: NSEvent) -> NSMenu? { nil }
    override func scrollWheel(with event: NSEvent) {}

    override func mouseMoved(with event: NSEvent) {
        guard let cat else { return }
        cat.app?.refreshCursor(cat)
    }

    override func rightMouseDown(with event: NSEvent) {
        app?.showMenu(event, in: self)
    }

    override func mouseDown(with event: NSEvent) {
        guard let cat, let owner = cat.app else { return }
        switch cat.hit {
        case "pet":
            press = .stroke
            owner.pet(cat, down: true, x: pagePoint(event).x)
        default:
            press = .move(anchorInWindow: event.locationInWindow)
            cat.dragging = true
            NSCursor.closedHand.set()
        }
    }

    override func mouseDragged(with event: NSEvent) {
        guard case let .move(anchor) = press, let panel = cat?.panel else { return }
        let pointer = panel.convertPoint(toScreen: event.locationInWindow)
        panel.setFrameOrigin(CGPoint(x: pointer.x - anchor.x, y: pointer.y - anchor.y))
    }

    override func mouseUp(with event: NSEvent) {
        guard let cat else { return }
        switch press {
        case .stroke:
            cat.app?.pet(cat, down: false, x: 0)
        case .move:
            cat.dragging = false
            cat.app?.saveOrigin(cat)
            cat.updateMouseTarget()
        case nil:
            break
        }
        press = nil
        cat.app?.refreshCursor(cat)
    }
}

// WebKit owns this adapter. Its callback must never keep the window alive.
final class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    private let receive: (WKUserContentController, WKScriptMessage) -> Void

    init(_ receiver: WKScriptMessageHandler) {
        receive = { [weak receiver] messages, payload in
            receiver?.userContentController(messages, didReceive: payload)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        receive(userContentController, message)
    }
}
