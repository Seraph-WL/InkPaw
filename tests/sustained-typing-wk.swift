// Run once per build in alternating order, with a fresh WKWebView process each time.
import Cocoa
import WebKit

struct Failure: Error { let reason: String }
@MainActor func measure() async throws {
    let file = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
    let config = ModelResource.configuration(webDirectory: file.deletingLastPathComponent())
    config.websiteDataStore = .nonPersistent()
    let seed = "let seed=3026;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);"
    config.userContentController.addUserScript(WKUserScript(source: seed, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    let view = WKWebView(frame: NSRect(x:0,y:0,width:360,height:368), configuration: config)
    let window = NSPanel(contentRect:view.frame, styleMask:[.borderless,.nonactivatingPanel], backing:.buffered, defer:false)
    window.contentView = view
    window.orderBack(nil)
    defer { window.orderOut(nil) }
    view.loadFileURL(file, allowingReadAccessTo:file.deletingLastPathComponent())
    func js(_ code: String) async throws -> Any? {
        try await withCheckedThrowingContinuation { c in
            view.evaluateJavaScript(code) { value,error in
                if let error { c.resume(throwing:error) } else { c.resume(returning:value) }
            }
        }
    }
    for _ in 0..<100 {
        if (try? await js("K.cat.art.id==='inkpaw'")) as? Bool == true { break }
        try await Task.sleep(nanoseconds:100_000_000)
    }
    guard (try await js("K.cat.art.id==='inkpaw'")) as? Bool == true,
          view.responds(to: NSSelectorFromString("_webProcessIdentifier")),
          let pid = view.value(forKey:"_webProcessIdentifier") as? NSNumber else { throw Failure(reason:"illustration or WebContent unavailable") }
    _ = try await js("cat.options({coat:'inkpaw',privacy:false,festival:false,sleepAfter:300,tune:{nightOn:false,breakAfter:0}});window.presses=0;void 0")
    func usage() throws -> (cpu: Double, rss: Double) {
        let proc = Process(), pipe = Pipe()
        proc.executableURL = URL(fileURLWithPath:"/bin/ps")
        proc.arguments = ["-p",pid.stringValue,"-o","rss=,time="]
        proc.standardOutput = pipe
        try proc.run()
        proc.waitUntilExit()
        let cols = String(decoding:pipe.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self).split(whereSeparator:{$0.isWhitespace})
        guard cols.count == 2, let rss = Double(cols[0]) else { throw Failure(reason:"WebContent exited") }
        let cpu = cols[1].split(separator:":").compactMap{Double($0)}.reduce(0){$0*60+$1}
        return (cpu, rss/1024)
    }
    for (phase,count) in [("warm",2),("typing",12),("rest",6)] {
        if phase == "typing" {
            _ = try await js("""
            window.runKeys=setInterval(()=>{
              const codes=['KeyA','KeyJ','Space','KeyU','KeyC','KeyR','KeyD','KeyT','KeyY','KeyP','Enter','Backspace'];
              const code=codes[presses++%codes.length];cat.key(code,true);setTimeout(()=>cat.key(code,false),45);
            },125);void 0
            """)
        }
        if phase == "rest" { _ = try await js("clearInterval(runKeys);void 0") }
        var prev = try usage()
        var start = ProcessInfo.processInfo.systemUptime
        var frames = (try await js("K.renderer.info.render.frame") as! NSNumber).intValue
        for n in 1...count {
            try await Task.sleep(nanoseconds:5_000_000_000)
            let now = ProcessInfo.processInfo.systemUptime, next = try usage()
            let sample = try await js("[K.renderer.info.render.frame,presses,K.renderer.info.memory.textures]") as! [NSNumber]
            let elapsed = now-start
            print(String(format:"%@ %d %.2f %.2f %.2f %d %d",phase,n,100*(next.cpu-prev.cpu)/elapsed,next.rss,Double(sample[0].intValue-frames)/elapsed,sample[1].intValue,sample[2].intValue))
            fflush(stdout)
            prev=next; start=now; frames=sample[0].intValue
        }
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in do { try await measure();exit(0) } catch { fputs("\(error)\n",stderr);exit(1) } }
app.run()
