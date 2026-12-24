import AppKit

extension CatPanel {
    private func placePeek(_ side: PeekSide, on area: CGRect) {
        let occupied = app?.cats.compactMap { other -> CGFloat? in
            guard other !== self, other.peek?.side == side, area.intersects(other.panel.frame) else { return nil }
            return other.panel.frame.minY
        } ?? []
        panel.setFrameOrigin(PanelPlacement.peekOrigin(for: panel.frame, side: side, on: area, occupied: occupied))
    }

    func realignPeek(in areas: [CGRect]) {
        guard let peek, let area = PanelPlacement.bestArea(for: panel.frame, in: areas) else { return }
        placePeek(peek.side, on: area)
    }

    func enterPeek(automatic: Bool = false, side: PeekSide? = nil, area: CGRect? = nil, origin: CGPoint? = nil) {
        guard peek == nil, !dragging, !(isMain && app?.onboarding == true),
              let target = area ?? panel.screen?.visibleFrame ?? NSScreen.main?.visibleFrame else { return }
        let edge = side ?? (panel.frame.midX < target.midX ? .left : .right)
        peek = DesktopPeek(side: edge, desktopOrigin: origin ?? panel.frame.origin, automatic: automatic)
        placePeek(edge, on: target)
        updatePeekPage()
    }

    func leavePeek(restore: Bool = true) {
        guard let previous = peek else { return }
        peek = nil
        if restore {
            let frame = CGRect(origin: previous.desktopOrigin, size: panel.frame.size)
            panel.setFrameOrigin(PanelPlacement.origin(for: frame, in: NSScreen.screens.map(\.visibleFrame)))
        }
        updatePeekPage()
    }

    private func updatePeekPage() {
        hit = "none"
        lastCursor = CGPoint(x: -1, y: -1)
        updateMouseTarget()
        js("cat.peek(" + (peek.map { "'\($0.side.rawValue)'" } ?? "null") + ")")
    }

    func finishMove(from origin: CGPoint, pointer: CGPoint?) {
        let areas = NSScreen.screens.map(\.visibleFrame)
        if let pointer, !(isMain && app?.onboarding == true),
           let (side, area) = PanelPlacement.snap(for: panel.frame, pointer: pointer, in: areas) {
            enterPeek(side: side, area: area, origin: origin)
        } else {
            panel.setFrameOrigin(PanelPlacement.origin(for: panel.frame, in: areas))
            app?.saveOrigin(self)
        }
    }

    func reconcileFullscreenPeek(_ active: Bool) {
        guard !webView.trackingPress, active != fullscreenPeekActive else { return }
        // Dismissing a peek in fullscreen sticks until the next transition.
        fullscreenPeekActive = active
        if active { enterPeek(automatic: true) }
        else if peek?.automatic == true { leavePeek() }
    }
}

extension AppDelegate {
    var peeking: Bool { cats.contains { $0.peek != nil } }

    func togglePeek() {
        let restore = peeking
        for cat in cats {
            if restore { cat.leavePeek() } else { cat.enterPeek() }
        }
    }

    func setFullscreenOptions(hide: Bool?, peek: Bool?) {
        if let hide { defaults.set(hide, forKey: "hideFullscreen") }
        if let peek { defaults.set(peek, forKey: "fullscreenPeek") }
        if hide == true { defaults.set(false, forKey: "fullscreenPeek") }
        else if peek == true { defaults.set(false, forKey: "hideFullscreen") }
        refreshFullscreenVisibility(force: true)
    }
}
