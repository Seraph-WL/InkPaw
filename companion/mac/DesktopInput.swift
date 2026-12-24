import AppKit
import Carbon.HIToolbox
import GameController

@MainActor
final class DesktopInput {
    private unowned let host: AppDelegate
    private var observers: [Any] = []
    private var tap: CFMachPort?
    private var checkAccessAt: TimeInterval?
    private(set) var needsRestart = false
    private var pressedKeys: [Int: TimeInterval] = [:]
    private var mouseButtons: Set<Int> = []
    private var padState = [Int]()
    private var nextPadSample: TimeInterval = 0
    private(set) var eventCount = 0

    init(host: AppDelegate) { self.host = host }

    func stop() {
        observers.forEach(NSEvent.removeMonitor)
        observers.removeAll()
        detachKeyboard()
        checkAccessAt = nil
        needsRestart = false
        clearState()
    }

    private func detachKeyboard() {
        if let tap { CFMachPortInvalidate(tap) }
        tap = nil
        pressedKeys.removeAll()
    }

    func setNaming(_ active: Bool) {
        if active { detachKeyboard() }
        else if checkAccessAt != nil { beginKeyboard() }
    }

    func clearState() {
        pressedKeys.removeAll()
        mouseButtons.removeAll()
    }

    func watchMouse() {
        guard !host.links.paused, observers.isEmpty else { return }
        let mask: NSEvent.EventTypeMask = [.scrollWheel, .leftMouseDown, .leftMouseUp, .rightMouseDown,
                                          .rightMouseUp, .otherMouseDown, .otherMouseUp]
        let global = NSEvent.addGlobalMonitorForEvents(matching: mask) { [weak self] event in self?.mouse(event) }
        let local = NSEvent.addLocalMonitorForEvents(matching: mask) { [weak self] event in
            self?.mouse(event)
            return event
        }
        observers = [global, local].compactMap { $0 }
    }

    private func mouse(_ event: NSEvent) {
        guard !host.links.blocked else { return }
        if let window = event.window, window === host.permissionGuide.panel { return }
        let button: Int
        let down: Bool
        switch event.type {
        case .scrollWheel:
            if event.scrollingDeltaY != 0 { host.js("cat.wheel(\(event.scrollingDeltaY < 0 ? -1 : 1))") }
            return
        case .leftMouseDown, .leftMouseUp: (button, down) = (0, event.type == .leftMouseDown)
        case .rightMouseDown, .rightMouseUp: (button, down) = (1, event.type == .rightMouseDown)
        case .otherMouseDown, .otherMouseUp: (button, down) = (event.buttonNumber, event.type == .otherMouseDown)
        default: return
        }
        guard (0...2).contains(button) else { return }
        if down {
            // WebCatView owns local gestures. Echoing the same press as
            // global mouse input would grab the prop or interrupt a meal.
            if button == 0 && host.cats.contains(where: { $0.panel === event.window }) { return }
            guard mouseButtons.insert(button).inserted else { return }
            host.js("cat.mouseButton(true,\(button))")
        } else {
            releaseMouse(button)
        }
    }

    private func releaseMouse(_ button: Int) {
        guard mouseButtons.remove(button) != nil else { return }
        host.js("cat.mouseButton(false,\(button))")
    }

    func reconcileMouseButtons(_ mask: Int) {
        for button in mouseButtons where mask & (1 << button) == 0 { releaseMouse(button) }
    }

    func key(_ scan: Int, pressed: Bool, milliseconds: Int64? = nil) {
        guard !host.naming else { return }
        host.links.checkSecure()
        guard !host.links.blocked else { return }
        let code = KeyMap.code(scan)
        if pressed, let code, hideShortcutMatches(code) {
            host.toggleVisible()
            return
        }
        eventCount += 1
        if pressed { host.settings.notePartnerTyping() }
        guard let code else { return }
        if scan != kVK_CapsLock {
            pressedKeys[scan] = pressed ? ProcessInfo.processInfo.systemUptime : nil
        }
        let output = host.links.mode == "exact" ? code : Self.region(code)
        let timestamp = milliseconds ?? Int64(Date().timeIntervalSince1970 * 1000)
        if host.links.mode == "exact" {
            host.js("cat.key('\(output)',\(pressed),\(timestamp))")
        } else if pressed {
            // A beat is independent of key-up timing, including Caps Lock.
            host.js("cat.key('\(output)',true,\(timestamp));cat.key('\(output)',false,\(timestamp))")
        }
    }

    private static let left: Set<String> = Set("QWERTASDFGZXCVB".map { "Key" + String($0) } +
        ["Digit1","Digit2","Digit3","Digit4","Digit5","Escape","Tab","CapsLock","Backquote","F1","F2","F3","F4","F5","F6"])
    static func region(_ code: String) -> String {
        left.contains(code) || code.hasSuffix("Left") ? "KeyF" : "KeyJ"
    }

    private func hideShortcutMatches(_ code: String) -> Bool {
        let shortcut = host.defaults.dictionary(forKey: "hideShortcut") ?? ["code":"F12", "alt":true, "ctrl":true]
        guard shortcut["code"] as? String == code else { return false }
        let flags: [String: NSEvent.ModifierFlags] = ["alt":.option, "ctrl":.control, "shift":.shift, "meta":.command]
        let current = NSEvent.modifierFlags
        return flags.allSatisfy { name, flag in current.contains(flag) == (shortcut[name] as? Bool ?? false) }
    }

