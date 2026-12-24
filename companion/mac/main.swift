import AppKit
import WebKit

private enum LaunchMode {
    case desktop, snapshot(URL, String), settings(URL), pair(URL)

    init(arguments: [String]) {
        func value(for flag: String) -> String? {
            guard let offset = arguments.firstIndex(of: flag), arguments.indices.contains(offset + 1) else { return nil }
            return arguments[offset + 1]
        }
        if let path = value(for: "--pair-check") {
            self = .pair(URL(fileURLWithPath: path, isDirectory: true))
        } else if let path = value(for: "--settings-check") {
            self = .settings(URL(fileURLWithPath: path))
        } else if let path = value(for: "--snapshot") {
            self = .snapshot(URL(fileURLWithPath: path), value(for: "--js") ?? "0")
        } else {
            self = .desktop
        }
    }
}

private struct ProbeFailure: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

@MainActor
private enum SceneCheck {
    static func wait(for script: String, in view: WKWebView) async throws {
        for _ in 0..<200 {
            if (try? await view.evaluateJavaScript(script)) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(75))
        }
        throw ProbeFailure("The bundled page did not become ready.")
    }

    static func writePNG(of view: WKWebView, to file: URL) async throws {
        let picture = try await view.takeSnapshot(configuration: nil)
        guard let image = picture.cgImage(forProposedRect: nil, context: nil, hints: nil),
              let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
            throw ProbeFailure("WebKit returned an empty image.")
        }
        try png.write(to: file, options: .atomic)
    }

    static func snapshot(_ file: URL, setup: String) async throws {
        let scene = WKWebView(frame: CGRect(origin: .zero, size: designSize), configuration: ModelResource.configuration())
        scene.setValue(false, forKey: "drawsBackground")
        let window = NSWindow(contentRect: scene.bounds, styleMask: .borderless, backing: .buffered, defer: false)
        window.contentView = scene
        window.isOpaque = false
        window.backgroundColor = .clear
        window.ignoresMouseEvents = true
        window.alphaValue = 0.02
        window.orderFrontRegardless()
        defer { window.orderOut(nil) }
        guard scene.loadBundledPage("index") else { throw ProbeFailure("Missing web/index.html.") }
        try await wait(for: "typeof window.cat?.key === 'function' && !!\(CatPanel.projectedEyes)", in: scene)
        _ = try await scene.evaluateJavaScript(setup + "\n;cat.cursor(300,40); cat.key('KeyF',true); cat.state.ticks=0; true")
        try await Task.sleep(for: .seconds(1))
        let result = try await scene.evaluateJavaScript("""
            JSON.stringify({rafPerSec:cat.state.ticks, head:cat.hitTest(...\(CatPanel.projectedEyes)),
                            body:cat.hitTest(171,240), empty:cat.hitTest(20,20)})
            """)
        print("page state after 1s:", result ?? "nil")
        try await writePNG(of: scene, to: file)
    }

    static func run(_ mode: LaunchMode) async throws {
        NSApp.setActivationPolicy(.accessory)
        if case let .snapshot(file, setup) = mode {
            try await snapshot(file, setup: setup)
            return
        }
        // Diagnostics exercise real preference writes in their own short-lived domain.
        let domain = "local.inkpaw.diagnostic." + UUID().uuidString
        guard let defaults = UserDefaults(suiteName: domain) else { throw ProbeFailure("Unavailable preferences.") }
        defer { defaults.removePersistentDomain(forName: domain) }
        defaults.register(defaults: UserDefaults.standard.dictionaryRepresentation())
        let host = AppDelegate(defaults: defaults)
        host.statusReports = false
        host.cats = [CatPanel(app: host, index: 0)]
        switch mode {
        case let .settings(file):
            host.settings.show()
            guard let page = host.settings.view else { throw ProbeFailure("Missing settings window.") }
            try await wait(for: "document.readyState === 'complete' && !!document.querySelector('#habit-pomoFocus')", in: page)
            _ = try await page.evaluateJavaScript("""
                (() => { const slider = document.querySelector('#habit-pomoFocus');
                  slider.value = 30; slider.dispatchEvent(new Event('input', {bubbles:true})); return true; })()
                """)
            try await Task.sleep(for: .milliseconds(500))
            guard host.tune["pomoFocus"] as? Int == 30 else { throw ProbeFailure("Slider preference was not saved.") }
            print("saved tune:", host.tune)
            try await writePNG(of: page, to: file)
        case let .pair(directory):
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            host.cats.append(CatPanel(app: host, index: 1))
            for (index, cat) in host.cats.enumerated() {
                let origin = CGPoint(x: 400 - index * 260, y: 200)
                cat.panel.setFrame(CGRect(origin: origin, size: designSize), display: true)
                cat.panel.alphaValue = 0.02
                cat.panel.orderFrontRegardless()
                try await wait(for: "typeof window.cat?.friendEvent === 'function'", in: cat.webView)
            }
            host.tick()
            let receiver = host.cats[1].webView
            _ = try await receiver.evaluateJavaScript("""
                (() => { const dispatch = cat.friendEvent.bind(cat);
                   cat.friendEvent = event => { window.got = event; return dispatch(event); }; return true; })()
                """)
            _ = try await host.main.webView.evaluateJavaScript("window.webkit.messageHandlers.cat.postMessage({friend:'swat'});true")
            try await wait(for: "window.got === 'swat'", in: receiver)
            for (index, cat) in host.cats.enumerated() {
                let state = try await cat.webView.evaluateJavaScript("JSON.stringify({friend:cat.state.friend,got:window.got || null})")
                print("cat \(index + 1):", state ?? "nil")
                try await writePNG(of: cat.webView, to: directory.appendingPathComponent("cat\(index + 1).png"))
            }
        default:
            break
        }
    }
}

MainActor.assumeIsolated {
    // Read-only diagnostic. Does not start the app, change a setting, request
    // an entitlement or open a second window.
    if CommandLine.arguments.dropFirst().elementsEqual(["--startup-status"]) {
        let automatic = UserDefaults.standard.object(forKey: "autoUpdate") as? Bool ?? true
        print("login=\(LoginItem.statusLabel) autoUpdate=\(automatic)")
        exit(0)
    }
    let application = NSApplication.shared
    let mode = LaunchMode(arguments: CommandLine.arguments)
    switch mode {
    case .desktop:
        let desktop = AppDelegate()
        application.delegate = desktop
        withExtendedLifetime(desktop) { application.run() }
    default:
        Task { @MainActor in
            do {
                try await SceneCheck.run(mode)
                exit(EXIT_SUCCESS)
            } catch {
                FileHandle.standardError.write(Data((error.localizedDescription + "\n").utf8))
                exit(EXIT_FAILURE)
            }
        }
        application.run()
    }
}
