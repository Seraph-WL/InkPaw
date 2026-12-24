import CoreGraphics

enum PeekSide: String {
    case left, right
    func inward(_ dx: CGFloat) -> CGFloat { self == .left ? dx : -dx }
}

struct DesktopPeek {
    let side: PeekSide
    let desktopOrigin: CGPoint
    let automatic: Bool
}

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
        guard let target = bestArea(for: frame, in: screens) else { return frame.origin }
        return CGPoint(x: max(target.minX, min(frame.minX, target.maxX - frame.width)),
                       y: max(target.minY, min(frame.minY, target.maxY - frame.height)))
    }

    static func bestArea(for frame: CGRect, in areas: [CGRect]) -> CGRect? {
        func overlap(_ area: CGRect) -> CGFloat {
            let shared = frame.intersection(area)
            return shared.isNull ? 0 : shared.width * shared.height
        }
        func distance(_ area: CGRect) -> CGFloat {
            let dx = max(0, area.minX - frame.midX, frame.midX - area.maxX)
            let dy = max(0, area.minY - frame.midY, frame.midY - area.maxY)
            return dx * dx + dy * dy
        }
        return areas.filter { !$0.isEmpty }.max(by: { a, b in
            let left = overlap(a), right = overlap(b)
            return left == right ? distance(a) > distance(b) : left < right
        })
    }

    // A pointer at a shared edge wins over the frame's largest intersection.
    // Otherwise a panel spanning adjacent displays remains free to straddle them.
    static func snap(for frame: CGRect, pointer: CGPoint, in areas: [CGRect]) -> (PeekSide, CGRect)? {
        guard let area = areas.first(where: { $0.contains(pointer) }) ?? bestArea(for: frame, in: areas) else { return nil }
        if pointer.x <= area.minX + 24 { return (.left, area) }
        if pointer.x >= area.maxX - 24 { return (.right, area) }
        if abs(frame.minX - area.minX) <= 8 { return (.left, area) }
        if abs(frame.maxX - area.maxX) <= 8 { return (.right, area) }
        return nil
    }

    static func peekOrigin(for frame: CGRect, side: PeekSide, on area: CGRect, occupied: [CGFloat]) -> CGPoint {
        let x = side == .left ? area.minX : area.maxX - frame.width
        let bottom = area.minY, top = max(bottom, area.maxY - frame.height)
        let ideal = min(top, max(bottom, frame.minY))
        // The web scene centers at most 184 points of visible head and paws.
        let gap = min(184, frame.height * 0.92) + 8
        let candidates = [ideal, bottom, top] + occupied.flatMap { [$0 - gap, $0 + gap] }
        func spacing(_ y: CGFloat) -> CGFloat {
            occupied.reduce(gap) { min($0, abs(y - $1)) }
        }
        let y = candidates.filter { (bottom...top).contains($0) }.max { a, b in
            let first = spacing(a), second = spacing(b)
            return first == second ? abs(a - ideal) > abs(b - ideal) : first < second
        }
        return CGPoint(x: x, y: y ?? ideal)
    }
}
