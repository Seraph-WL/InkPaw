import AppKit
#if INKPAW_UPDATES
import Sparkle
#endif

// The app owns the quiet schedule. Sparkle owns validation, staging and
// replacement. Neither the feed nor an installer URL comes from WebKit.
@MainActor
final class DesktopUpdates: NSObject {
    private let defaults: UserDefaults
    private let send: ([String: Any]) -> Void
    private var scheduled: Timer?
    private var background = false
    private var closedWhileChecking = false
    private var cancelled = false
    private var version: String?
    private var notes = ""
    var present: (() -> Void)?
    var canCheckInBackground: () -> Bool = { true }
    var skippedVersion: String? { defaults.string(forKey:"skippedVersion") }
    var pendingInstallOnQuit: Bool {
        guard let version else { return false }
        return defaults.string(forKey:"pendingInstallOnQuit") == version && status == "ready"
    }
    func shouldOffer(_ candidate: String, manual: Bool) -> Bool {
        manual || skippedVersion != candidate
    }
    private(set) var state: [String: Any] = ["status": "idle"]
    var automatic: Bool { defaults.object(forKey: "autoUpdate") as? Bool ?? true }
    private var status: String { state["status"] as? String ?? "idle" }

    init(defaults: UserDefaults, send: @escaping ([String: Any]) -> Void) {
        self.defaults = defaults
        self.send = send
    }

    private func report(_ next: String, _ progress: Int? = nil) {
        var message: [String: Any] = ["status":next, "autoUpdate":automatic]
        if let version, ["available","downloading","ready","installing"].contains(next) {
            message["version"] = version
            message["notes"] = notes
            message["pendingInstallOnQuit"] = next == "ready" && defaults.string(forKey:"pendingInstallOnQuit") == version
        }
        #if INKPAW_UPDATES
        if next == "downloading" {
            message["received"] = received
            message["total"] = expected
            message["verifying"] = verifying
        }
        #endif
        if let progress { message["progress"] = progress }
        state = message
        send(message)
        if background && (next == "available" || next == "ready") { present?() }
    }

    func setAutomatic(_ enabled: Bool) {
        defaults.set(enabled, forKey: "autoUpdate")
        state["autoUpdate"] = enabled
        send(state)
        #if INKPAW_UPDATES
        if !enabled && background {
            if status == "downloading" { cancelDownload() }
            // A package retry checks the fallback feed before downloading.
            // Turning off automatic downloads must cancel that handoff too.
            if status == "checking", retryBuild != nil {
                cancelled = true
                let stop = cancel
                cancel = nil
                stop?()
                report("cancelled")
            }
        }
        #endif
        schedule()
    }

    func cancelDownload() {
        #if INKPAW_UPDATES
        guard status == "downloading", !verifying else { return }
        cancelled = true
        let stop = cancel
        cancel = nil
        stop?()
        report("cancelled")
        #endif
    }

    // Old appcasts may not embed a description. Fetch only the public body
    // of this exact release, never a URL supplied by the page or the notes.
    #if INKPAW_UPDATES
    private func loadNotes(_ tag: String) {
        guard notes.isEmpty,
              let feed = Bundle.main.infoDictionary?["InkPawFallbackFeedURL"] as? String,
              let source = URL(string:feed), source.host == "github.com" else { return }
        let path = source.pathComponents.dropFirst().prefix(2).joined(separator:"/")
        guard let url = URL(string:"https://api.github.com/repos/\(path)/releases/tags/v\(tag)") else { return }
        Task { [weak self] in
            let session = URLSession(configuration:.ephemeral)
            defer { session.finishTasksAndInvalidate() }
            var request = URLRequest(url:url,timeoutInterval:8)
            request.setValue("InkPaw",forHTTPHeaderField:"User-Agent")
            guard let (data,response) = try? await session.data(for:request),
                  (response as? HTTPURLResponse)?.statusCode == 200, data.count <= 1_048_576,
                  let release = try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                  release["tag_name"] as? String == "v"+tag,
                  let body = release["body"] as? String, let self, version == tag,
                  ["available","downloading","ready"].contains(status) else { return }
            notes = String(body.prefix(32768))
            state["notes"] = notes
            send(state)
        }
    }
    #endif

