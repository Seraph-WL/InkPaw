// tests/run-wk-scene.sh tests/pet-art-wk.swift companion/web/index.html
import Cocoa
import WebKit

enum ArtCheck: Error { case failed(String) }

@MainActor func run() async throws {
    let url = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
    let config = ModelResource.configuration(webDirectory: url.deletingLastPathComponent())
    config.websiteDataStore = .nonPersistent()
    let window = NSPanel(contentRect: NSRect(x: 35, y: 35, width: 360, height: 368), styleMask: [.borderless,.nonactivatingPanel], backing: .buffered, defer: false)
    let view = WKWebView(frame: window.contentView!.bounds, configuration: config)
    window.contentView = view
    window.orderFrontRegardless()
    defer { window.orderOut(nil) }
    view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    func js(_ script: String) async throws -> Any? {
        try await withCheckedThrowingContinuation { c in
            view.evaluateJavaScript(script) { result, error in
                if let error { c.resume(throwing:error) } else { c.resume(returning:result) }
            }
        }
    }
    func waitFor(_ code: String, _ label:String) async throws {
        for _ in 0..<90 {
            if (try? await js(code)) as? Bool == true {return}
            try await Task.sleep(nanoseconds:100_000_000)
        }
        throw ArtCheck.failed(label)
    }
    try await waitFor("typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure'", "local-file artwork")
    let cats = ["black","tuxedo","orange","grey","white","calico","siamese","ragdoll","devon","silver","lihua","linuBrown","linuGold","golden","shaded","maine"]
    for id in cats + ["spaniel","deepseekChan"] {
        _ = try await js("cat.options({coat:'\(id)',privacy:true,festival:false});1")
        try await waitFor("K.cat.art.id==='\(id)' && K.cat.art.screenBounds().top>0 && !K.scene.getObjectByName('sculptedFace').visible","art "+id)
    }
    _ = try await js("cat.options({coat:'ragdoll'});1")
    try await waitFor("K.cat.art.id==='ragdoll'", "ragdoll portrait")
    _ = try await js("cat.test('turnaround');1")
    try await waitFor("K.cat.art.mesh.getObjectByName('turningCat')?.rotation.y>2.9","three-quarter to rear in native WebKit")
    try await waitFor("K.cat.art.mesh.getObjectByName('turnSkull')?.material.uniforms.jaw.value > .7 && K.cat.art.mesh.getObjectByName('turningCat')?.rotation.y > Math.PI","open jaw during the return in native WebKit")
    try await waitFor("K.cat.art.mesh.getObjectByName('turningCat')?.visible===false","return to seated painting")
    _ = try await js("window.sameRagdoll=K.cat.art.mesh;cat.options({whiskers:false});1")
    try await waitFor("K.cat.art.mesh===sameRagdoll && !sameRagdoll.getObjectByName('muzzleWhiskers').visible","whisker toggle keeps the cat")
    _ = try await js("cat.options({whiskers:true});cat.test('board');1")
    try await waitFor("sameRagdoll.material.uniforms.tuck.value>.98 && sameRagdoll.material.uniforms.poseL.value.z>.94 && sameRagdoll.getObjectByName('restingDrawing')?.visible && !sameRagdoll.material.visible && !K.cat.body.children[0].layers.test(K.camera.layers)","lying body and closed eyes")
    _ = try await js("cat.key('KeyD',true);cat.key('KeyD',false);1")
    try await waitFor("sameRagdoll.material.uniforms.tuck.value<.01 && !sameRagdoll.getObjectByName('restingDrawing').visible && !sameRagdoll.getObjectByName('settlingDrawing').visible && sameRagdoll.material.visible && !K.cat.body.children[0].layers.test(K.camera.layers)","single sitting body after waking")
    _ = try await js("cat.reset();1")
    _ = try await js("cat.options({eye:'odd'});cat.pet(true,162);1")
    try await waitFor("K.cat.art.mesh.material.uniforms.poseL.value.z>.94 && K.cat.art.mesh.material.uniforms.eyePaint.value.x===1","closed iris/tint")
    _ = try await js("cat.pet(false);cat.options({coat:'deepseekChan'});1")
    try await waitFor("K.cat.art.id==='deepseekChan' && K.cat.art.mesh.parent===K.cat.body","full body")
    _ = try await js("cat.key('Space',true);1")
    try await waitFor("Math.abs(K.cat.art.mesh.getObjectByName('paintedTail').rotation.z)>.24","space/tail")
    print("WKWebView file:// 十九种角色载入、单脸、完整边界、异瞳、闭眼、胡须切换、伏键与醒来、全身人形和空格尾拍通过")
}
let application=NSApplication.shared
application.setActivationPolicy(.accessory)
Task { @MainActor in do {try await run();exit(0)} catch {fputs("\(error)\n",stderr);exit(1)} }
application.run()
