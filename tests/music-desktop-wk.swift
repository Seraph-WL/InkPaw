// sh tests/run-wk-scene.sh tests/music-desktop-wk.swift companion/web/index.html
// Real WK frame cadence and WebGL framebuffer, without a player or network.
import Cocoa
import WebKit

struct PlaybackFailure: Error { let reason: String }
@MainActor func runPlayback() async throws {
    let file = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
    let config = ModelResource.configuration(webDirectory: file.deletingLastPathComponent())
    config.websiteDataStore = .nonPersistent()
    config.userContentController.addUserScript(WKUserScript(source:"window.inkPawWaitForCoat=true",
        injectionTime:.atDocumentStart, forMainFrameOnly:true))
    let view = WKWebView(frame:NSRect(x:0,y:0,width:400,height:410),configuration:config)
    let panel = NSPanel(contentRect:view.frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    panel.contentView=view
    panel.orderBack(nil)
    defer { panel.orderOut(nil) }
    func js(_ script:String) async throws -> Any? {
        try await withCheckedThrowingContinuation { c in
            view.evaluateJavaScript(script) { value,error in
                if let error { c.resume(throwing:error) } else { c.resume(returning:value) }
            }
        }
    }
    view.loadFileURL(file,allowingReadAccessTo:file.deletingLastPathComponent())
    for _ in 0..<100 {
        if (try? await js("!!window.cat?.options")) as? Bool == true { break }
        try await Task.sleep(nanoseconds:100_000_000)
    }
    // Force several pre-options frames, even on fast local machines.
    try await Task.sleep(nanoseconds:250_000_000)
    _ = try await js("""
        cat.options({coat:'inkpaw',inputMode:'rhythm',musicEnabled:true,musicPhones:true,musicDisplay:'notes',collar:'red'});
        cat.setMusic({playing:true});
        window.audit={frames:0,errors:[],min:1};
        const render=K.renderer.render;
        K.renderer.render=function(...args){
            render.apply(this,args);
            if(args[0]!==K.scene || args[1]!==K.camera || this.getRenderTarget())return;
            const mesh=K.cat.art.mesh, phones=K.scene.getObjectByName('musicHeadphones');
            if(!mesh){
                if(phones?.visible) audit.errors.push('orphan headphones');
                return;
            }
            if(++audit.frames<12)return;
            const eye=mesh.getObjectByName('Mark.Eyes').getWorldPosition(K.V());
            if(!phones?.visible || phones.userData.alpha!==1 || !(phones.position.distanceTo(eye)<.3))
                audit.errors.push(['phones',audit.frames,phones?.visible,phones?.userData.alpha,phones?.position.distanceTo(eye),eye.toArray()]);
            // Sample inside the face, away from cups, headband and notes.
            const gl=this.getContext(), pixels=new Uint8Array(16*16*4);
            eye.project(K.camera);
            gl.readPixels(Math.round((1+eye.x)*gl.drawingBufferWidth/2)-8,
                Math.round((1+eye.y)*gl.drawingBufferHeight/2)-8,16,16,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            let count=0;
            for(let i=3;i<pixels.length;i+=4)if(pixels[i]>150)count++;
            audit.min=Math.min(audit.min,count/256);
            if(count<200)audit.errors.push(['empty',audit.frames,eye.toArray(),count,gl.getError()]);
        };
        void 0
        """)
    try await Task.sleep(nanoseconds:2_000_000_000)
    for i in 0..<240 {
        if i%60==0 { _ = try await js("cat.setMusic({playing:true});void 0") }
        if i%60==10 { _ = try await js("cat.mouseButton(true,0);void 0") }
        if i%60==40 { _ = try await js("cat.mouseButton(false,0);void 0") }
        if i%60<48 {
            _ = try await js("cat.mouseMove(110*Math.sin(\(i)*.2),90*Math.cos(\(i)*.2));void 0")
        }
        try await Task.sleep(nanoseconds:35_000_000)
    }
    try await Task.sleep(nanoseconds:3_000_000_000)
    print(try await js("JSON.stringify({frames:audit.frames,face:audit.min,n:audit.errors.length,errors:audit.errors.slice(0,3),end:audit.errors.slice(-2)})") ?? "")
    guard try await js("audit.frames>120 && !audit.errors.length") as? Bool == true else {
        throw PlaybackFailure(reason:"Missing model or headphones during playback")
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in do { try await runPlayback();exit(0) } catch { fputs("\(error)\n",stderr);exit(1) } }
app.run()
