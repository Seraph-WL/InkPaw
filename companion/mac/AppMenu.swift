import AppKit
import ApplicationServices

// Keep the identifiers persisted in profiles in the same order as the portrait selector.
let coatOptions: [(String, String)] = [
    ("墨爪","inkpaw"), ("金渐层","golden"), ("银渐层","shaded"), ("缅因猫","maine"),
    ("黑猫","black"), ("奶牛猫","tuxedo"), ("橘猫","orange"), ("蓝灰猫","grey"),
    ("白猫","white"), ("三花猫","calico"), ("暹罗猫","siamese"), ("布偶猫","ragdoll"),
    ("德文卷毛猫","devon"), ("美短银虎斑","silver"), ("狸花猫","lihua"), ("狸奴","linuBrown"),
    ("狸奴 2","linuGold"), ("英国可卡犬","spaniel"), ("蓝色大肥鱼","deepseekChan")
]

@MainActor
private final class DesktopMenuItem: NSMenuItem {
    private var performChoice: (() -> Void)?

    convenience init(_ text: String, perform: @escaping () -> Void) {
        self.init(title: text, action: #selector(selectChoice), keyEquivalent: "")
        performChoice = perform
        target = self
    }

    @objc private func selectChoice() { performChoice?() }
}

@MainActor
private struct DesktopMenu {
    let host: AppDelegate

    private func text(_ title: String) -> String {
        InkLanguage.text(title, defaults: host.defaults)
    }

    private func command(_ title: String, state: Bool = false,
                         change: Bool = false, _ act: @escaping (AppDelegate) -> Void) -> NSMenuItem {
        let item = DesktopMenuItem(text(title)) { [weak host] in
            guard let host else { return }
            act(host)
            if change { host.pushOptions() }
        }
        item.state = state ? .on : .off
        return item
    }

    private func flag(_ title: String, _ key: ReferenceWritableKeyPath<AppDelegate, Bool>) -> NSMenuItem {
        command(title, state: host[keyPath: key], change: true) { $0[keyPath: key].toggle() }
    }

    private func section(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
        let header = NSMenuItem()
        header.title = text(title)
        let menu = NSMenu(title: header.title)
        menu.items = items
        header.submenu = menu
        return header
    }

    private func choice<T: Equatable>(_ title: String, _ current: T, _ rows: [(String, T)],
                                      apply: @escaping (AppDelegate, T) -> Void) -> NSMenuItem {
        section(title, rows.map { name, value in
            command(name, state: current == value, change: true) { apply($0, value) }
        })
    }

    private func choice<T: Equatable>(_ title: String, _ key: ReferenceWritableKeyPath<AppDelegate, T>,
                                      _ rows: [(String, T)]) -> NSMenuItem {
        choice(title, host[keyPath: key], rows) { $0[keyPath: key] = $1 }
    }

    private var appearance: NSMenuItem {
        var rows = [choice("选择猫咪", \.coat, coatOptions)]
        if ["grey","orange"].contains(host.coat) {
            let coatPattern = host.pattern == "auto" ? (host.coat == "orange" ? "tabby" : "solid") : host.pattern
            rows.append(choice("花纹", coatPattern, [("纯色","solid"), ("虎斑条纹","tabby")]) { $0.pattern = $1 })
        }
        rows += [
            choice("大小", host.scale, [("特小",0.5),("小",0.7),("中",0.9),("大",1.1),("特大",1.35)]) {
                $0.applyScale($1, keepOrigin: true)
            },
            command("立体效果（3D）", state: host.style == "3d", change: true) { $0.style = $0.style == "3d" ? "2d" : "3d" },
            .separator(),
            choice("眼睛颜色", \.eyeColor, [("跟随毛色","auto"),("金色","gold"),("绿色","green"),("蓝色","blue"),("琥珀色","amber"),("鸳鸯眼（一蓝一金）","odd")]),
            choice("眼睛高光", \.eyeShine, [("无","none"),("经典","classic"),("闪亮","sparkle")]),
            choice("手套颜色", \.gloves, [("跟随毛色","auto"),("白色","white"),("黑色","black"),("粉色","pink")]),
            choice("项圈", \.collar, [("无","none"),("红色铃铛","red"),("蓝色铃铛","blue"),("粉色铃铛","pink"),("绿色铃铛","green")]),
            flag("腮红", \.blush), flag("胡须", \.whiskers), flag("节日装扮", \.festival)
        ]
        return section("外观", rows)
    }

