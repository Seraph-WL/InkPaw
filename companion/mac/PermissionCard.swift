import AppKit

// Use the existing bundle's file URL. Do not drag a rendered image, a path
// string or an application located by bundle identifier (which can be stale).
final class PermissionAppIcon: NSView {
    let fileURL: URL
    private let image: NSImage
    private var imageFrame: CGRect { CGRect(x: 4,y: 9,width: 54,height: 54) }

    init(url: URL) {
        fileURL = url
        image = NSImage(contentsOf: url.appendingPathComponent("Contents/Resources/InkPaw.icns"))
            ?? NSWorkspace.shared.icon(forFile: url.path)
        super.init(frame: CGRect(x: 0, y: 0, width: 62, height: 68))
        setAccessibilityElement(true)
        setAccessibilityRole(.image)
        setAccessibilityIdentifier("inkpaw-permission-file")
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func draw(_ dirtyRect: NSRect) {
        let tile = NSBezierPath(roundedRect: bounds.insetBy(dx: 1,dy: 1), xRadius: 13,yRadius: 13)
        let gold = NSColor(srgbRed: 0.91,green: 0.65,blue: 0.09,alpha: 1)
        gold.withAlphaComponent(0.085).setFill()
        tile.fill()
        gold.withAlphaComponent(0.78).setStroke()
        tile.setLineDash([3,3], count: 2, phase: 0)
        tile.stroke()
        image.draw(in: imageFrame, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        NSColor.secondaryLabelColor.setFill()
        for x in [26,31,36] {
            NSBezierPath(ovalIn: CGRect(x: x-1, y: 6, width: 2, height: 2)).fill()
        }
    }

}

// The entire guide except the controls is a file drag source. Keep the
// preview separate from the pasteboard, which carries one real application.
final class PermissionCard: NSView, NSDraggingSource {
    var onDrag: ((Bool) -> Void)?
    var onDrop: ((NSDragOperation) -> Void)?
    private var pressed: NSEvent?
    private var installing = false

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override var mouseDownCanMoveWindow: Bool { false }

    override func hitTest(_ point: NSPoint) -> NSView? {
        guard let hit = super.hitTest(point) else { return nil }
        for button in [primary,secondary,close] where hit === button || hit.isDescendant(of:button) {
            return hit
        }
        return self
    }

    override func resetCursorRects() {
        addCursorRect(bounds,cursor:.openHand)
        for button in [primary,secondary,close] { addCursorRect(button.frame,cursor:.arrow) }
    }

    override func mouseDown(with event:NSEvent) { pressed=event }
    override func mouseUp(with event:NSEvent) { pressed=nil }
    override func mouseDragged(with event:NSEvent) {
        guard let start=pressed else { return }
        let p=event.locationInWindow, origin=start.locationInWindow
        guard hypot(p.x-origin.x,p.y-origin.y)>=3 else { return }
        pressed=nil
        guard let item=draggingItem(at:convert(p,from:nil)) else { return }
        let session=beginDraggingSession(with:[item],event:event,source:self)
        session.animatesToStartingPositionsOnCancelOrFail=true
    }

    func draggingItem(at point:CGPoint) -> NSDraggingItem? {
        let url=icon.fileURL
        guard url.isFileURL, url.pathExtension.lowercased()=="app",
              Bundle(url:url)?.executableURL != nil,
              let bitmap=bitmapImageRepForCachingDisplay(in:bounds) else { return nil }
        cacheDisplay(in:bounds,to:bitmap)
        let preview=NSImage(size:bounds.size)
        preview.addRepresentation(bitmap)
        let item=NSDraggingItem(pasteboardWriter:url as NSURL)
        // Retain the grip point on the scaled card so the cursor never jumps.
        let scale:CGFloat=0.68
        let rect=NSRect(x:point.x*(1-scale),y:point.y*(1-scale),
                        width:bounds.width*scale,height:bounds.height*scale)
        item.setDraggingFrame(rect,contents:preview)
        return item
    }

    func operations(for context:NSDraggingContext) -> NSDragOperation {
        guard context == .outsideApplication else { return [] }
        // File installation must copy. Privacy panes can negotiate a link
        // or a generic import. Never offer a move of a running application.
        return installing ? .copy : [.copy,.link,.generic]
    }

    func draggingSession(_ session:NSDraggingSession, sourceOperationMaskFor context:NSDraggingContext) -> NSDragOperation {
        operations(for:context)
    }
    func draggingSession(_ session:NSDraggingSession, willBeginAt screenPoint:NSPoint) {
        onDrag?(true)
    }
    func draggingSession(_ session:NSDraggingSession, endedAt screenPoint:NSPoint, operation:NSDragOperation) {
        onDrag?(false)
        onDrop?(operation)
    }

    let icon: PermissionAppIcon
    let heading = NSTextField(wrappingLabelWithString: "")
    let detail = NSTextField(wrappingLabelWithString: "")
    let primary = NSButton(title: "", target: nil, action: nil)
    let secondary = NSButton(title: "", target: nil, action: nil)
    let close = NSButton(title: "", target: nil, action: nil)
    private var measured = CGSize.zero
    override var fittingSize: NSSize { measured }
    override var isFlipped: Bool { true }

    init(url: URL) {
        icon = PermissionAppIcon(url: url)
        super.init(frame: .zero)
        heading.font = .systemFont(ofSize: 14, weight: .semibold)
        detail.font = .systemFont(ofSize: 12.5)
        detail.textColor = .secondaryLabelColor
        for label in [heading,detail] {
            label.lineBreakMode = .byWordWrapping
            label.maximumNumberOfLines = 0
            label.isSelectable = false
        }
        primary.bezelStyle = .rounded
        primary.controlSize = .small
        primary.font = .systemFont(ofSize: 12, weight: .medium)
        secondary.isBordered = false
        secondary.font = .systemFont(ofSize: 12)
        secondary.image = NSImage(systemSymbolName: "folder", accessibilityDescription: nil)
        secondary.imagePosition = .imageLeading
        secondary.imageScaling = .scaleProportionallyDown
        secondary.contentTintColor = .secondaryLabelColor
        close.isBordered = false
        close.image = NSImage(systemSymbolName: "xmark.circle.fill", accessibilityDescription: nil)
        close.contentTintColor = .secondaryLabelColor
        close.imagePosition = .imageOnly
        [icon,heading,detail,primary,secondary,close].forEach(addSubview)
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func draw(_ dirtyRect: NSRect) {
        let paper = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.5,dy: 0.5),xRadius: 17,yRadius: 17)
        let dark = effectiveAppearance.bestMatch(from: [.aqua,.darkAqua]) == .darkAqua
        let color = dark ? NSColor(srgbRed: 0.14,green: 0.15,blue: 0.18,alpha: 1)
                         : NSColor(srgbRed: 1,green: 0.995,blue: 0.98,alpha: 1)
        color.setFill()
        paper.fill()
        NSColor.separatorColor.setStroke()
        paper.stroke()
    }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        needsDisplay = true
        icon.needsDisplay = true
    }

