import CoreGraphics

enum PanelPlacement {
    static func origin(for frame: CGRect, in areas: [CGRect]) -> CGPoint {
        let screens = areas.filter { !$0.isEmpty }
        guard !screens.isEmpty else { return frame.origin }
        // The borderless view includes transparent padding. Keep the center of the scene
        // visible, including placements intentionally straddling adjoining monitors.
        let core = frame.insetBy(dx: frame.width * 0.20, dy: frame.height * 0.20)
        if [core.minX, core.midX, core.maxX].allSatisfy({ x in
            [core.minY, core.midY, core.maxY].allSatisfy { y in
                screens.contains { $0.contains(CGPoint(x: x, y: y)) }
            }
        }) { return frame.origin }
        func overlap(_ area: CGRect) -> CGFloat {
            let shared = frame.intersection(area)
            return shared.isNull ? 0 : shared.width * shared.height
        }
        func distance(_ area: CGRect) -> CGFloat {
            let dx = max(0, area.minX - frame.midX, frame.midX - area.maxX)
            let dy = max(0, area.minY - frame.midY, frame.midY - area.maxY)
            return dx * dx + dy * dy
        }
        guard let target = screens.max(by: { a, b in
            let left = overlap(a), right = overlap(b)
            return left == right ? distance(a) > distance(b) : left < right
        }) else { return frame.origin }
        return CGPoint(x: max(target.minX, min(frame.minX, target.maxX - frame.width)),
                       y: max(target.minY, min(frame.minY, target.maxY - frame.height)))
    }
}
