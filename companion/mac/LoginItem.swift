import Foundation
import ServiceManagement

// The OS owns the on/off state. The marker only prevents a later launch or
// update from recreating a login item that the user removed in System Settings.
@MainActor
final class LoginItem {
    static let initialized = "loginDefaultApplied"
    private let defaults: UserDefaults
    private let available: Bool
    private let status: () -> SMAppService.Status
    private let change: (Bool) throws -> Void
    private var failure = ""

    init(defaults: UserDefaults, available: Bool = !MacInstallLocation.isTemporary,
         status: @escaping () -> SMAppService.Status = { SMAppService.mainApp.status },
         change: @escaping (Bool) throws -> Void = { enabled in
             if enabled { try SMAppService.mainApp.register() }
             else { try SMAppService.mainApp.unregister() }
         }) {
        self.defaults = defaults
        self.available = available
        self.status = status
        self.change = change
    }

    func applyInitialDefault() {
        guard available, !defaults.bool(forKey: Self.initialized) else { return }
        defaults.set(true, forKey: Self.initialized)
        guard status() == .notRegistered else { return }
        set(true)
    }

    func set(_ enabled: Bool) {
        guard available else { return }
        defaults.set(true, forKey: Self.initialized)
        failure = ""
        let before = status()
        if enabled && (before == .enabled || before == .requiresApproval) { return }
        if !enabled && before == .notRegistered { return }
        do { try change(enabled) }
        catch { failure = error.localizedDescription }
    }

    var settings: [String: Any] {
        if !available {
            return ["on":false, "disabled":true, "approval":false,
                    "status": InkLanguage.text("请先将墨爪复制到「应用程序」，再从那里打开。", defaults: defaults)]
        }
        let value = status()
        return ["on": value == .enabled || value == .requiresApproval,
                "approval": value == .requiresApproval,
                "status": value == .requiresApproval ? "请在系统登录项中允许墨爪。" : failure]
    }

    static var statusLabel: String {
        switch SMAppService.mainApp.status {
        case .enabled: return "enabled"
        case .requiresApproval: return "requiresApproval"
        case .notRegistered: return "notRegistered"
        case .notFound: return "notFound"
        @unknown default: return "unknown"
        }
    }
}
