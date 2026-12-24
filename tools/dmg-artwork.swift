// Build artwork only. Finder supplies both draggable icons and their labels.
import AppKit

let width = 620, height = 380
let source = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
guard let cat = NSImage(contentsOf: source.appendingPathComponent("site/assets/pose-typing.png")) else {
    throw CocoaError(.fileReadCorruptFile, userInfo: [NSFilePathErrorKey: "site/assets/pose-typing.png"])
}
let ink = color(0x1B1E28), amber = color(0xF7CA45), red = color(0xD84536)

func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}

func label(_ text: String, _ font: NSFont, _ color: NSColor, _ x: CGFloat, _ y: CGFloat) {
    let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color]
    let size = text.size(withAttributes: attrs)
    text.draw(at: CGPoint(x: x - size.width / 2, y: y - size.height / 2), withAttributes: attrs)
}

func printBlock(_ shape: NSBezierPath, _ fill: NSColor) {
    let shadow = shape.copy() as! NSBezierPath
    shadow.transform(using: AffineTransform(translationByX: 0, byY: 3))
    shadow.lineWidth = 2
    ink.set()
    shadow.fill()
    shadow.stroke()
    fill.setFill()
    shape.fill()
    shape.lineWidth = 2
    shape.stroke()
}

func paw(_ x: CGFloat, _ y: CGFloat, _ angle: CGFloat) {
    var turn = AffineTransform()
    turn.translate(x: x, y: y)
    turn.rotate(byDegrees: angle)
    color(0x9A561C).setFill()
    for (u, v, w, h) in [(-6, -5, 8, 10), (0, -8, 4, 3), (3, -4, 5, 3),
                         (3, 1, 5, 3), (0, 5, 4, 3)] {
        let pad = NSBezierPath(ovalIn: NSRect(x: u, y: v, width: w, height: h))
        pad.transform(using: turn)
        pad.fill()
    }
}

func drawSheet() {
    color(0xF9F7F0).setFill()
    NSRect(x: 0, y: 0, width: width, height: height).fill()
    color(0xE9E5D9).setFill()
    for y in stride(from: 10, to: height, by: 20) {
        for x in stride(from: 10, to: width, by: 20) {
            NSBezierPath(ovalIn: NSRect(x: x - 1, y: y - 1, width: 2, height: 2)).fill()
        }
    }
    for (i, glyph) in ["墨", "爪"].enumerated() {
        let x = CGFloat(56 + 46 * i)
        printBlock(NSBezierPath(roundedRect: NSRect(x: x, y: 29, width: 39, height: 39),
                                xRadius: 6, yRadius: 6), i == 0 ? color(0xFFF6DB) : red)
        label(glyph, NSFont(name: "Songti SC Bold", size: 28) ?? .boldSystemFont(ofSize: 26),
              i == 0 ? ink : .white, x + 19.5, 48)
    }
    // Keep the instructions above the icons even if Finder shows tabs,
    // the path bar and the status bar at the same time.
    label("将墨爪拖入「应用程序」", .systemFont(ofSize: 21, weight: .semibold), ink, 310, 37)
    label("Drag InkPaw to Applications to install.", .systemFont(ofSize: 14, weight: .medium),
          color(0x505765), 310, 67)
    ink.setFill()
    NSRect(x: 56, y: 93, width: 508, height: 2).fill()
    cat.draw(in: NSRect(x: 445, y: -1, width: 105, height: 107), from: .zero,
             operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)

    let arrow = NSBezierPath()
    arrow.move(to: NSPoint(x: 247, y: 180))
    for (x, y, a, b) in [(247, 167, 331, 167), (331, 167, 331, 149), (331, 149, 374, 180),
                         (374, 180, 331, 211), (331, 211, 331, 193), (331, 193, 247, 193),
                         (247, 193, 247, 167)] {
        arrow.appendArc(from: NSPoint(x: x, y: y), to: NSPoint(x: a, y: b), radius: 3)
    }
    arrow.close()
    arrow.lineJoinStyle = .round
    printBlock(arrow, amber)
    paw(269, 181, -12)
    paw(295, 178, 12)
    paw(321, 181, -12)
    let rule = NSBezierPath()
    rule.move(to: NSPoint(x: 56, y: 284))
    rule.line(to: NSPoint(x: 564, y: 284))
    rule.setLineDash([5, 5], count: 2, phase: 0)
    color(0xACA89D).setStroke()
    rule.stroke()
    label("InkPaw", NSFont(name:"Georgia-Bold",size:22) ?? .boldSystemFont(ofSize:22), ink, 310, 318)
}

func render(_ scale: Int) -> NSBitmapImageRep {
    let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width * scale,
        pixelsHigh: height * scale, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
        isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    image.size = NSSize(width: width, height: height)
    NSGraphicsContext.saveGraphicsState()
    let context = NSGraphicsContext(bitmapImageRep: image)!.cgContext
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: 1, y: -1)
    NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
    NSGraphicsContext.current?.imageInterpolation = .high
    drawSheet()
    NSGraphicsContext.restoreGraphicsState()
    return image
}

let images = [1, 2].map(render)
let data = NSBitmapImageRep.representationOfImageReps(in: images, using: .tiff,
                                                     properties: [.compressionMethod: NSBitmapImageRep.TIFFCompression.lzw.rawValue])!
try data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