    func pollKeyboard(at now: TimeInterval) {
        for (scan, start) in pressedKeys where now - start > 0.4 {
            if !CGEventSource.keyState(.combinedSessionState, key: CGKeyCode(scan)) { key(scan, pressed: false) }
        }
        if let checkAccessAt, now >= checkAccessAt {
            let wasAllowed = host.keyboardAllowed
            beginKeyboard()
            if !wasAllowed && host.keyboardAllowed { host.reportStatus() }
        }
    }

    func beginKeyboard() {
        guard !host.links.paused else { return }
        let allowed = CGPreflightListenEventAccess()
        if !allowed { detachKeyboard() }
        recordKeyboardAccess(authorized: allowed, attached: allowed && (host.naming || attachKeyboard()))
        checkAccessAt = ProcessInfo.processInfo.systemUptime + 2
    }

    func recordKeyboardAccess(authorized: Bool, attached: Bool) {
        guard !host.links.paused else { return }
        let wasAllowed = host.keyboardAllowed, previousRestart = needsRestart
        needsRestart = authorized && !attached && !host.naming
        host.keyboardAllowed = authorized && attached
        if wasAllowed && !host.keyboardAllowed { host.js("cat.releaseInputs()") }
        if previousRestart != needsRestart || wasAllowed != host.keyboardAllowed {
            host.permissionGuide.refresh()
            host.updateStatusTitle()
        }
    }

    private func attachKeyboard() -> Bool {
        if let tap, CFMachPortIsValid(tap) {
            if !CGEvent.tapIsEnabled(tap:tap) { CGEvent.tapEnable(tap:tap,enable:true) }
            return CGEvent.tapIsEnabled(tap:tap)
        }
        let kinds: [CGEventType] = [.keyUp, .keyDown, .flagsChanged]
        let mask = kinds.reduce(CGEventMask(0)) { $0 | (CGEventMask(1) << $1.rawValue) }
        let context = Unmanaged.passUnretained(self).toOpaque()
        let callback: CGEventTapCallBack = { _, kind, event, raw in
            if let raw {
                let input = Unmanaged<DesktopInput>.fromOpaque(raw).takeUnretainedValue()
                MainActor.assumeIsolated { input.dispatch(kind, event) }
            }
            return Unmanaged.passUnretained(event)
        }
        guard let port = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .tailAppendEventTap, options: .listenOnly,
                                           eventsOfInterest: mask, callback: callback, userInfo: context),
              let source = CFMachPortCreateRunLoopSource(nil, port, 0) else { return false }
        tap = port
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
        return CGEvent.tapIsEnabled(tap:port)
    }

    private func dispatch(_ kind: CGEventType, _ event: CGEvent) {
        let scan = Int(event.getIntegerValueField(.keyboardEventKeycode))
        switch kind {
        case .keyDown where event.getIntegerValueField(.keyboardEventAutorepeat) == 0:
            let now = Date().timeIntervalSince1970
            let sinceBoot = ProcessInfo.processInfo.systemUptime
            let age = event.timestamp == 0 ? 0 : max(0, sinceBoot - Double(event.timestamp) * 1e-9)
            key(scan, pressed: true, milliseconds: Int64((now - age) * 1000))
        case .keyUp:
            key(scan, pressed: false)
        case .flagsChanged:
            if scan == kVK_CapsLock {
                key(scan, pressed: true)
            } else if let family = Self.modifiers[scan] {
                key(scan, pressed: event.flags.contains(family) && pressedKeys[scan] == nil)
            }
        case .tapDisabledByTimeout, .tapDisabledByUserInput:
            // Recheck the OS grant before reattaching. Never re-enable a tap
            // merely because a disabled event arrived from the previous one.
            clearState()
            host.js("cat.releaseInputs()")
            checkAccessAt = ProcessInfo.processInfo.systemUptime
        default: break
        }
    }

    private static let modifiers: [Int: CGEventFlags] = [
        kVK_Shift:.maskShift, kVK_RightShift:.maskShift, kVK_Function:.maskSecondaryFn,
        kVK_Command:.maskCommand, kVK_RightCommand:.maskCommand, kVK_Control:.maskControl,
        kVK_RightControl:.maskControl, kVK_Option:.maskAlternate, kVK_RightOption:.maskAlternate
    ]

    func sampleController(at now: TimeInterval) {
        guard now >= nextPadSample else { return }
        nextPadSample = now + 0.05
        guard let pad = GCController.controllers().first?.extendedGamepad else {
            if !padState.isEmpty { padState = []; host.js("cat.gamepad(0,0,0,0,0)") }
            return
        }
        let controls: [(Int, GCControllerButtonInput)] = [
            (0,pad.dpad.up), (1,pad.dpad.down), (2,pad.dpad.left), (3,pad.dpad.right),
            (4,pad.buttonMenu), (8,pad.leftShoulder), (9,pad.rightShoulder), (10,pad.leftTrigger),
            (11,pad.rightTrigger), (12,pad.buttonA), (13,pad.buttonB), (14,pad.buttonX), (15,pad.buttonY)
        ]
        let bits = controls.reduce(0) { value, control in control.1.isPressed ? value | (1 << control.0) : value }
        let sticks = [pad.leftThumbstick, pad.rightThumbstick]
        let axes = sticks.flatMap { [Int($0.xAxis.value * 100), Int($0.yAxis.value * 100)] }
        let state = [bits] + axes
        if padState == state { return }
        padState = state
        let args = [String(bits)] + axes.map { String(Double($0) * 0.01) }
        host.js("cat.gamepad(" + args.joined(separator: ",") + ")")
    }
}