    func downloadOffer() {
        #if INKPAW_UPDATES
        guard status == "available", let reply = offer else { return }
        offer = nil
        background = false
        if version == skippedVersion { defaults.removeObject(forKey:"skippedVersion") }
        report("downloading",0)
        reply(.install)
        #endif
    }

    func skip() {
        #if INKPAW_UPDATES
        guard let version, ["available","ready"].contains(status) else { return }
        defaults.set(version,forKey:"skippedVersion")
        defaults.removeObject(forKey:"pendingInstallOnQuit")
        background = false
        let decline = offer, discard = finish
        offer = nil
        finish = nil
        decline?(.dismiss)
        discard?(.skip)
        report("idle")
        schedule()
        #endif
    }

    func later() {
        #if INKPAW_UPDATES
        if status == "checking" && !background && retryBuild == nil {
            // There will be no window to answer Sparkle's eventual offer.
            closedWhileChecking = true
            return
        }
        guard status == "available" else { return }
        let decline = offer
        offer = nil
        decline?(.dismiss)
        report("idle")
        schedule()
        #endif
    }

    func deferInstall() {
        guard status == "ready", let version else { return }
        defaults.set(version,forKey:"pendingInstallOnQuit")
        background = false
        report("ready")
    }

    func prepareToQuit() {
        #if INKPAW_UPDATES
        guard status == "ready", let reply = finish else { return }
        finish = nil
        // Sparkle's prepared installer watches for termination. Dismiss keeps
        // that handoff armed, skip aborts a staged installation.
        reply(pendingInstallOnQuit ? .dismiss : .skip)
        defaults.removeObject(forKey:"pendingInstallOnQuit")
        #endif
    }

    func stop() {
        scheduled?.invalidate()
        scheduled = nil
    }

    func schedule() {
        stop()
        // No prompt or network request during the welcome sequence.
        let age = Date().timeIntervalSince1970 - defaults.double(forKey: "lastUpdateCheck")
        let interval = max(60, 86400 - max(0, age))
        scheduled = Timer.scheduledTimer(withTimeInterval: interval, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                if self.canCheckInBackground() { self.check(background: true) }
                else { self.schedule() }
            }
        }
        scheduled?.tolerance = min(180, interval * 0.1)
    }

    func check(background: Bool = false) {
        if ["checking","available","downloading","installing","ready"].contains(status) {
            if !background {
                if status == "checking" { self.background = false; closedWhileChecking = false }
                send(state)
            }
            return
        }
        #if INKPAW_UPDATES
        self.background = background
        closedWhileChecking = false
        useBackup = false
        retryBuild = nil
        offeredBuild = nil
        cancelled = false
        version = nil
        notes = ""
        verifying = false
        defaults.removeObject(forKey:"pendingInstallOnQuit")
        defaults.set(Date().timeIntervalSince1970, forKey: "lastUpdateCheck")
        schedule()
        do {
            if !started {
                try updater.start()
                started = true
            }
            guard updater.canCheckForUpdates else { report("error"); return }
            report("checking")
            updater.checkForUpdates()
        } catch {
            report(Self.message(for: error))
        }
        #else
        // Stand-alone native test harnesses do not embed Sparkle.
        report("unsupported")
        #endif
    }

    // The DMG is an optional separate download. A normal update uses
    // Sparkle's signed ZIP and never opens a browser.
    var installerURL: URL? {
        #if INKPAW_UPDATES
        guard status == "ready", finish != nil, let version else { return nil }
        if useBackup { return Self.archiveURL(for: version)?.deletingPathExtension().appendingPathExtension("dmg") }
        return URL(string:"https://inkpaw.wgpstudio.site/downloads/InkPaw-\(version).dmg")
        #else
        return nil
        #endif
    }

    func install() {
        #if INKPAW_UPDATES
        guard status == "ready", let reply = finish else { send(state); return }
        finish = nil
        defaults.removeObject(forKey:"pendingInstallOnQuit")
        report("installing")
        reply(.install)
        #else
        report("unsupported")
        #endif
    }

    #if INKPAW_UPDATES
    private var started = false
    private var useBackup = false
    private var offeredBuild: String?
    private var retryBuild: String?
    private var retryPending = false
    private lazy var updater = SPUUpdater(hostBundle: .main, applicationBundle: .main, userDriver: self, delegate: self)
    private var cancel: (() -> Void)?
    private var finish: ((SPUUserUpdateChoice) -> Void)?
    private var offer: ((SPUUserUpdateChoice) -> Void)?
    private var verifying = false
    private var expected: UInt64 = 0
    private var received: UInt64 = 0

    private static func archiveURL(for version: String) -> URL? {
        URL(string:"https://github.com/Seraph-WL/InkPaw/releases/download/v\(version)/InkPaw-macOS.zip")
    }

    static func accepts(version: String, build: String, url: URL?) -> Bool {
        guard version.count <= 32, version.range(of: #"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$"#,
              options: .regularExpression) != nil,
              let next = Int(build), let current = Bundle.main.infoDictionary?["CFBundleVersion"] as? String,
              let installed = Int(current), next > installed,
              let base = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String,
              let url else { return false }
        let order = version.compare(base, options: .numeric)
        let label = Bundle.main.infoDictionary?["InkPawDisplayVersion"] as? String ?? base
        guard order == .orderedDescending || (order == .orderedSame && label.hasPrefix(base + "-")) else { return false }
        #if INKPAW_UPDATE_TESTS
        if url.scheme == "http" && url.host == "127.0.0.1" { return true }
        #endif
        return url.absoluteString == archiveURL(for: version)?.absoluteString ||
            url.absoluteString == "https://inkpaw.wgpstudio.site/downloads/InkPaw-\(version)-mac.zip"
    }

    static func message(for error: Error, checkingFeed: Bool = false) -> String {
        var current = error as NSError
        var result = "error"
        for _ in 0..<8 {
            if current.domain == NSURLErrorDomain {
                if current.code == NSURLErrorTimedOut { return "timeout" }
                if current.code != NSURLErrorCancelled { result = "offline" }
            }
            if current.domain == SUSparkleErrorDomain, let reason = SUError(rawValue: Int32(clamping: current.code)) {
                switch reason {
                case .noUpdateError: return "current"
                case .runningFromDiskImageError, .runningTranslocated: return "unsupported"
                case .signatureError, .validationError, .downgradeError, .appcastParseError: return "invalid"
                case .appcastError, .downloadError:
                    // Sparkle 2.11 can return only the HTTP status in parentheses
                    // in its innermost download error instead of an HTTPURLResponse.
                    if checkingFeed && current.localizedDescription.contains("(404)") { return "unpublished" }
                    result = "offline"
                default: break
                }
            }
            if checkingFeed && current.userInfo.values.contains(where: { ($0 as? HTTPURLResponse)?.statusCode == 404 }) { return "unpublished" }
            guard let underlying = current.userInfo[NSUnderlyingErrorKey] as? NSError else { break }
            current = underlying
        }
        return result
    }
    #endif
}

