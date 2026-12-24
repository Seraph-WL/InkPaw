// Regenerate both NSIS Modern UI bitmaps with xcrun swift companion/win/installer-art/render.swift.
// All installer text stays in the native, localized wizard.
import AppKit

let here = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
let root = here.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
let cat = NSImage(contentsOf: root.appendingPathComponent("site/assets/pose-typing.png"))!
let icon = NSImage(contentsOf: root.appendingPathComponent("assets/inkpaw-icon-master.png"))!
let ink = color(0x1B1E28), amber = color(0xF7CA45), red = color(0xD84536), paper = color(0xF9F7F0)

func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}

func paw(_ x: CGFloat, _ y: CGFloat, _ degrees: CGFloat, _ fill: NSColor) {
    var turn = AffineTransform()
    turn.translate(x: x, y: y)
    turn.rotate(byDegrees: degrees)
    fill.setFill()
    for (u, v, w, h) in [(-6, -5, 8, 10), (0, -8, 4, 3), (3, -4, 5, 3),
                         (3, 1, 5, 3), (0, 5, 4, 3)] {
        let pad = NSBezierPath(ovalIn: NSRect(x: u, y: v, width: w, height: h))
        pad.transform(using: turn)
        pad.fill()
    }
}

func star(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ fill: NSColor) {
    let path = NSBezierPath()
    path.move(to: NSPoint(x: x, y: y - r))
    for (u, v) in [(0.25,-0.25), (0.8,0), (0.25,0.25), (0,1), (-0.25,0.25), (-0.8,0), (-0.25,-0.25)] {
        path.line(to: NSPoint(x: x + r * u, y: y + r * v))
    }
    path.close()
    fill.setFill()
    path.fill()
}

func sidebar() {
    paper.setFill()
    NSRect(x: 0, y: 0, width: 164, height: 314).fill()
    color(0xDDD9CE).setFill()
    for y in stride(from: 7, to: 218, by: 14) {
        for x in stride(from: 5, to: 164, by: 14) {
            NSBezierPath(ovalIn: NSRect(x: CGFloat(x), y: CGFloat(y), width: 1.5, height: 1.5)).fill()
        }
    }
    amber.setFill()
    NSBezierPath(ovalIn: NSRect(x: 16, y: 66, width: 132, height: 132)).fill()
    paw(24, 26, 14, ink)
    paw(45, 48, 50, ink)
    paw(72, 42, -5, red)
    star(132, 55, 10, amber)
    star(114, 28, 5, ink)
    star(42, 115, 10, .white)
    star(124, 103, 6, .white)
    ink.setFill()
    NSRect(x: 0, y: 214, width: 164, height: 100).fill()
    cat.draw(in: NSRect(x: -5, y: 52, width: 174, height: 178), from: .zero,
             operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    for (index, key) in [paper, red, amber].enumerated() {
        let x = 26 + index * 40
        color(0x090B12).setFill()
        NSBezierPath(roundedRect: NSRect(x: x, y: 252, width: 32, height: 33), xRadius: 6, yRadius: 6).fill()
        key.setFill()
        NSBezierPath(roundedRect: NSRect(x: x, y: 248, width: 32, height: 32), xRadius: 6, yRadius: 6).fill()
    }
    star(42, 264, 11, ink)
    paw(82, 264, -90, .white)
    star(122, 264, 11, ink)
}

func header() {
    NSColor.white.setFill()
    NSRect(x: 0, y: 0, width: 150, height: 57).fill()
    icon.draw(in: NSRect(x: 7, y: 3, width: 51, height: 51), from: .zero,
              operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    paw(74, 34, 6, ink)
    paw(100, 23, -22, red)
    paw(125, 33, 12, amber)
}

// Positive height, uncompressed Windows 3.x RGB, padded scanlines from the bottom.
func writeBMP(_ bitmap: CGContext, _ file: String) throws {
    let w = bitmap.width, h = bitmap.height, stride = (3 * w + 3) & ~3
    var data = Data("BM".utf8)
    for word in [54 + stride * h, 0, 54, 40, w, h, 1 | (24 << 16), 0, stride * h, 3780, 3780, 0, 0] {
        withUnsafeBytes(of: UInt32(word).littleEndian) { data.append(contentsOf: $0) }
    }
    for row in (0..<h).reversed() {
        let src = bitmap.data!.advanced(by: row * bitmap.bytesPerRow).assumingMemoryBound(to: UInt8.self)
        for x in 0..<w {
            data.append(contentsOf: [src[x * 4 + 2], src[x * 4 + 1], src[x * 4]])
        }
        data.append(Data(count: stride - 3 * w))
    }
    precondition(data.count == 54 + stride * h)
    try data.write(to: here.appendingPathComponent(file), options: .atomic)
}

func render(_ name: String, _ width: Int, _ height: Int, draw: () -> Void) throws {
    func canvas(_ scale: Int) -> CGContext {
        CGContext(data: nil, width: width * scale, height: height * scale, bitsPerComponent: 8,
                  bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                  bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.noneSkipLast.rawValue)!
    }
    let large = canvas(4)
    large.translateBy(x: 0, y: CGFloat(height * 4))
    large.scaleBy(x: 4, y: -4)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: large, flipped: true)
    NSGraphicsContext.current?.imageInterpolation = .high
    draw()
    NSGraphicsContext.restoreGraphicsState()
    let image = canvas(1)
    image.interpolationQuality = .high
    image.draw(large.makeImage()!, in: CGRect(x: 0, y: 0, width: width, height: height))
    try writeBMP(image, name)
}

try render("sidebar.bmp", 164, 314, draw: sidebar)
try render("header.bmp", 150, 57, draw: header)
