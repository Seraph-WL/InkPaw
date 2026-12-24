import Cocoa
import WebKit

final class WebCatView: WKWebView {
    weak var cat: CatPanel?
    var app: AppDelegate? { cat?.app }

    func pagePoint(_ event: NSEvent) -> CGPoint {
        pagePoint(inWindow: event.locationInWindow)
    }

    private func pagePoint(inWindow point: CGPoint) -> CGPoint {
        let local = convert(point, from: nil)
        return CGPoint(x: local.x - bounds.minX, y: isFlipped ? local.y - bounds.minY : bounds.maxY - local.y)
    }

    private enum Press {
        case stroke(anchorInWindow: CGPoint)
        case pending(anchorInWindow: CGPoint, region: String)
        case move(anchorInWindow: CGPoint, desktopOrigin: CGPoint, fromPeek: Bool)
    }
    private var press: Press?
    private var releasedSince: TimeInterval?
    var trackingPress: Bool { press != nil }
    private func moved(_ event: NSEvent, from anchor: CGPoint) -> Bool {
        let point = event.locationInWindow
        return hypot(point.x - anchor.x, point.y - anchor.y) >= 5
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        if cat?.hit == "welcome", app?.onboarding == true, cat?.isMain == true {
            return super.hitTest(point)
        }
        return frame.contains(point) ? self : nil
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
        cancelPress()
        guard !owner.passesClicks else { return }
        let anchor = event.locationInWindow
        switch cat.hit {
        case "pet":
            press = .stroke(anchorInWindow: anchor)
            owner.pet(cat, down: true, x: pagePoint(event).x)
        case "welcome":
            if cat.isMain && owner.onboarding { super.mouseDown(with: event) }
        case "drag", "desk", "cup", "lamp", "press", "mail", "peek":
            press = .pending(anchorInWindow: anchor, region: cat.hit)
        default:
            break
        }
    }

    override func mouseDragged(with event: NSEvent) {
        guard let cat else { return }
        if case let .pending(anchor, region) = press, moved(event, from: anchor) {
            let fromPeek = region == "peek"
            let origin = cat.peek?.desktopOrigin ?? cat.panel.frame.origin
            if fromPeek {
                guard let side = cat.peek?.side, side.inward(event.locationInWindow.x - anchor.x) >= 10 else { return }
                cat.leavePeek(restore: false)
            }
            press = .move(anchorInWindow: anchor, desktopOrigin: origin, fromPeek: fromPeek)
            cat.dragging = true
            if cat.panel.isVisible { NSCursor.closedHand.set() }
        }
        guard case let .move(anchor, _, _) = press else {
            if press == nil && cat.hit == "welcome" { super.mouseDragged(with: event) }
            return
        }
        let pointer = cat.panel.convertPoint(toScreen: event.locationInWindow)
        cat.panel.setFrameOrigin(CGPoint(x: pointer.x - anchor.x, y: pointer.y - anchor.y))
    }

    // A hidden or reloaded window can lose its mouse-up. Allow a queued
    // up event to arrive before cancelling a stale press without a tap.
    func reconcilePress(leftDown: Bool, at now: TimeInterval) {
        guard trackingPress && !leftDown else { releasedSince = nil; return }
        guard let since = releasedSince else { releasedSince = now; return }
        if now - since >= 0.10 { cancelPress() }
    }

    func cancelPress() { finishPress(nil) }
    override func mouseUp(with event: NSEvent) {
        if !trackingPress && cat?.hit == "welcome" { super.mouseUp(with: event) }
        else { finishPress(event) }
    }

    private func finishPress(_ event: NSEvent?) {
        guard trackingPress, let cat else { return }
        switch press {
        case let .stroke(anchor):
            cat.app?.pet(cat, down: false, x: 0)
            if let event, event.clickCount == 2 && !moved(event, from: anchor) { cat.js("cat.tap('pet',2)") }
        case let .pending(anchor, region):
            if let event, !moved(event, from: anchor) {
                let tap = "cat.tap('\(region)',\(event.clickCount))"
                if region == "peek" {
                    cat.leavePeek()
                } else if region == "desk" {
                    // A short tap can fall between pointer polls. Resolve
                    // the pressed prop before release jitter crosses a key.
                    let point = pagePoint(inWindow: anchor)
                    cat.js("cat.cursor(\(point.x),\(point.y));\(tap)")
                } else {
                    cat.js(tap)
                }
            }
        case let .move(_, origin, fromPeek):
            cat.dragging = false
            let pointer = event.map { cat.panel.convertPoint(toScreen: $0.locationInWindow) }
            cat.finishMove(from: origin, pointer: fromPeek ? nil : pointer)
        case nil:
            break
        }
        press = nil
        releasedSince = nil
        cat.updateMouseTarget()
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
