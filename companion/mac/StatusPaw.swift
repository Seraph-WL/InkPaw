import AppKit

// All marks use the same 128-unit drawing. AppKit supplies the backing scale
// for the template image, including when the menu bar moves between displays.
enum StatusPaw: CaseIterable {
    case online, waiting, resting

    static func drawPrint(fill: NSColor?, edge: NSColor? = nil, width: CGFloat = 3) {
        let pad = NSBezierPath()
        pad.move(to: NSPoint(x: 47.5, y: 72.2))
        pad.curve(to: NSPoint(x: 64, y: 58.6), controlPoint1: NSPoint(x: 47.5, y: 65), controlPoint2: NSPoint(x: 54.3, y: 58.6))
        pad.curve(to: NSPoint(x: 80.5, y: 72.2), controlPoint1: NSPoint(x: 73.7, y: 58.6), controlPoint2: NSPoint(x: 80.5, y: 65))
        pad.curve(to: NSPoint(x: 69.9, y: 79.7), controlPoint1: NSPoint(x: 80.5, y: 78.1), controlPoint2: NSPoint(x: 75.5, y: 81.3))
        pad.curve(to: NSPoint(x: 58.1, y: 79.7), controlPoint1: NSPoint(x: 66, y: 78.5), controlPoint2: NSPoint(x: 62, y: 78.5))
        pad.curve(to: NSPoint(x: 47.5, y: 72.2), controlPoint1: NSPoint(x: 52.5, y: 81.3), controlPoint2: NSPoint(x: 47.5, y: 78.1))
        pad.close()
        for (x, y, radius, angle): (CGFloat, CGFloat, CGFloat, CGFloat) in [
            (43.5,52.8,7.2,-24), (56.8,43.8,7.6,-8), (71.2,43.8,7.6,8), (84.5,52.8,7.2,24)
        ] {
            let toe = NSBezierPath(ovalIn: NSRect(x: -5.2, y: -radius, width: 10.4, height: radius * 2))
            var transform = AffineTransform()
            transform.translate(x: x, y: y)
            transform.rotate(byDegrees: angle)
            toe.transform(using: transform)
            pad.append(toe)
        }
        if let edge { edge.setStroke(); pad.lineWidth = width; pad.stroke() }
        if let fill { fill.setFill(); pad.fill() }
    }

    var image: NSImage {
        let icon = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { rect in
            NSGraphicsContext.saveGraphicsState()
            defer { NSGraphicsContext.restoreGraphicsState() }
            var transform = AffineTransform()
            transform.translate(x: rect.midX, y: rect.midY)
            transform.scale(rect.width / 60)
            transform.translate(x: -64, y: -58)
            (transform as NSAffineTransform).concat()
            switch self {
            case .online:
                Self.drawPrint(fill: .black)
            case .waiting:
                Self.drawPrint(fill: .black.withAlphaComponent(0.45))
                NSColor.black.setFill()
                NSBezierPath(ovalIn: NSRect(x: 79, y: 31, width: 11, height: 11)).fill()
            case .resting:
                Self.drawPrint(fill: nil, edge: .black, width: 3.4)
            }
            return true
        }
        icon.isTemplate = true
        return icon
    }
}
