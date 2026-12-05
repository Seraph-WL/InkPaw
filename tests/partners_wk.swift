import Cocoa
import WebKit
import CryptoKit

@main enum PartnersCheck {
    struct Failure: Error { let detail: String }
    @MainActor final class Relay {
        let socket: PartnerLAN, hostPort: Int, key: SymmetricKey
        var guestPort: Int?, seen = [[UInt8]]()
        init(_ invite: String) throws {
            let data = Data(base64Encoded:String(invite.dropFirst(8)))!
            let info = try JSONSerialization.jsonObject(with:data) as! [String:Any]
            hostPort = info["port"] as! Int
            key = SymmetricKey(data:Data(base64Encoded:info["key"] as! String)!)
            socket = try PartnerLAN(id: UUID().uuidString)
        }
        func code(_ invite:String) throws -> String {
            var object = try JSONSerialization.jsonObject(with:Data(base64Encoded:String(invite.dropFirst(8)))!) as! [String:Any]
            object["ip"]="127.0.0.1"; object["port"]=Int(socket.port)
            return "inklan1." + (try JSONSerialization.data(withJSONObject:object)).base64EncodedString()
        }
        func poll() {
            socket.poll { frame in
                guard let port=frame["port"] as? UInt16, let bytes=frame["bytes"] as? [UInt8],
                      let box=try? AES.GCM.SealedBox(combined:Data(bytes)),
                      let clear=try? AES.GCM.open(box,using:key), clear.count==6 else {return}
                seen.append(Array(clear))
                if Int(port) != hostPort { guestPort=Int(port) }
                if let destination = Int(port)==hostPort ? guestPort : hostPort {
                    socket.send(["ip":"127.0.0.1","port":destination,"bytes":bytes])
                }
            }
        }
    }
    @MainActor static func js(_ view: WKWebView, _ expression: String) async throws -> Any? {
        try await view.evaluateJavaScript(expression)
    }
    static func quoted(_ value: String) -> String { String(decoding: try! JSONEncoder().encode(value), as: UTF8.self) }
    @MainActor static func wait(_ label: String, _ view: WKWebView, _ expression: String) async throws {
        for _ in 0..<160 {
            if (try? await js(view, expression)) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        let status = try? await js(view, "[document.querySelector('#peer-status')?.textContent,document.querySelector('#agent-status')?.textContent,typeof RTCPeerConnection].join(' | ')")
        throw Failure(detail: "\(label) timed out: \(String(describing: status))")
    }
    @MainActor static func run() async throws {
        var apps = [AppDelegate](), suites = [String]()
        defer {
            for (app, suite) in zip(apps, suites) {
                app.settings.window?.close(); app.main.panel.orderOut(nil)
                app.defaults.removePersistentDomain(forName: suite)
            }
        }
        for _ in 0..<2 {
            let suite = "local.inkpaw.partner-check." + UUID().uuidString
            let app = AppDelegate(defaults: UserDefaults(suiteName: suite)!)
            suites.append(suite); apps.append(app)
            app.statusReports = false
            app.cats = [CatPanel(app: app, index: 0)]
            app.main.panel.setContentSize(designSize)
            app.main.panel.alphaValue = 0.01
            app.main.panel.orderFrontRegardless()
            app.settings.show()
            app.settings.window?.alphaValue = 0.02
            try await wait("settings boot", app.settings.view!, "typeof window.inkPartners?.typing==='function'")
            try await wait("cat boot", app.main.webView, "typeof window.cat?.test==='function'")
            _ = try await js(app.main.webView, "window.received=[];const realTest=cat.test.bind(cat);cat.test=id=>{received.push(id);return realTest(id)};1")
            _ = try await js(app.settings.view!, """
            window.val=(id,value)=>{let x=document.getElementById(id);x.value=value};
            window.clickID=id=>document.getElementById(id).click();1
            """)
        }
        let a = apps[0].settings.view!, b = apps[1].settings.view!
        _ = try await js(a, "clickID('peer-invite');1")
        try await wait("host invitation", a, "document.getElementById('peer-output').value.startsWith('inklan1.')")
        let offer = try await js(a, "document.getElementById('peer-output').value") as! String
        let relay=try Relay(offer), hosts=apps
        let pump=Timer(timeInterval:0.025,repeats:true) { _ in MainActor.assumeIsolated {
            relay.poll(); for app in hosts { app.settings.samplePartnerTyping() }
        }}
        RunLoop.main.add(pump,forMode:.common)
        defer {pump.invalidate()}
        _ = try await js(b, "val('peer-input',\(quoted(try relay.code(offer))));clickID('peer-join');1")
        let connected = "!document.getElementById('peer-motion-2').parentElement.parentElement.hidden"
        try await wait("host connected", a, connected)
        try await wait("guest connected", b, connected)
        _ = try await js(a, "clickID('peer-motion-2');1")
        try await wait("remote native stretch", apps[1].main.webView, "received.includes('stretch')")
        _ = try await js(b, "clickID('peer-motion-1');1")
        try await wait("return native action", apps[0].main.webView, "received.includes('curious')")
        _ = try await js(a, "clickID('peer-typing');1")
        try await Task.sleep(nanoseconds: 200_000_000)
        for code in [0, 1, 2] { apps[0].handleKey(code, down: true); apps[0].handleKey(code, down: false) }
        try await Task.sleep(nanoseconds: 2_100_000_000)
        apps[0].settings.samplePartnerTyping()
        try await wait("anonymous activity", apps[1].main.webView, "received.includes('friendtyping')")
        let actions=relay.seen.filter{$0[1]<250}.map{[$0[0],$0[1]]}
        guard actions == [[1,2],[0,1],[1,0]] else {throw Failure(detail:"Unexpected actions on wire")}
        apps[0].settings.window?.performClose(nil)
        _ = try await js(b, "clickID('peer-motion-4');1")
        try await wait("desktop peer stays active with settings closed", apps[0].main.webView, "received.includes('yawn')")
        apps[0].settings.show()
        _ = try await js(b, "clickID('peer-leave');1")
        try await wait("peer disconnect", a, "document.getElementById('peer-motion-2').parentElement.parentElement.hidden")
        print("PASS two real native UDP endpoints + WKWebViews: authenticated AES-GCM frames, both directions, three keypresses collapsed into one anonymous state and disconnect")

        let url = CommandLine.arguments[1]
        _ = try await js(a, "val('agent-url',\(quoted(url)));val('agent-model','test-model');val('agent-key','session-only-test');val('agent-message','User asked explicitly');clickID('agent-send');1")
        try await wait("local AI response", a, "document.getElementById('agent-history').textContent.includes('<b>mock reply</b>')")
        _ = try await js(a, "val('agent-message','Next explicit turn');clickID('agent-send');1")
        try await wait("conversation with history", a, "document.getElementById('agent-history').children.length===4")
        try await wait("text-only rendering", a, "!document.querySelector('#agent-history b') && !!document.querySelector('#agent-history span[translate=no]')")
        _ = try await js(a, "clickID('agent-clear');val('agent-key','');val('agent-message','Local model without key');clickID('agent-send');1")
        try await wait("local service without a key", a, "document.getElementById('agent-history').children.length===2")
        _ = try await js(a, "clickID('agent-clear');val('agent-key','session-only-test');val('agent-url',\(quoted(url + "/redirect")));val('agent-message','redirect test');clickID('agent-send');1")
        try await wait("provider redirect blocked", a, "document.getElementById('agent-status').textContent.includes('307')")
        for (app, suite) in zip(apps, suites) {
            let prefs = String(describing: app.defaults.persistentDomain(forName: suite))
            if prefs.contains("session-only-test") || prefs.contains("User asked explicitly") { throw Failure(detail: "secret or transcript persisted") }
        }
        print("PASS explicit AI requests, previous turns, plain text output, redirect rejection and in-memory credentials")
    }
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in
            do { try await run(); exit(0) } catch { fputs("CHECK FAILED: \(error)\n", stderr); exit(1) }
        }
        app.run()
    }
}