    func configure(_ stage: InputPermissionGuide.Stage, width: CGFloat, defaults: UserDefaults) {
        func text(_ key: String) -> String { InkLanguage.text(key, defaults: defaults) }
        switch stage {
        case .missing:
            heading.stringValue = text(/*i18n*/ "在「输入监控」中打开墨爪")
            detail.stringValue = [
                text(/*i18n*/ "列表里已有墨爪？打开右侧开关即可。"),
                text(/*i18n*/ "找不到？先点左下角「＋」，按提示验证。"),
                text(/*i18n*/ "把整条提示拖进文件选择窗口，点「添加」。")
            ].joined(separator: "\n")
        case .failed:
            heading.stringValue = text(/*i18n*/ "请手动打开「系统设置」")
            detail.stringValue = text(/*i18n*/ "在「隐私与安全性」中打开「输入监控」。点「＋」后，将这条提示拖进选取窗口。")
        case .rejected:
            heading.stringValue = text(/*i18n*/ "先点列表左下角的「＋」")
            detail.stringValue = [
                text(/*i18n*/ "按提示验证身份，等文件选择窗口打开。"),
                text(/*i18n*/ "把整条提示拖进文件选择窗口，点「添加」。"),
                text(/*i18n*/ "也可以在「应用程序」里手动选择墨爪。")
            ].joined(separator: "\n")
        case .dropped:
            heading.stringValue = text(/*i18n*/ "选中墨爪后，点「添加」")
            detail.stringValue = text(/*i18n*/ "回到「输入监控」，打开墨爪旁的开关。若系统提示，请重新启动墨爪。")
        case .restart:
            heading.stringValue = text(/*i18n*/ "已允许输入监控")
            detail.stringValue = text(/*i18n*/ "键盘互动尚未连接，请重新启动墨爪使更改生效。")
        case .install, .installFailed:
            heading.stringValue = stage == .install ? text(/*i18n*/ "先安装墨爪") : text(/*i18n*/ "可将这条提示拖入「应用程序」")
            detail.stringValue = stage == .install
                ? text(/*i18n*/ "移入后将自动启动。也可以拖动这条提示到「应用程序」文件夹。")
                : text(/*i18n*/ "将这条提示拖到「应用程序」文件夹，关闭此窗口，再从那里打开墨爪。")
        }
        let installation = stage == .install || stage == .installFailed
        installing = installation
        let restart = stage == .restart
        primary.keyEquivalent = installation ? "\r" : ""
        primary.title = installation ? text(/*i18n*/ "一键移入应用程序")
                      : restart ? text(/*i18n*/ "重新启动墨爪") : text("打开输入监控")
        secondary.title = installation ? text(/*i18n*/ "打开应用程序文件夹") : restart ? text("打开输入监控") : text(/*i18n*/ "在 Finder 中显示")
        secondary.image = NSImage(systemSymbolName: restart ? "gearshape" : "folder", accessibilityDescription: nil)
        close.toolTip = installation ? text(/*i18n*/ "退出此副本") : text(/*i18n*/ "关闭指引")
        close.setAccessibilityLabel(close.toolTip)
        icon.setAccessibilityLabel(text(/*i18n*/ "拖动墨爪应用"))
        icon.toolTip = icon.fileURL.path
        arrange(width: width)
        window?.invalidateCursorRects(for:self)
    }