#if INKPAW_UPDATES
extension DesktopUpdates: SPUUserDriver, SPUUpdaterDelegate {
    func feedURLString(for updater: SPUUpdater) -> String? {
        Bundle.main.infoDictionary?[useBackup ? "InkPawFallbackFeedURL" : "SUFeedURL"] as? String
    }

    // Retry a transport failure once. Sparkle must validate the second feed
    // independently. Never carry a download decision over to a different version.
    private func prepareRetry(_ error: Error) -> Bool {
        guard !useBackup, !cancelled, !verifying, ["checking","downloading"].contains(status),
              ["offline","timeout","unpublished"].contains(Self.message(for:error, checkingFeed: status == "checking")),
              Bundle.main.infoDictionary?["InkPawFallbackFeedURL"] != nil else { return false }
        retryBuild = status == "downloading" ? offeredBuild : nil
        retryPending = true
        useBackup = true
        return true
    }

    func show(_ request: SPUUpdatePermissionRequest, reply: @escaping (SUUpdatePermissionResponse) -> Void) {
        reply(SUUpdatePermissionResponse(automaticUpdateChecks: false, sendSystemProfile: false))
    }

    func showUserInitiatedUpdateCheck(cancellation: @escaping () -> Void) {
        cancel = cancellation
    }

