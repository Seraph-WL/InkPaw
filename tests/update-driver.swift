// Compiled only inside a temporary app with a private loopback feed and
// disposable signing keys. It cannot contact GitHub or open the user's app.
import AppKit
import CryptoKit

@main
struct DriverCheck {
    @MainActor static func main() throws {
        if CommandLine.arguments.count == 3, CommandLine.arguments[1] == "--make-test-key" {
            let key = Curve25519.Signing.PrivateKey()
            try key.rawRepresentation.base64EncodedData().write(
                to: URL(fileURLWithPath: CommandLine.arguments[2]), options: .withoutOverwriting)
            print(key.publicKey.rawRepresentation.base64EncodedString())
            return
        }
        let bundle = Bundle.main
        guard let id = bundle.bundleIdentifier, id.hasPrefix("local.inkpaw.update-test-"),
              let url = bundle.infoDictionary?["SUFeedURL"] as? String,
              url.hasPrefix("http://127.0.0.1:") else { fatalError("Not a fixture") }
        if bundle.infoDictionary?["CFBundleVersion"] as? String == "57" {
            try Data("installed".utf8).write(to: bundle.bundleURL.deletingLastPathComponent().appendingPathComponent("relaunched"))
            return
        }
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let defaults = UserDefaults.standard
        defaults.removePersistentDomain(forName: id)
        let command = CommandLine.arguments.dropFirst().first ?? "manual"
        var previous = ""
        var controller: DesktopUpdates!
        controller = DesktopUpdates(defaults: defaults) { result in
            guard let state = result["status"] as? String else { fatalError() }
            if state == "idle" {
                if command == "close-check" && previous == "checking" {
                    print("dismissed")
                    precondition(controller.skippedVersion == nil)
                    DispatchQueue.main.asyncAfter(deadline: .now()+0.3) { app.terminate(nil) }
                    return
                }
                if !previous.isEmpty && ["skip","skipped","manualSkipped"].contains(command) {
                    precondition(controller.skippedVersion == "1.0.0")
                    print("skipped")
                    DispatchQueue.main.asyncAfter(deadline:.now()+0.3) { app.terminate(nil) }
                }
                return
            }
            if previous != state { print(state); fflush(stdout) }
            let retrying = previous == "downloading" && state == "checking"
            previous = state
            if command == "disable-on-retry" && retrying {
                DispatchQueue.main.async { controller.setAutomatic(false) }
            }
            if ["ready", "downloading"].contains(state) {
                precondition(result["version"] as? String == "1.0.0")
                precondition(result["notes"] as? String == "## Test\n- **Safe** & signed")
            }
            if state == "ready" {
                let secondary = controller.installerURL?.host == "github.com"
                precondition(controller.installerURL?.absoluteString.hasSuffix(secondary ? "/releases/download/v1.0.0/InkPaw-macOS.dmg" : "/downloads/InkPaw-1.0.0.dmg")==true)
            } else {precondition(controller.installerURL==nil)}
            if state == "available" {
                DispatchQueue.main.async {
                    if ["skip","manualSkipped"].contains(command) { controller.skip() }
                    else { controller.downloadOffer() }
                }
            } else if state == "ready" && command == "quit" && !controller.pendingInstallOnQuit {
                controller.deferInstall()
            } else if state == "ready" && command == "install" {
                DispatchQueue.main.asyncAfter(deadline: .now()+0.25) { controller.install() }
            } else if state == "downloading" && command == "cancel" && (result["progress"] as? Int ?? 0) > 0 {
                controller.cancelDownload()
            } else if !["downloading","checking","installing"].contains(state) {
                DispatchQueue.main.asyncAfter(deadline: .now()+0.5) {
                    if command == "quit" { precondition(controller.pendingInstallOnQuit); controller.prepareToQuit() }
                    defaults.removePersistentDomain(forName: id)
                    app.terminate(nil)
                }
            }
        }
        precondition(controller.automatic)
        controller.setAutomatic(false)
        defaults.set("1.0.0",forKey:"skippedVersion")
        precondition(!controller.shouldOffer("1.0.0",manual:false))
        precondition(controller.shouldOffer("1.0.0",manual:true))
        precondition(controller.shouldOffer("1.0.1",manual:false))
        defaults.removeObject(forKey:"skippedVersion")
        precondition(!DesktopUpdates.accepts(version:"1.0.0",build:"55",url:URL(string:"http://127.0.0.1/a")))
        precondition(!DesktopUpdates.accepts(version:"0.8.0",build:"61",url:URL(string:"http://127.0.0.1/a")))
        precondition(!DesktopUpdates.accepts(version:"1.0.0-rc.1",build:"61",url:URL(string:"http://127.0.0.1/a")))
        precondition(!DesktopUpdates.accepts(version:"1.0.0",build:"57",url:URL(string:"https://example.com/a")))
        let reset = bundle.infoDictionary?["CFBundleShortVersionString"] as? String == "1.0.4"
        precondition(DesktopUpdates.accepts(version:"1.0.0",build:"64",url:URL(string:"https://inkpaw.wgpstudio.site/downloads/InkPaw-1.0.0-mac.zip")) == !reset)
        precondition(!DesktopUpdates.accepts(version:"1.0.0",build:"57",url:URL(string:"https://inkpaw.wgpstudio.site/downloads/InkPaw-1.0.1-mac.zip")))
        precondition(DesktopUpdates.message(for: URLError(.timedOut)) == "timeout")
        precondition(DesktopUpdates.message(for: URLError(.notConnectedToInternet)) == "offline")
        if ["skipped","manualSkipped"].contains(command) { defaults.set("1.0.0",forKey:"skippedVersion") }
        if !["manual","manualSkipped","skip"].contains(command) { controller.setAutomatic(true) }
        DispatchQueue.main.async {
            controller.check(background: !["manual","manualSkipped","close-check"].contains(command))
            if command == "close-check" { controller.later() }
            controller.check(background: true)
        }
        DispatchQueue.main.asyncAfter(deadline: .now()+40) { print("stalled"); exit(2) }
        app.run()
    }
}
