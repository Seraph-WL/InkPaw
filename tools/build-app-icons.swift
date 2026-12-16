import AppKit

// Keep the hand-drawn master intact at 2x. Downsample from that same source
// in premultiplied alpha so the transparent corners pick up no matte.
@main
enum AppIcons {
    static func main() throws {
        let data = try Data(contentsOf: URL(fileURLWithPath: "assets/inkpaw-icon-master.png"))
        guard let source = NSBitmapImageRep(data: data), let image = source.cgImage,
              image.width == 1024, image.height == 1024, source.hasAlpha else {
            fatalError("InkPaw needs a 1024 × 1024 transparent PNG master")
        }
        let space = CGColorSpace(name: CGColorSpace.sRGB)!
        let sizes = [16, 24, 32, 48, 64, 128, 256, 512]
        var images = [1024: data]
        for size in sizes {
            let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.interpolationQuality = .high
            context.draw(image, in: CGRect(x: 0, y: 0, width: size, height: size))
            let bitmap = NSBitmapImageRep(cgImage: context.makeImage()!)
            let png = bitmap.representation(using: .png, properties: [:])!
            images[size] = png
            try png.write(to: URL(fileURLWithPath: "build/inkpaw-\(size).png"))
        }
        for size in [16, 32, 128, 256, 512] {
            let path = "build/InkPaw.iconset/icon_\(size)x\(size)"
            try images[size]!.write(to: URL(fileURLWithPath: path + ".png"))
            try images[size * 2]!.write(to: URL(fileURLWithPath: path + "@2x.png"))
        }
    }
}
