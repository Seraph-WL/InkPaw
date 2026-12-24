import AppKit

// Rasterize the supplied vector once. Only the macOS app icon needs a Dock
// margin. Small tray, Windows and in-app marks use the full face for legibility.
@main
enum AppIcons {
    static func main() throws {
        let svg = try String(contentsOfFile:"assets/inkpaw-icon-master.svg", encoding:.utf8)
        let full = svg.replacingOccurrences(of:"width=\"512\" height=\"512\"",
                                           with:"width=\"1024\" height=\"1024\"",options:[],range:svg.startIndex..<svg.firstIndex(of:">")!)
        guard let image=NSImage(data:Data(full.utf8)),
              let source=image.cgImage(forProposedRect:nil,context:nil,hints:nil),
              source.width >= 1024, source.height == source.width else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let space=CGColorSpace(name:CGColorSpace.sRGB)!
        func raster(_ size:Int, dock:Bool) -> Data {
            let c=CGContext(data:nil,width:size,height:size,bitsPerComponent:8,bytesPerRow:0,space:space,
                            bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
            c.interpolationQuality = .high
            let scale=CGFloat(size)/1024
            c.scaleBy(x:scale,y:scale)
            if dock {
                c.setShadow(offset:CGSize(width:0,height:-9*scale),blur:16*scale,
                            color:CGColor(gray:0,alpha:0.17))
            }
            let inset:CGFloat=dock ? 100 : 0
            c.draw(source,in:CGRect(x:0,y:0,width:1024,height:1024).insetBy(dx:inset,dy:inset))
            let bitmap=NSBitmapImageRep(cgImage:c.makeImage()!)
            return bitmap.representation(using:.png,properties:[:])!
        }
        for size in [16,24,32,48,64,128,256,512] {
            try raster(size,dock:false).write(to:URL(fileURLWithPath:"build/inkpaw-\(size).png"))
        }
        for size in [16,32,128,256,512] {
            let path="build/InkPaw.iconset/icon_\(size)x\(size)"
            try raster(size,dock:true).write(to:URL(fileURLWithPath:path+".png"))
            try raster(size*2,dock:true).write(to:URL(fileURLWithPath:path+"@2x.png"))
        }
    }
}
