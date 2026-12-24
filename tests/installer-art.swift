// Offline layout proof. Finder itself remains the release acceptance check.
import AppKit

let volume = URL(fileURLWithPath:CommandLine.arguments[1])
let out = URL(fileURLWithPath:"build/install-review")
let background = NSImage(contentsOf:volume.appendingPathComponent(".background.tiff"))!
let app = NSImage(contentsOf:volume.appendingPathComponent("墨爪键盘猫.app/Contents/Resources/InkPaw.icns"))!
let apps = NSWorkspace.shared.icon(forFile:"/Applications")
let web = NSImage(contentsOfFile:"companion/web/update-icon.png")!
let windows = NSImage(contentsOfFile:"companion/win/icons/icon.ico")!
let tray = NSImage(contentsOfFile:"companion/win/icons/tray.png")!
func render(_ name:String, _ w:Int, _ h:Int, draw:()->Void) throws {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:2*w, pixelsHigh:2*h,
        bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,
        bytesPerRow:0,bitsPerPixel:0)!
    bitmap.size=CGSize(width:w,height:h)
    NSGraphicsContext.saveGraphicsState()
    defer { NSGraphicsContext.restoreGraphicsState() }
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:bitmap)
    NSGraphicsContext.current?.imageInterpolation = .high
    draw()
    try bitmap.representation(using:.png,properties:[:])!.write(to:out.appendingPathComponent(name+".png"))
}
func center(_ img:NSImage, _ x:CGFloat, _ y:CGFloat, _ size:CGFloat) {
    img.draw(in:NSRect(x:x-size/2,y:y-size/2,width:size,height:size))
}
func text(_ s:String, _ x:CGFloat, _ y:CGFloat, _ size:CGFloat) {
    let attrs:[NSAttributedString.Key:Any]=[.font:NSFont.systemFont(ofSize:size),.foregroundColor:NSColor(white:0.15,alpha:1)]
    s.draw(at:NSPoint(x:x-s.size(withAttributes:attrs).width/2,y:y),withAttributes:attrs)
}
try render("dmg-layout-preview",620,280) {
    background.draw(in:NSRect(x:0,y:-100,width:620,height:380))
    center(app,139,100,96)
    center(apps,481,100,96)
    text("墨爪键盘猫.app",139,25,14)
    text("Applications",481,25,14)
}
try render("icon-sizes",684,187) {
    NSColor(red:0.97,green:0.965,blue:0.943,alpha:1).setFill()
    NSRect(x:0,y:0,width:684,height:187).fill()
    for (x,icon,size,label) in [(88,app,128,"Mac · 128"),(222,app,64,"Dock · 64"),
        (345,windows,64,"Windows · 64"),(470,web,56,"更新窗口 · 56"),(566,tray,24,"托盘 · 24"),(639,app,16,"Mac · 16")] {
        center(icon,CGFloat(x),108,CGFloat(size))
        text(label,CGFloat(x),18,12)
    }
}
