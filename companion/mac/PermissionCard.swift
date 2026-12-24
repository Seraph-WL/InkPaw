import AppKit

// Use the existing bundle's file URL. Do not drag a rendered image, a path
// string or an application located by bundle identifier (which can be stale).
final class PermissionAppIcon: NSView, NSDraggingSource {
    let fileURL: URL
    private let image: NSImage
    private var pressed: NSEvent?
    var onDrag: ((Bool) -> Void)?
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

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
    override func mouseDown(with event: NSEvent) { pressed = event }
    override func mouseUp(with event: NSEvent) { pressed = nil }
    override func mouseDragged(with event: NSEvent) {
        guard let start = pressed else { return }
        let p = event.locationInWindow, origin = start.locationInWindow
        guard hypot(p.x-origin.x,p.y-origin.y) >= 3, let item = draggingItem() else { return }
        pressed = nil
        let session = beginDraggingSession(with: [item], event: start, source: self)
        session.animatesToStartingPositionsOnCancelOrFail = true
    }

    func draggingItem() -> NSDraggingItem? {
        guard fileURL.isFileURL, fileURL.pathExtension.lowercased() == "app",
              FileManager.default.fileExists(atPath: fileURL.path) else { return nil }
        let item = NSDraggingItem(pasteboardWriter: fileURL as NSURL)
        item.setDraggingFrame(imageFrame, contents: image)
        return item
    }

    func draggingSession(_ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext) -> NSDragOperation {
        // The installer tile must never move the running app or make an alias.
        context == .outsideApplication ? .copy : []
    }
    func draggingSession(_ session: NSDraggingSession, willBeginAt screenPoint: NSPoint) { onDrag?(true) }
    func draggingSession(_ session: NSDraggingSession, endedAt screenPoint: NSPoint, operation: NSDragOperation) {
        // A successful drop does not tell us whether the user approved access.
        onDrag?(false)
    }
}

final class PermissionCard: NSView {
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
            detail.stringValue = text(/*i18n*/ "列表里没有墨爪？把左侧图标拖进列表，再打开开关。若系统提示，请退出并重新打开墨爪。")
        case .failed:
            heading.stringValue = text(/*i18n*/ "请手动打开「系统设置」")
            detail.stringValue = text(/*i18n*/ "在「隐私与安全性」中选择「输入监控」。把左侧图标拖进列表，打开墨爪旁的开关。")
        case .restart:
            heading.stringValue = text(/*i18n*/ "已允许输入监控")
            detail.stringValue = text(/*i18n*/ "键盘互动尚未连接，请重新启动墨爪使更改生效。")
        case .install, .installFailed:
            heading.stringValue = stage == .install ? text(/*i18n*/ "先安装墨爪") : text(/*i18n*/ "可将左侧图标拖入「应用程序」")
            detail.stringValue = stage == .install
                ? text(/*i18n*/ "移入后将自动启动。也可以把左侧图标拖到「应用程序」文件夹。")
                : text(/*i18n*/ "把左侧图标拖到「应用程序」文件夹，关闭此窗口，再从那里打开墨爪。")
        }
        let installation = stage == .install || stage == .installFailed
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
