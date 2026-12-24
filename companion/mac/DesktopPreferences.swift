import Foundation

struct DesktopSetting<Value> {
    let name: String
    let initial: Value

    init(_ name: String, _ initial: Value) {
        self.name = name
        self.initial = initial
    }
}

struct DesktopPreferences {
    // Presets supply the full set of behavior values, including those without individual controls.
    static let tuningKeys: Set<String> = [
        "annoyOn","typeRate","mashKeys","petLimit","wakeAnnoy","crossAt","calmRate","slamOn","slamOnlyFast","thumpRate",
        "curiousOn","curiousSpeed","pupilSize","curiousHold","gamepadOn","mouseGain","catMouse","clockSize","purrVolume",
        "purrAfter","blinkBack","needyAfter","sprawlAfter","breakAfter","nightOn","nightAt","pomoFocus","pomoBreak"
    ]

    static func tuning(_ values: [String: Any]) -> [String: Any] {
        values.filter { tuningKeys.contains($0.key) && $0.value is NSNumber }
    }

    // Check before startup writes the scale and input mode. Shared system
    // defaults (locale, appearance, etc.) are not an InkPaw profile.
    static func isNewProfile(_ defaults: UserDefaults) -> Bool {
        let keys = ["onboarded", "memory", "catScale", "catCount", "coat", "wardrobe", "tune", "deskKit",
                    "keyboardColor", "clickThrough", "inputMode", "previousInputMode", "originX", "originY",
                    "width", "through", "hideFullscreen", "fullscreenPeek", "obsEnabled", "catShelf",
                    "language", "custom", "pairMode", "sound", "privacy", "alwaysOnTop", "focusGoal"]
        return !keys.contains { defaults.object(forKey: $0) != nil }
    }

    static func deskGlyphs(in wardrobe: [String: Any]) -> [String] {
        guard let selected = wardrobe["deskGlyphs"] as? [Any],
              let collected = wardrobe["collectedGlyphs"] as? [Any] else { return [] }
        let owned = Set(collected.compactMap { $0 as? String })
        var glyphs: [String] = []
        for case let ch as String in selected where ch.unicodeScalars.count == 1 && owned.contains(ch) && !glyphs.contains(ch) {
            glyphs.append(ch)
            if glyphs.count == 3 { break }
        }
        return glyphs
    }

    let eyeColor = DesktopSetting("eyeColor", "auto")
    let collar = DesktopSetting("collar", "none")
    let keyboardColor = DesktopSetting("keyboardColor", "cream")
    let pairMode = DesktopSetting("pairMode", "play")
    let opacity = DesktopSetting("opacity", 1.0)
    let sleepAfter = DesktopSetting("sleepAfter", 60)
    let privacy = DesktopSetting("privacy", false)
    let sound = DesktopSetting("sound", false)
    let festival = DesktopSetting("festival", false)
    let cup = DesktopSetting("cup", true)
    let alwaysOnTop = DesktopSetting("alwaysOnTop", true)
}