    private func arrange(width: CGFloat) {
        let x: CGFloat = 88, gap: CGFloat = 8, available = width-x-13
        var y: CGFloat = 12
        func fit(_ label: NSTextField, width: CGFloat) {
            label.preferredMaxLayoutWidth = width
            let size = label.cell!.cellSize(forBounds: CGRect(x: 0,y: 0,width: width,height: 1000))
            label.frame = CGRect(x: x,y: y,width: width,height: ceil(size.height)+1)
            y = label.frame.maxY + 4
        }
        fit(heading, width: available-23)
        fit(detail, width: available)
        y += 3
        primary.sizeToFit()
        secondary.sizeToFit()
        primary.setFrameOrigin(CGPoint(x: x-3, y: y))
        if primary.frame.width + secondary.frame.width + gap <= available {
            secondary.setFrameOrigin(CGPoint(x: primary.frame.maxX+gap,y: (primary.frame.midY-secondary.frame.height/2).rounded()))
        } else {
            secondary.setFrameOrigin(CGPoint(x: x,y: primary.frame.maxY+4))
        }
        measured = CGSize(width: width,height: max(primary.frame.maxY,secondary.frame.maxY)+10)
        icon.setFrameOrigin(CGPoint(x: 13,y: ((measured.height-icon.frame.height)/2).rounded()))
        close.frame = CGRect(x: width-30,y: 8,width: 22,height: 22)
    }
}