    func showUpdateFound(with item: SUAppcastItem, state: SPUUserUpdateState,
                         reply: @escaping (SPUUserUpdateChoice) -> Void) {
        cancel = nil
        if cancelled { reply(.dismiss); return }
        if closedWhileChecking && state.stage != .installing {
            reply(.dismiss)
            report("idle")
            schedule()
            return
        }
        if let retryBuild, item.displayVersionString != version || item.versionString != retryBuild {
            report("invalid")
            reply(.dismiss)
            return
        }
        guard !item.isInformationOnlyUpdate,
              Self.accepts(version: item.displayVersionString, build: item.versionString, url: item.fileURL) else {
            report("invalid")
            reply(.dismiss)
            return
        }
        let bundle = Bundle.main.bundleURL
        // Avoid an elevation prompt during a background check.
        guard FileManager.default.isWritableFile(atPath: bundle.path),
              FileManager.default.isWritableFile(atPath: bundle.deletingLastPathComponent().path) else {
            report("unsupported")
            reply(.dismiss)
            return
        }
        guard shouldOffer(item.displayVersionString, manual:!background) else {
            reply(state.stage == .installing ? .skip : .dismiss)
            report("idle")
            return
        }
        offeredBuild = item.versionString
        version = item.displayVersionString
        notes = String((item.itemDescription ?? "").prefix(32768))
        loadNotes(item.displayVersionString)
        if state.stage == .installing {
            finish = reply
            report("ready")
            return
        }
        expected = item.contentLength
        received = 0
        offer = reply
        if (background && automatic) || (!background && retryBuild != nil) {
            report("downloading",0)
            offer = nil
            reply(.install)
        } else { report("available") }
    }

    func showUpdateReleaseNotes(with downloadData: SPUDownloadData) {}
    func showUpdateReleaseNotesFailedToDownloadWithError(_ error: Error) {}

    func showUpdateNotFoundWithError(_ error: Error, acknowledgement: @escaping () -> Void) {
        if !cancelled {
            let reason = (error as NSError).userInfo[SPUNoUpdateFoundReasonKey] as? NSNumber
            switch reason.flatMap({ SPUNoUpdateFoundReason(rawValue: $0.int32Value) }) {
            case .systemIsTooOld, .systemIsTooNew, .hardwareDoesNotSupportARM64: report("unsupported")
            default: report("current")
            }
        }
        acknowledgement()
    }

    func showUpdaterError(_ error: Error, acknowledgement: @escaping () -> Void) {
        finish = nil
        offer = nil
        if !cancelled && !prepareRetry(error) { report(Self.message(for: error, checkingFeed: status == "checking")) }
        acknowledgement()
    }

    func showDownloadInitiated(cancellation: @escaping () -> Void) {
        if cancelled { cancellation() } else { cancel = cancellation }
    }

    func showDownloadDidReceiveExpectedContentLength(_ expectedContentLength: UInt64) {
        expected = expectedContentLength
        received = 0
    }

    func showDownloadDidReceiveData(ofLength length: UInt64) {
        guard !cancelled else { return }
        received += length
        guard expected > 0 else { report("downloading"); return }
        let progress = Int(min(99, 100 * Double(received) / Double(expected)))
        if progress != state["progress"] as? Int { report("downloading", progress) }
    }

    func showDownloadDidStartExtractingUpdate() {
        cancel = nil
        verifying = true
        if !cancelled { report("downloading",100) }
    }

    func showExtractionReceivedProgress(_ progress: Double) {}

    func showReady(toInstallAndRelaunch reply: @escaping (SPUUserUpdateChoice) -> Void) {
        if cancelled { reply(.skip); return }
        finish = reply
        report("ready")
    }

    func showInstallingUpdate(withApplicationTerminated applicationTerminated: Bool,
                              retryTerminatingApplication: @escaping () -> Void) {
        report("installing")
    }

    func showUpdateInstalledAndRelaunched(_ relaunched: Bool, acknowledgement: @escaping () -> Void) {
        acknowledgement()
    }

    func dismissUpdateInstallation() { cancel = nil }

    func updater(_ updater: SPUUpdater, didFinishUpdateCycleFor updateCheck: SPUUpdateCheck, error: Error?) {
        cancel = nil
        if retryPending || (error.map(prepareRetry) ?? false) {
            retryPending = false
            guard !cancelled else { return }
            // Finish the old Sparkle cycle before launching the fallback check.
            DispatchQueue.main.async { [weak self] in
                guard let self, !self.cancelled else { return }
                guard self.updater.canCheckForUpdates else { self.report("offline"); return }
                self.report("checking")
                self.updater.checkForUpdates()
            }
            return
        }
        if ["checking","downloading"].contains(status) {
            report(cancelled ? "idle" : error.map { Self.message(for: $0, checkingFeed: status == "checking") } ?? "error")
        }
    }
}
#endif
