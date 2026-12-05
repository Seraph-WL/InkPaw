// Build beside the native sources in a disposable bundle containing the shipped web resources.
import Cocoa
import WebKit

@main enum SettingsResidency {
    struct Failure: Error { let message:String }
    static func check(_ condition:Bool, _ message:String) throws {
        if !condition {throw Failure(message:message)}
    }
    @MainActor static func ready(_ settings: SettingsWindow) async throws {
        for _ in 0..<100 {
            if let view=settings.view,
               (try? await view.evaluateJavaScript("typeof inkCareCanRelease==='function' && document.readyState==='complete' && typeof care.coat==='string'")) as? Bool==true {return}
            try await Task.sleep(nanoseconds:100_000_000)
        }
        throw Failure(message:"settings failed to load")
    }
    static func rss(_ pid:Int) -> Int {
        let proc=Process(), pipe=Pipe()
        proc.executableURL=URL(fileURLWithPath:"/bin/ps")
        proc.arguments=["-p",String(pid),"-o","rss="];proc.standardOutput=pipe
        guard (try? proc.run()) != nil else {return -1}
        proc.waitUntilExit()
        return Int(String(decoding:pipe.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)) ?? 0
    }
    @MainActor static func run() async throws {
        let suite="local.inkpaw.perf."+UUID().uuidString
        let prefs=UserDefaults(suiteName:suite)!
        defer {prefs.removePersistentDomain(forName:suite)}
        let host=AppDelegate(defaults:prefs)
        host.statusReports=false
        host.cats=[CatPanel(app:host,index:0)]
        let settings=host.settings
        settings.show()
        try await ready(settings)
        _ = try await settings.view!.evaluateJavaScript("document.querySelector('[data-coat=ragdoll]').click(); true")
        _ = try await settings.view!.evaluateJavaScript("document.querySelector('nav [data-tab=\"衣柜\"]').click(); true")
        try await Task.sleep(nanoseconds:2_000_000_000)
        try check(prefs.string(forKey:"coat")=="ragdoll","coat selection failed to persist before closing")
        let pid=(settings.view!.value(forKey:"_webProcessIdentifier") as! NSNumber).intValue
        print("settings_open_pid=\(pid) rss_KiB=\(rss(pid))")
        settings.window!.close()
        try await Task.sleep(nanoseconds:1_000_000_000)
        print("settings_closed_1s_rss_KiB=\(rss(pid))")
        try await Task.sleep(nanoseconds:10_000_000_000)
        try check(settings.window==nil && settings.view==nil,"closed settings retained")
        print("settings_closed_11s_rss_KiB=\(rss(pid))")
        settings.show()
        try await ready(settings)
        let view=settings.view!
        try check((try await view.evaluateJavaScript("document.querySelector('[data-coat=ragdoll]').getAttribute('aria-pressed')")) as? String=="true","saved coat was lost")
        try check((try await view.evaluateJavaScript("document.body.dataset.page")) as? String=="衣柜","selected tab was lost")
        _ = try await view.evaluateJavaScript("const box=document.querySelector('#agent-message');box.value='test draft';box.dispatchEvent(new Event('input',{bubbles:true})); true")
        settings.window!.close()
        try await Task.sleep(nanoseconds:9_000_000_000)
        settings.show()
        try check(settings.view===view,"closed settings dropped an editor")
        try check((try await view.evaluateJavaScript("document.querySelector('#agent-message').value")) as? String=="test draft","draft discarded")
        print("PASS browse-only close, saved section, retained AI draft and reopening")
    }
    static func main() {
        let app=NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in do {try await run();exit(0)} catch {fputs("\(error)\n",stderr);exit(1)}}
        app.run()
    }
}
