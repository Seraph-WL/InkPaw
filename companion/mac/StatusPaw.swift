import AppKit

// Keep the same full-colour mark as the application, with a status cue for
// sleep and missing input permission. AppKit chooses the display resolution.
enum StatusPaw: CaseIterable {
    case online, waiting, resting

    private static let artwork: NSImage = {
        if let file = Bundle.main.url(forResource:"update-icon",withExtension:"png",subdirectory:"web"),
           let image = NSImage(contentsOf:file) { return image }
        return NSWorkspace.shared.icon(forFile:Bundle.main.bundlePath)
    }()

    var image: NSImage {
        NSImage(size:NSSize(width:18,height:18),flipped:false) { rect in
            Self.artwork.draw(in:rect,from:.zero,operation:.sourceOver,
                              fraction:self == .resting ? 0.60 : 1.0)
            if self == .waiting {
                let badge = NSBezierPath(ovalIn:NSRect(x:12,y:12,width:5.5,height:5.5))
                NSColor.systemYellow.setFill()
                badge.fill()
                NSColor.black.setStroke()
                badge.lineWidth = 0.8
                badge.stroke()
            }
            return true
        }
    }
}