    func populate(_ menu: NSMenu) {
        let desk = section("桌面", [
            choice("键盘颜色", \.keyboardColor, [("海蓝瓷白","cream"),("松墨瓷白","sage"),("黑灰","dark"),("樱粉","pink"),("薄荷","mint")]),
            flag("鼠标线", \.mouseCable), flag("桌上的杯子（它会推下去）", \.cup),
            choice("透明度", \.opacity, [("不透明",1),("85%",0.85),("70%",0.7),("55%",0.55)])
        ])
        let habits = section("习性", [
            choice("多久睡着", \.sleepAfter, [("30 秒",30),("1 分钟",60),("3 分钟",180),("10 分钟",600),("不睡",0)]),
            flag("声音（摸它时呼噜）", \.sound), command("调节反应…") { $0.settings.show() }
        ])
        let companion = section("第二只猫", [
            command("陪着它", state: host.secondCat, change: true) { $0.setSecondCat(!$0.secondCat) },
            choice("它的毛色", \.coat2, coatOptions),
            choice("怎么相处", \.pairMode, [("一起玩（各有键盘鼠标，会互相打闹）","play"),("分工（一只打字，一只管鼠标）","split")])
        ])
        let mode = host.links.paused ? "已暂停" : (host.links.mode == "exact" ? "精确键位" : "节奏反馈")
        let summary = NSMenuItem()
        summary.title = "InkPaw · " + text(mode)
        summary.isEnabled = false
        let quick = section("桌宠快捷设置", [
            command("拍一张动图（3 秒）") { $0.main.js("cat.record(3)") },
            appearance, desk, habits, companion, .separator(),
            command("回到右下角") { $0.resetPosition() }
        ])
        var items: [NSMenuItem] = [
            summary,
            command(host.links.paused ? "恢复监听" : "暂停监听") { $0.links.togglePause() },
            .separator(), command("养猫设置…") { $0.settings.show() },
            command("今日陪伴手账…") { $0.stats.show() },
            flag(host.pomodoro ? "结束番茄钟" : "开始番茄钟", \.pomodoro),
            quick, .separator(), flag("穿透（按住 Option 临时解锁）", \.clickThrough),
            command(host.manuallyHidden ? "显示桌宠" : "隐藏桌宠") { $0.toggleVisible() }, .separator()
        ]
        if !host.keyboardAllowed {
            items += [command("启用键盘互动…（输入监控）") { $0.explainPermission() },
                      command("授权后重新启动") { $0.relaunch() }, .separator()]
        }
        let version = NSMenuItem()
        version.title = text("墨爪键盘猫 \(Bundle.main.inkPawVersion) · 离线版")
        version.isEnabled = false
        items += [version, .separator(), command("退出墨爪键盘猫") { _ in NSApp.terminate(nil) }]
        menu.items = items
    }
}

extension AppDelegate {
    func buildMenu(_ menu: NSMenu) { DesktopMenu(host: self).populate(menu) }

    func menuNeedsUpdate(_ menu: NSMenu) { buildMenu(menu) }

    func showMenu(_ event: NSEvent, in view: NSView) {
        let context = NSMenu()
        buildMenu(context)
        NSMenu.popUpContextMenu(context, with: event, for: view)
        reconcileMouseButtons(NSEvent.pressedMouseButtons)
    }

    func openPrivacy() {
        let workspace = NSWorkspace.shared
        workspace.activateFileViewerSelecting([Bundle.main.bundleURL])
        _ = CGRequestListenEventAccess()
        let settings = "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent"
        if let destination = URL(string: settings) { workspace.open(destination) }
    }

    func relaunch() {
        let config = NSWorkspace.OpenConfiguration()
        config.createsNewApplicationInstance = true
        NSWorkspace.shared.openApplication(at: Bundle.main.bundleURL, configuration: config) { instance, error in
            DispatchQueue.main.async {
                if instance != nil { NSApp.terminate(nil) }
                else if let error { self.log("Relaunch failed: \(error.localizedDescription)") }
            }
        }
    }

    func applyScale(_ factor: CGFloat, keepOrigin: Bool) {
        scale = factor
        let size = CGSize(width: factor * designSize.width, height: factor * designSize.height)
        let screens = NSScreen.screens.map(\.visibleFrame)
        for pet in cats {
            let start = keepOrigin ? pet.panel.frame.origin : savedOrigin(for: pet) ?? initialOrigin(pet, size: size)
            var frame = CGRect(origin: start, size: size)
            frame.origin = PanelPlacement.origin(for: frame, in: screens)
            pet.panel.setFrame(frame, display: true)
        }
    }

