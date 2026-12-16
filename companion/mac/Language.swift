import Foundation

extension Bundle {
    var inkPawVersion: String {
        object(forInfoDictionaryKey:"InkPawDisplayVersion") as? String
            ?? object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? ""
    }
}

enum InkLanguage {
    static func setting(_ defaults:UserDefaults = .standard) -> String {
        let choice = defaults.string(forKey: "language") ?? "auto"
        return ["zh","ja","en","zh-TW","ko"].contains(choice) ? choice : "auto"
    }
    static var system: String {
        let locale = Locale.Language(identifier: Locale.preferredLanguages.first ?? "en")
        if locale.languageCode?.identifier == "zh", locale.script?.identifier == "Hant" { return "zh-TW" }
        return locale.languageCode?.identifier ?? "en"
    }
    private static let phrases: [String:[String]] = {
        guard let url = Bundle.main.url(forResource: "catalog", withExtension: "js", subdirectory: "web/locales"),
              let contents = try? String(contentsOf: url, encoding: .utf8) else { return [:] }
        var result: [String:[String]] = [:]
        for line in contents.split(separator: "\n") where !line.hasPrefix("//") {
            let cells=line.components(separatedBy:"|")
            if cells.count == 5 { result[cells[0]] = cells }
        }
        return result
    }()
    static func text(_ source: String, defaults:UserDefaults = .standard) -> String {
        let choice=setting(defaults), lang=choice=="auto" ? system : choice
        if lang == "zh" { return source }
        if source.hasPrefix("墨爪键盘猫 "), source.hasSuffix(" · 离线版") {
            return source.replacingOccurrences(of:"墨爪键盘猫",with:"InkPaw").replacingOccurrences(of:" · 离线版",with:"")
        }
        let column = ["ja":2, "zh-TW":3, "ko":4][lang] ?? 1
        return phrases[source]?[column] ?? source
    }
}
