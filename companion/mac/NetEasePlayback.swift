import AppKit
import ApplicationServices

// NetEase keeps its output stream open for several seconds after Pause.
// Its Controls menu changes immediately. Read only that action, with existing
// accessibility access. Never request access or invoke a player command.
actor NetEasePlayback {
    static let bundle = "com.netease.163music"
    private var action: AXUIElement?
    private var pid: pid_t?

    static func playing(action: String) -> Bool? {
        switch action.trimmingCharacters(in:.whitespacesAndNewlines).lowercased() {
        case "播放", "play", "继续播放", "繼續播放", "resume", "再生", "재생": return false
        case "暂停", "暫停", "pause", "一時停止", "일시 정지": return true
        default: return nil
        }
    }

    func read(_ process: pid_t) -> Bool? {
        func value(_ item: AXUIElement, _ key: String) -> CFTypeRef? {
            var result: CFTypeRef?
            guard AXUIElementCopyAttributeValue(item,key as CFString,&result) == .success else { return nil }
            return result
        }
        func children(_ item: AXUIElement) -> [AXUIElement] {
            value(item,kAXChildrenAttribute) as? [AXUIElement] ?? []
        }
        func title(_ item: AXUIElement) -> String {
            value(item,kAXTitleAttribute) as? String ?? ""
        }
        if pid != process { action = nil; pid = process }
        if action == nil {
            let app = AXUIElementCreateApplication(process)
            AXUIElementSetMessagingTimeout(app,0.08)
            guard let bar = value(app,kAXMenuBarAttribute), CFGetTypeID(bar) == AXUIElementGetTypeID(),
                  let controls = children(bar as! AXUIElement).first(where: {
                      ["控制","Controls","Control","コントロール","컨트롤"].contains(title($0))
                  }), let menu = children(controls).first else { return nil }
            action = children(menu).first
        }
        guard let item = action else { return nil }
        let state = Self.playing(action:title(item))
        if state == nil { action = nil }
        return state
    }
}
