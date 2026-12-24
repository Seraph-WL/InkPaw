// macOS development benchmark. The process selector is used only here to sample WebContent
// RSS and cumulative CPU via ps. No private API enters the shipping application.
import Cocoa
import WebKit
enum TestError:Error {case invalid(String)}
@MainActor func benchmark() async throws {
    let file=URL(fileURLWithPath:CommandLine.arguments[1]).standardizedFileURL
    let config=ModelResource.configuration(webDirectory: file.deletingLastPathComponent())
    config.websiteDataStore = .nonPersistent()
    let view=WKWebView(frame:CGRect(x:0,y:0,width:360,height:368),configuration:config)
    let panel=NSPanel(contentRect:view.frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    panel.ignoresMouseEvents=true
    panel.contentView=view;panel.orderBack(nil)
    defer {panel.orderOut(nil)}
    view.loadFileURL(file,allowingReadAccessTo:file.deletingLastPathComponent())
    func js(_ code:String)async throws -> Any? {
        try await withCheckedThrowingContinuation { k in
            view.evaluateJavaScript(code) { value,error in if let error{k.resume(throwing:error)}else{k.resume(returning:value)} }
        }
    }
    var loaded=false
    for _ in 0..<80 {
        if (try? await js("typeof window.cat?.options==='function'")) as? Bool==true {loaded=true;break}
        try await Task.sleep(nanoseconds:100_000_000)
    }
    guard loaded,view.responds(to:NSSelectorFromString("_webProcessIdentifier")),let pid=view.value(forKey:"_webProcessIdentifier") as? NSNumber else {throw TestError.invalid("WebContent PID unavailable")}
    let coat=CommandLine.arguments.dropFirst(2).first ?? "inkpaw"
    guard let ids=try await js("Object.keys(CatProfiles.names)") as? [String],
          let index=ids.firstIndex(of:coat=="blueFish" ? "deepseekChan" : coat) else {throw TestError.invalid("Unknown character "+coat)}
    _ = try await js("""
        window.benchCoat=Object.keys(CatProfiles.names)[\(index)];
        cat.options({coat:benchCoat,persist:false,privacy:false,festival:false,role:'both',
            sleepAfter:300,tune:{nightOn:false,breakAfter:0}})
        """)
    // The first visible model can still be the previous one during a switch.
    var ready=false
    for _ in 0..<80 {
        if try await js("!K.cat.art.pending && K.cat.art.id===benchCoat && !!K.cat.art.mesh?.visible") as? Bool==true {
            ready=true
            break
        }
        try await Task.sleep(nanoseconds:100_000_000)
    }
    guard ready else {throw TestError.invalid("Model did not appear for "+coat)}
    print("Character "+coat)
    // Nested outline draws have their own renderer frame numbers.
    _ = try await js("window.benchFrames=0; K.scene.onAfterRender=()=>++window.benchFrames; void 0")
    try await Task.sleep(nanoseconds:3_000_000_000)
    func usage() throws -> (Double,Double) {
        let task=Process(), pipe=Pipe();task.executableURL=URL(fileURLWithPath:"/bin/ps")
        task.arguments=["-p",pid.stringValue,"-o","rss=,time="];task.standardOutput=pipe
        try task.run();task.waitUntilExit()
        let raw=String(decoding:pipe.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self).split(whereSeparator:{$0.isWhitespace})
        guard raw.count==2,let rss=Double(raw[0]) else {throw TestError.invalid("ps output")}
        let seconds=raw[1].split(separator:":").compactMap{Double($0)}.reduce(0){$0*60+$1}
        return (seconds,rss/1024)
    }
    for mode in ["idle","typing","hidden"] {
        if mode=="typing" {_ = try await js("window.benchTimer=setInterval(()=>{cat.key('KeyA',true);cat.key('KeyA',false)},125);void 0")}
        if mode=="hidden" {_ = try await js("clearInterval(window.benchTimer);cat.visible(false);void 0")}
        let begin=try usage(),t=Date()
        let f=(try await js("window.benchFrames") as? NSNumber)?.intValue ?? 0
        try await Task.sleep(nanoseconds:4_000_000_000)
        let end=try usage(),elapsed=Date().timeIntervalSince(t)
        let last=(try await js("window.benchFrames") as? NSNumber)?.intValue ?? f
        print(String(format:"%@ CPU=%.1f%% WebContentRSS=%.1fMiB fps=%.1f",mode,(end.0-begin.0)/elapsed*100,end.1,Double(last-f)/elapsed))
    }
}
let a=NSApplication.shared
a.setActivationPolicy(.accessory)
Task { @MainActor in do {try await benchmark();exit(0)} catch {fputs("\(error)\n",stderr);exit(1)} }
a.run()
