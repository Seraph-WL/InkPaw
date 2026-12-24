import Foundation
import ServiceManagement

// The OS owns the on/off state. The marker only prevents a later launch or
// update from recreating a login item that the user removed in System Settings.
@MainActor
final class LoginItem {
    static let initialized = "loginDefaultApplied"
    private static let pending = "loginDefaultPending"
    private let defaults: UserDefaults
    private let available: Bool
    private let status: () -> SMAppService.Status
    private let change: (Bool) throws -> Void
    private var failure = ""
    private var desired = true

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

    // Capture this before the first panel saves its position or starts the journal.
    func noteFirstLaunch() {
        guard available, defaults.object(forKey: Self.initialized) == nil,
              DesktopPreferences.isNewProfile(defaults) else { return }
        defaults.set(true, forKey: Self.pending)
    }

    private func finishDefault() {
        defaults.set(true, forKey: Self.initialized)
        defaults.removeObject(forKey: Self.pending)
    }

    // A fresh install can reach us before Launch Services can find the app.
    // Record the default only once the OS reports an entry. A failed attempt
    // must not be mistaken for a user opting out.
    @discardableResult
    func applyInitialDefault() -> Bool {
        guard available, !defaults.bool(forKey: Self.initialized) else { return false }
        guard defaults.bool(forKey: Self.pending) else { return false }
        failure = ""
        var value = status()
        if value == .notRegistered {
            do { try change(true) }
            catch { failure = error.localizedDescription }
            value = status()
        }
        if value == .enabled || value == .requiresApproval {
            finishDefault()
            failure = ""
            return false
        }
        if failure.isEmpty {
            failure = InkLanguage.text("系统暂未登记登录项，请稍后重试。", defaults: defaults)
        }
        return true
    }

    func startDefaultRegistration(refresh: @escaping () -> Void) {
        guard applyInitialDefault() else { return }
        // A manual change during the delay wins, including an explicit off.
        DispatchQueue.main.asyncAfter(deadline: .now()+2) { [weak self] in
            guard let self, !self.defaults.bool(forKey: Self.initialized) else { return }
            self.applyInitialDefault()
            refresh()
        }
    }

    func set(_ enabled: Bool) {
        guard available else { return }
        finishDefault()
        desired = enabled
        failure = ""
        let before = status()
        if enabled && (before == .enabled || before == .requiresApproval) { return }
        if !enabled && before == .notRegistered { return }
        do { try change(enabled) }
        catch { failure = error.localizedDescription }
        let value = status()
        let applied = enabled ? (value == .enabled || value == .requiresApproval) : value == .notRegistered
        if applied { failure = "" }
        else if failure.isEmpty { failure = InkLanguage.text(/*i18n*/ "未能更改登录项，请重试。", defaults:defaults) }
    }

    var settings: [String: Any] {
        if !available {
            return ["on":false, "disabled":true, "approval":false,
                    "status": InkLanguage.text("请先将墨爪复制到「应用程序」，再从那里打开。", defaults: defaults)]
        }
        let value = status()
        if desired ? (value == .enabled || value == .requiresApproval) : value == .notRegistered { failure = "" }
        return ["on": value == .enabled,
                "approval": value == .requiresApproval,
                "status": value == .requiresApproval ? InkLanguage.text("请在系统登录项中允许墨爪。", defaults:defaults) : failure]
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
