// tests/run-wk-scene.sh tests/preview-pane-wk.swift companion/web/settings.html
import Cocoa
import WebKit

@MainActor final class PreviewProbe: NSObject, WKScriptMessageHandler {
    var sample: [String: Any] = [:]
    var childHostCalls = 0
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard !message.frameInfo.isMainFrame else { return }
        if message.name == "probe", let report = message.body as? [String:Any] { sample = report }
        else { childHostCalls += 1 }
    }
}

enum PreviewError: Error { case failed(String) }

@MainActor func runCheck() async throws {
    let page = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
    let config = ModelResource.configuration(webDirectory: page.deletingLastPathComponent()), probe = PreviewProbe()
    config.websiteDataStore = .nonPersistent()
    let controller = config.userContentController
    for name in ["settings","cat","stats","probe"] { controller.add(probe,name:name) }
    controller.addUserScript(WKUserScript(source: """
      if (parent!==window && new URLSearchParams(location.search).has('desk-preview')) {
        let pressed=false,squint=false;
        setInterval(()=>{
          if (typeof K==='undefined' || !K.cat) return;
          const art=K.cat.art,figure=art.mesh;
          if(art.pending || !figure?.visible || figure.parent!==K.cat.body)return;
          const part=name=>figure.getObjectByName(name);
          pressed ||= ['KeyF','KeyJ','Space'].some(code=>{
            const key=K.keyboard.resolve(code);
            if(!key.down)return false;
            const target=K.keyboard.keyTop(key,K.V());
            const markers=code==='Space'?['TailContact']:['ToeContact.L','ToeContact.R'];
            return markers.some(name=>part(name).getWorldPosition(K.V()).distanceTo(target)<.015);
          });
          // A natural blink also closes the mesh. Require the sustained
          // response to petting as well as the rendered eyelids.
          squint ||= K.cat.eyes.every(eye=>eye.closure>.90) && ['L','R'].every(side=>{
            const eye=part('Eye.'+side);
            return eye.morphTargetInfluences[eye.morphTargetDictionary.Blink]>.94 && !part('Iris.'+side).visible;
          });
          webkit.messageHandlers.probe.postMessage({coat:art.id,board:K.cat.look.board,worn:K.cat.outfit.kind||'none',
            speech:!!K.scene.getObjectByName('petSpeech'),angry:!!K.scene.getObjectByName('petAnger')?.visible,pressed,squint,days:Object.keys(K.life.mem.days).length,mouseX:K.mouseProp.offset.x,mouseZ:K.mouseProp.offset.z,global:typeof window.cat,frames:K.renderer.info.render.frame});
        },70);
      }
      """, injectionTime: .atDocumentEnd, forMainFrameOnly: false))
    let view = WKWebView(frame:CGRect(x:0,y:0,width:1090,height:760),configuration:config)
    let panel=NSPanel(contentRect:view.frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    panel.contentView=view
    // Fully off-screen panels are document.hidden on current WebKit, which
    // intentionally tears down the preview. Leave one slim edge visible.
    panel.ignoresMouseEvents=true
    if let edge=NSScreen.screens.max(by: { $0.frame.maxX < $1.frame.maxX })?.frame {
        panel.setFrameOrigin(CGPoint(x:edge.maxX-6,y:edge.midY-160))
    }
    panel.orderFrontRegardless()
    defer { panel.orderOut(nil) }
    view.loadFileURL(page,allowingReadAccessTo:page.deletingLastPathComponent())
    func js(_ source:String) async throws -> Any? {
        try await withCheckedThrowingContinuation { continuation in
            view.evaluateJavaScript(source) { value,error in
                if let error {continuation.resume(throwing:error)} else {continuation.resume(returning:value)}
            }
        }
    }
    func wait(_ label:String,_ test:() -> Bool) async throws {
        for _ in 0..<85 {
            if test() {return}
            try await Task.sleep(nanoseconds:120_000_000)
        }
        throw PreviewError.failed(label+" "+String(describing:probe.sample))
    }
    try await wait("场景加载") {(probe.sample["frames"] as? Int ?? 0)>0}
    _ = try await js("inkPreview.sync({coat:'calico',board:'strawberry',wardrobe:'pudding',wardrobeOwned:['pudding'],cup:true})")
    try await wait("换装") {probe.sample["coat"] as? String=="calico" && probe.sample["board"] as? String=="strawberry" && probe.sample["worn"] as? String=="pudding"}
    _ = try await js("window.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:100,clientY:200}))")
    try await Task.sleep(nanoseconds:120_000_000)
    _ = try await js("window.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:430,clientY:350}))")
    try await wait("预览里的实际鼠标位移") {(probe.sample["mouseX"] as? Double ?? 0) > 0.05 && (probe.sample["mouseZ"] as? Double ?? 0) > 0.04}
    _ = try await js("document.querySelector('[data-preview-action=typing]').click()")
    try await wait("打字") {probe.sample["pressed"] as? Bool==true}
    _ = try await js("document.querySelector('[data-preview-action=pet]').click()")
    try await wait("摸头") {probe.sample["squint"] as? Bool==true}
    _ = try await js("document.querySelector('[data-preview-action=bubble]').click()")
    try await wait("心情气泡") {probe.sample["speech"] as? Bool==true}
    _ = try await js("document.querySelector('[data-preview-action=annoy]').click()")
    try await wait("生气") {probe.sample["angry"] as? Bool==true && probe.sample["speech"] as? Bool==true}
    _ = try await js("document.getElementById('preview-toggle').click()")
    guard try await js("document.querySelector('#desk-preview').hidden && !document.querySelector('#scene-mount iframe') && document.querySelector('#preview-toggle').getBoundingClientRect().right <= innerWidth") as? Bool == true else {throw PreviewError.failed("展开入口在已收起窗口中不可见")}
    probe.sample = [:]
    _ = try await js("document.getElementById('preview-toggle').click()")
    try await wait("从顶部按钮恢复场景") {(probe.sample["frames"] as? Int ?? 0)>0}
    guard probe.childHostCalls==0,probe.sample["days"] as? Int==0,probe.sample["global"] as? String=="undefined" else {throw PreviewError.failed("原生消息和统计隔离")}
    _ = try await js("inkPreview.setOpen(false)")
    guard try await js("document.querySelector('#scene-mount iframe')===null") as? Bool == true else {throw PreviewError.failed("隐藏时释放场景")}
    print("原生 WKWebView 文件页面换装、打字、摸头、心情气泡、生气表情、收放预览、消息隔离和隐藏释放通过")
}
let application=NSApplication.shared
application.setActivationPolicy(.accessory)
Task { @MainActor in
    do {try await runCheck(); exit(0)} catch {fputs("\(error)\n",stderr);exit(1)}
}
application.run()
