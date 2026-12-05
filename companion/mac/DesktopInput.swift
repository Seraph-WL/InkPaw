import AppKit
import Carbon.HIToolbox
import GameController

@MainActor
final class DesktopInput {
    private unowned let host: AppDelegate
    private var observers: [Any] = []
    private var tap: CFMachPort?
    private var retryAt: TimeInterval?
    private var pressedKeys: [Int: TimeInterval] = [:]
    private var mouseButtons: Set<Int> = []
    private weak var strokeTarget: CatPanel?
    private var padState = [Int]()
    private var nextPadSample: TimeInterval = 0
    private(set) var eventCount = 0

    init(host: AppDelegate) { self.host = host }

    func stop() {
        observers.forEach(NSEvent.removeMonitor)
        observers.removeAll()
        if let tap { CFMachPortInvalidate(tap) }
        tap = nil
        retryAt = nil
        pressedKeys.removeAll()
        mouseButtons.removeAll()
    }

    func watchMouse() {
        guard observers.isEmpty else { return }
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
            guard mouseButtons.insert(button).inserted else { return }
            host.js("cat.mouseButton(true,\(button))")
            guard button == 0 && host.passesClicks else { return }
            let location = NSEvent.mouseLocation
            strokeTarget = host.cats.first { $0.panel.isVisible && $0.hit == "pet" && $0.panel.frame.contains(location) }
            if let pet = strokeTarget { host.pet(pet, down: true, x: pet.pagePoint(screen: location).x) }
        } else {
            releaseMouse(button)
        }
    }

    private func releaseMouse(_ button: Int) {
        guard mouseButtons.remove(button) != nil else { return }
        host.js("cat.mouseButton(false,\(button))")
        if button == 0, let pet = strokeTarget {
            host.pet(pet, down: false, x: 0)
            strokeTarget = nil
        }
    }

    func reconcileMouseButtons(_ mask: Int) {
        for button in mouseButtons where mask & (1 << button) == 0 { releaseMouse(button) }
    }

    func key(_ scan: Int, pressed: Bool, milliseconds: Int64? = nil) {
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
        let timestamp = milliseconds ?? Int64(Date().timeIntervalSince1970 * 1000)
        host.js("cat.key('\(code)',\(pressed),\(timestamp))")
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
        if let retryAt, now >= retryAt {
            beginKeyboard()
            if host.keyboardAllowed { host.reportStatus() }
        }
    }

    func beginKeyboard() {
        let wasAllowed = host.keyboardAllowed
        host.keyboardAllowed = CGPreflightListenEventAccess() && attachKeyboard()
        retryAt = host.keyboardAllowed ? nil : ProcessInfo.processInfo.systemUptime + 2
        if wasAllowed != host.keyboardAllowed { host.updateStatusTitle() }
    }

    private func attachKeyboard() -> Bool {
        if let tap, CFMachPortIsValid(tap) { return true }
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
        return true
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
            if let tap { CGEvent.tapEnable(tap: tap, enable: true) }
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