    private func initialOrigin(_ pet: CatPanel, size: CGSize, on area: CGRect? = nil) -> CGPoint {
        pet.isMain ? defaultOrigin(for: size, on: area) : rowOrigin(for: pet, size: size, on: area)
    }

    func defaultOrigin(for size: CGSize, on target: CGRect? = nil) -> CGPoint {
        let area = target ?? NSScreen.main?.visibleFrame ?? CGRect(origin: .zero, size: CGSize(width: 1440, height: 900))
        return CGPoint(x: max(area.maxX - (20 + size.width), area.minX), y: area.minY)
    }

    func rowOrigin(for pet: CatPanel, size: CGSize, on target: CGRect? = nil) -> CGPoint {
        let anchor = panel.frame.origin
        guard let area = target ?? panel.screen?.visibleFrame ?? NSScreen.main?.visibleFrame else { return anchor }
        let available = area.width - size.width - 20
        let spacing = min(0.72 * size.width, max(12, available / CGFloat(max(1, catCount - 1))))
        let x = min(area.maxX - size.width, anchor.x - CGFloat(pet.index) * spacing)
        return CGPoint(x: max(area.minX, x), y: anchor.y)
    }

    private func originKeys(_ pet: CatPanel) -> (x: String, y: String) {
        (pet.prefix + "originX", pet.prefix + "originY")
    }

    func savedOrigin(for pet: CatPanel) -> CGPoint? {
        let key = originKeys(pet)
        guard let x = defaults.object(forKey: key.x) as? Double,
              let y = defaults.object(forKey: key.y) as? Double, x.isFinite && y.isFinite else { return nil }
        return CGPoint(x: x, y: y)
    }

    func saveOrigin(_ pet: CatPanel) {
        let key = originKeys(pet), at = pet.panel.frame.origin
        defaults.set(Double(at.x), forKey: key.x)
        defaults.set(Double(at.y), forKey: key.y)
    }

    func recoverPanelPositions(in areas: [CGRect]) {
        for pet in cats where !pet.dragging {
            let rect = pet.panel.frame
            let valid = PanelPlacement.origin(for: rect, in: areas)
            if valid != rect.origin { pet.panel.setFrameOrigin(valid) }
        }
    }

    func lineUp() {
        guard let first = cats.first, let desk = (first.panel.screen ?? NSScreen.main)?.visibleFrame else { return }
        let capacity = max(0.4, desk.width / CGFloat(cats.count) / designSize.width)
        if capacity < scale {
            applyScale(capacity, keepOrigin: true)
            settings.refresh()
        }
        let width = first.panel.frame.width
        let spacing = min(width, max(0, desk.width - width) / CGFloat(max(1, cats.count - 1)))
        for (i, pet) in cats.enumerated() {
            let x = desk.maxX - width - CGFloat(i) * spacing
            pet.panel.setFrameOrigin(CGPoint(x: max(x, desk.minX), y: desk.minY))
            saveOrigin(pet)
        }
    }

    func resetPosition(on screen: NSScreen? = nil) {
        let displays = NSScreen.screens
        guard let dest = screen ?? displays.first(where: { $0.frame.contains(NSEvent.mouseLocation) }) ?? NSScreen.main else { return }
        let areas = displays.map(\.visibleFrame)
        for pet in cats {
            let frame = pet.panel.frame
            let stays = !pet.isMain && pet.panel.screen.map { $0 != dest } == true
                        && PanelPlacement.origin(for: frame, in: areas) == frame.origin
            if stays { continue }
            let keys = originKeys(pet)
            [keys.x, keys.y].forEach(defaults.removeObject(forKey:))
            pet.panel.setFrameOrigin(initialOrigin(pet, size: frame.size, on: dest.visibleFrame))
        }
        refreshFullscreenVisibility(force: true)
    }

    func toggleVisible() {
        manuallyHidden.toggle()
        updateVisibility()
    }

    func updateVisibility(loaded: CatPanel? = nil) {
        updateStatusPaw()
        for pet in cats {
            let visible = !(manuallyHidden || fullscreenHiddenCats.contains(pet.index))
            if !visible { pet.webView.cancelPress() }
            if visible == pet.panel.isVisible {
                if pet === loaded { pet.js("cat.visible(\(visible))") }
                continue
            }
            if visible { pet.panel.orderFrontRegardless() } else { pet.panel.orderOut(nil) }
            pet.js("cat.visible(\(visible))")
        }
    }
}
