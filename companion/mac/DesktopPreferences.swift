import Foundation

struct DesktopSetting<Value> {
    let name: String
    let initial: Value

    init(_ name: String, _ initial: Value) {
        self.name = name
        self.initial = initial
    }
}

// Each key is the persistent name used by installed versions of the app.
struct DesktopPreferences {
    let style = DesktopSetting("style", "2d")
    let eyeColor = DesktopSetting("eyeColor", "auto")
    let eyeShine = DesktopSetting("eyeShine", "classic")
    let collar = DesktopSetting("collar", "none")
    let gloves = DesktopSetting("gloves", "auto")
    let keyboardColor = DesktopSetting("keyboardColor", "cream")
    let pairMode = DesktopSetting("pairMode", "play")
    let opacity = DesktopSetting("opacity", 1.0)
    let sleepAfter = DesktopSetting("sleepAfter", 60)
    let tune = DesktopSetting("tune", [String: Any]())
    let privacy = DesktopSetting("privacy", false)
    let secondCat = DesktopSetting("secondCat", false)
    let sound = DesktopSetting("sound", false)
    let blush = DesktopSetting("blush", false)
    let festival = DesktopSetting("festival", true)
    let whiskers = DesktopSetting("whiskers", true)
    let mouseCable = DesktopSetting("mouseCable", true)
    let cup = DesktopSetting("cup", true)
    let alwaysOnTop = DesktopSetting("alwaysOnTop", true)
}
