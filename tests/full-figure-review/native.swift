// Link with the companion/mac Swift sources excluding main.swift, using swiftc -parse-as-library.
import AppKit
import WebKit

enum ReviewError: Error { case missing(String) }

@main struct CaptureFigure {
    @MainActor static func run() async throws {
        let args = CommandLine.arguments
        let output = URL(fileURLWithPath: args[1], isDirectory: true)
        let page = URL(fileURLWithPath: args[2]).standardizedFileURL
        let driver = try String(contentsOfFile: args[3], encoding: .utf8)
        let suite = "local.inkpaw.figure-review." + UUID().uuidString
        let prefs = UserDefaults(suiteName: suite)!
        defer { prefs.removePersistentDomain(forName: suite) }
        let host = AppDelegate(defaults: prefs)
        host.statusReports = false
        let pet = CatPanel(app: host, index: 0, webDirectory: page.deletingLastPathComponent())
        host.cats = [pet]
        let view = pet.webView
        pet.panel.setFrame(NSRect(x:40,y:40,width:360,height:368), display:true)
        pet.panel.alphaValue = 0.02
        pet.panel.ignoresMouseEvents = true
        pet.panel.orderFrontRegardless()
        defer { pet.panel.orderOut(nil) }
        var url = URLComponents(url: page, resolvingAgainstBaseURL: false)!
        url.query = "dev&nopointer"
        view.loadFileURL(url.url!, allowingReadAccessTo: page.deletingLastPathComponent())
        var ready = false
        for _ in 0..<250 {
            ready = (try? await view.evaluateJavaScript("Boolean(window.cat?.step && K.cat?.art?.mesh?.name === 'InkPawFullFigure')")) as? Bool == true
            if ready { break }
            try await Task.sleep(for: .milliseconds(80))
        }
        guard ready else { throw ReviewError.missing("Active InkPawFullFigure in native CatPanel") }
        _ = try await view.evaluateJavaScript(driver)
        let scenes = args.count>4 ? Array(args.dropFirst(4)) : ["F1", "Numpad1", "mouse", "sleep", "turn"]
        for scene in scenes {
            let dir = output.appendingPathComponent(scene)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories:true)
            guard let frames = try await view.callAsyncJavaScript("return await beginReview(scene)", arguments:["scene":scene], in:nil, contentWorld:.page) as? Int else { throw ReviewError.missing(scene) }
            for index in 0..<frames {
                _ = try await view.evaluateJavaScript("reviewStep(\(index)); 1")
                if index%2 == 0 {
                    // Capture the actual WebKit compositor, including WebGL, through the panel's view.
                    let snapshot = try await view.takeSnapshot(configuration: nil)
                    guard let tiff = snapshot.tiffRepresentation, let rep = NSBitmapImageRep(data:tiff), let png = rep.representation(using:.png,properties:[:]) else { throw ReviewError.missing("WKWebView snapshot") }
                    try png.write(to:dir.appendingPathComponent(String(format:"%03d.png",index)))
                }
            }
            let samples = try await view.evaluateJavaScript("JSON.stringify(reviewLog)") as! String
            try samples.write(to:dir.appendingPathComponent("samples.json"), atomically:true, encoding:.utf8)
            print("Captured",scene,frames,"simulation frames"); fflush(stdout)
        }
        withExtendedLifetime(host) {}
    }
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in do { try await run(); exit(0) } catch { fputs("\(error)\n",stderr); exit(1) } }
        app.run()
    }
}
