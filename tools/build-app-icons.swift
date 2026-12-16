import AppKit

@main
enum AppIcons {
    static func color(_ hex: Int, _ alpha: CGFloat = 1) -> NSColor {
        NSColor(srgbRed: CGFloat(hex >> 16)/255, green: CGFloat(hex >> 8 & 255)/255,
                blue: CGFloat(hex & 255)/255, alpha: alpha)
    }

    static func tile(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ r: CGFloat,
                     _ top: Int, _ bottom: Int, border: NSColor? = nil) {
        let path = NSBezierPath(roundedRect: NSRect(x: x, y: y, width: w, height: h), xRadius: r, yRadius: r)
        NSGradient(starting: color(top), ending: color(bottom))!.draw(in: path, angle: 90)
        if let border { border.setStroke(); path.lineWidth = 1.2; path.stroke() }
    }

    static func png(_ path: String, pixels: Int, draw: () -> Void) throws {
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let ctx = NSGraphicsContext.current!.cgContext
        ctx.translateBy(x: 0, y: CGFloat(pixels))
        ctx.scaleBy(x: CGFloat(pixels)/128, y: -CGFloat(pixels)/128)
        draw()
        try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
    }

    static func main() throws {
        try png("build/inkpaw-icon-master.png", pixels: 1024) {
            tile(8,8,112,112,26,0x355645,0x1D3227,border:color(0xFFFFFF,0.16))
            tile(21,25,86,82,21,0xD7CCB4,0xB9AC91)
            tile(25,22,78,72,17,0xFFFDF8,0xEDE4D0,border:color(0xFFFDF9))
            color(0xA59476,0.12).setFill()
            NSBezierPath(ovalIn: NSRect(x: 33, y: 33, width: 62, height: 52)).fill()
            StatusPaw.drawPrint(fill: color(0x221E1B))
            color(0xD45542).setFill()
            NSBezierPath(ovalIn: NSRect(x: 82.8, y: 73.8, width: 10.4, height: 10.4)).fill()
        }
        try png("companion/win/icons/tray.png", pixels: 32) {
            // A pale keyline keeps dark ink legible on a dark taskbar.
            var t = AffineTransform()
            t.translate(x: 64, y: 64)
            t.scale(2.1)
            t.translate(x: -64, y: -58)
            (t as NSAffineTransform).concat()
            StatusPaw.drawPrint(fill: .black, edge: .white, width: 3.8)
        }
    }
}
