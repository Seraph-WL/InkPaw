import Cocoa
import WebKit
import ApplicationServices

enum CheckError:Error {case failed(String)}
@MainActor func check(_ ok:Bool,_ message:String)throws{
    guard ok else{throw CheckError.failed(message)}
    print("PASS",message)
}
@MainActor func js(_ view:WKWebView,_ script:String)async throws->Any? {
    try await withCheckedThrowingContinuation { continuation in
        view.evaluateJavaScript(script){value,error in
            if let error {continuation.resume(throwing:error)}else{continuation.resume(returning:value)}
        }
    }
}
final class Receiver:NSView {
    var clicks=0
    override func acceptsFirstMouse(for event:NSEvent?)->Bool{true}
    override func mouseDown(with event:NSEvent){clicks+=1}
}
@MainActor func run()async throws{
    let suite="local.inkpaw.check."+UUID().uuidString
    let defaults=UserDefaults(suiteName:suite)!
    defer{defaults.removePersistentDomain(forName:suite)}
    try check(AppDelegate(defaults:defaults).links.mode == "rhythm" &&
        DesktopInput.region("KeyA") == "KeyF" && DesktopInput.region("KeyP") == "KeyJ", "private rhythm defaults")
    defaults.set("exact",forKey:"inputMode")
    let app=AppDelegate(defaults:defaults)
    app.statusReports=false;app.cats=[CatPanel(app:app,index:0)]
    app.applyScale(1,keepOrigin:false)
    let main=app.main
    for state in StatusPaw.allCases {
        let icon = state.image
        try check(icon.isTemplate && icon.size == NSSize(width:18,height:18), "menu mark is an 18pt template")
    }
    app.keyboardAllowed = false
    try check(app.statusPaw == .waiting, "permission dot")
    app.keyboardAllowed = true
    app.manuallyHidden = true
    try check(app.statusPaw == .resting, "outline while hidden")
    app.manuallyHidden = false
    try check(app.statusPaw == .online, "solid paw after wake and show")
    let area=NSScreen.main!.visibleFrame
    let rect=CGRect(x:area.midX-180,y:area.midY-184,width:360,height:368)
    main.panel.setFrame(rect,display:true)
    let receiver=NSPanel(contentRect:rect,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    receiver.level = .floating;receiver.isOpaque=true;receiver.backgroundColor = .white
    let view=Receiver(frame:CGRect(origin:.zero,size:rect.size));receiver.contentView=view
    receiver.orderFrontRegardless();main.panel.order(.above,relativeTo:receiver.windowNumber)
    var boot:Bool?=false
    for _ in 0..<70 {
        boot=(try? await js(main.webView,"typeof window.cat?.key === 'function'")) as? Bool
        if boot==true && main.pageReady{break}
        try await Task.sleep(nanoseconds:200_000_000)
    }
    if boot != true{print("Native scene diagnostics",try await js(main.webView,"[document.readyState,typeof THREE,typeof K,typeof K?.cat,typeof K?.sound,location.pathname].join(' | ')") ?? "")}
    try check(boot==true,"WKWebView loaded local scene")
    let pt=CGPoint(x:rect.midX-9,y:rect.maxY-135)
    app.js("cat.cursor(171,135)")
    try await Task.sleep(nanoseconds:500_000_000)
    try check(main.hit=="pet","rendered head hit target")
    func hit()->Int{NSWindow.windowNumber(at:pt,belowWindowWithWindowNumber:0)}
    try check(hit()==main.panel.windowNumber,"overlay receives hits on the head")
    app.clickThrough=true
    try await Task.sleep(nanoseconds:160_000_000)
    print("Native hit",hit(),"receiver",receiver.windowNumber,"overlay",main.panel.windowNumber,"ignores",main.panel.ignoresMouseEvents)
    try check(hit()==receiver.windowNumber,"visible overlay passes the hit to the underlying window")
    if CGPreflightPostEventAccess() && hit()==receiver.windowNumber{
        let original=CGEvent(source:nil)?.location
        defer{if let original {CGWarpMouseCursorPosition(original)}}
        let point=CGPoint(x:pt.x,y:NSScreen.screens[0].frame.maxY-pt.y)
        for type in [CGEventType.leftMouseDown,.leftMouseUp] {
            CGEvent(mouseEventSource:nil,mouseType:type,mouseCursorPosition:point,mouseButton:.left)?.post(tap:.cghidEventTap)
        }
        try await Task.sleep(nanoseconds:300_000_000)
        try check(view.clicks==1,"one real click delivered to the underlying native test window")
    }
    app.handleKey(0,down:true)
    try await Task.sleep(nanoseconds:170_000_000)
    try check(try await js(main.webView,"K.keyboard.resolve('KeyA').down") as? Bool == true,"physical-key path while click-through is on")
    app.handleKey(0,down:false)
    let sequence = [3, 38, 4, 2, 37, 0]
    let angry = "cat.state.cross && !!K.scene.getObjectByName('petSpeech') && !!K.scene.getObjectByName('petAnger')?.visible"
    var reacted = false
    // The scene measures sustained typing across two seconds before irritation accumulates.
    for count in 0..<140 {
        let key = sequence[count % sequence.count]
        app.handleKey(key, down: true)
        try await Task.sleep(nanoseconds: 12_000_000)
        app.handleKey(key, down: false)
        try await Task.sleep(nanoseconds: 27_000_000)
        if count % sequence.count == 0, try await js(main.webView, angry) as? Bool == true {
            reacted = true
            break
        }
    }
    try check(reacted, "sustained native key events show an angry face and a speech bubble")
    app.altHeld=true;main.updateMouseTarget()
    try await Task.sleep(nanoseconds:100_000_000)
    try check(hit()==main.panel.windowNumber,"Option temporarily restores interaction")
    app.altHeld=false;app.clickThrough=false
    receiver.orderOut(nil)
    app.settings.show()
    try await Task.sleep(nanoseconds:700_000_000)
    let settings=app.settings.view!
    _=try await js(settings,"document.querySelector('button[data-coat=ragdoll]').click();1")
    try await Task.sleep(nanoseconds:550_000_000)
    try check(app.coat=="ragdoll","selecting a portrait saves the new coat")
    try check(try await js(main.webView,"K.cat.look.coat") as? String == "ragdoll","new coat reached the native overlay")
    _=try await js(settings,"applyPrefs({catCount:3,scale:0.7});1")
    try await Task.sleep(nanoseconds:1_800_000_000)
    try check(app.cats.count==3 && app.cats.allSatisfy{$0.pageReady},"three independent cat windows")
    try check(abs(main.panel.frame.width-252)<0.01,"scale slider resizes the native window")
    _=try await js(settings,"applyPrefs({language:'ja',alwaysOnTop:false,deskKit:{keyboard:'wood',controller:'gamepad'}});1")
    try await Task.sleep(nanoseconds:450_000_000)
    let menu=NSMenu();app.buildMenu(menu)
    try check(menu.items.first?.title.hasPrefix("InkPaw · ") == true && menu.items[1].title == InkLanguage.text("暂停监听",defaults:app.defaults) && menu.items[3].title=="飼育設定…" && app.settings.window?.title=="墨爪 · 設定","Japanese native menu and window title")
    try check(app.cats.allSatisfy{$0.panel.level == .normal} && app.deskControllerEnabled,"pin and controller preferences reached every window")
    _=try await js(settings,"applyPrefs({language:'zh',alwaysOnTop:true,deskKit:{keyboard:'wood',controller:'auto'}});send({careAction:'lineup'});1")
    try await Task.sleep(nanoseconds:400_000_000)
    try check(app.cats.allSatisfy{$0.panel.level.rawValue>NSWindow.Level.floating.rawValue} && Set(app.cats.map{$0.panel.frame.minY}).count==1 && Set(app.cats.map{$0.panel.frame.minX}).count==3,"pin and arrange the family in a bottom row")
    app.tick()
    _=try await js(app.cats[2].webView,"window.webkit.messageHandlers.cat.postMessage({friend:'blink'});1")
    _=try await js(settings,"applyPrefs({catCount:1});1")
    try await Task.sleep(nanoseconds:350_000_000)
    try check(app.cats.count==1,"extra cat windows close and main cat remains usable")
    _=try await js(settings,"applyPrefs({coat:'custom',custom:{fur:'#353135',eye:'#afbd60'}});1")
    var previewReady=false
    for _ in 0..<32 {
        if try await js(settings,"document.getElementById('active-cat').src.startsWith('data:image/png;base64,')") as? Bool==true {previewReady=true;break}
        try await Task.sleep(nanoseconds:150_000_000)
    }
    try check(previewReady,"settings received the current custom cat portrait from the native overlay")
    // Restore the desktop subject after testing the legacy custom portrait.
    _=try await js(settings,"document.querySelector('button[data-coat=inkpaw]').click();1")
    let first=app.settings.window!
    _=try await js(settings,"showTab('系统');1")
    first.miniaturize(nil)
    try await Task.sleep(nanoseconds:500_000_000)
    app.settings.show()
    try await Task.sleep(nanoseconds:500_000_000)
    try check(app.settings.window===first && !first.isMiniaturized && first.isVisible,"reopen restores the existing settings window")
    try check(try await js(settings,"document.querySelector('[data-section=系统]').hidden") as? Bool==false,"restoring the window keeps the selected settings tab")
    _=try await js(settings,"send({obsSwitch:true});1")
    try await Task.sleep(nanoseconds:300_000_000)
    guard let server=app.obs,let url=URL(string:server.url) else{throw CheckError.failed("OBS failed to start")}
    let page=try await URLSession.shared.data(from:url)
    try check((page.1 as? HTTPURLResponse)?.statusCode==200,"settings enabled the local OBS page")
    var frame=Data()
    for _ in 0..<24 where frame.count<8 {
        app.tick()
        try await Task.sleep(nanoseconds:180_000_000)
        let result=try await URLSession.shared.data(from:url.appendingPathComponent("frame.png"))
        if (result.1 as? HTTPURLResponse)?.statusCode==200{frame=result.0}
    }
    try check(frame.starts(with:[137,80,78,71,13,10,26,10]),"native web scene delivered a PNG through the OBS browser source")
    try check(try await js(main.webView,"K.cat.art.mesh?.name === 'InkPawFullFigure'") as? Bool == true, "OBS test uses the skinned cat")
    app.manuallyHidden=true;app.updateVisibility()
    app.tick()
    try await Task.sleep(nanoseconds:230_000_000)
    app.handleKey(0,down:true)
    try await Task.sleep(nanoseconds:90_000_000)
    // No poll timer in this host. Drive the OBS frame that advances the
    // hidden scene to contact before checking both visibility and key state.
    app.tick()
    let hiddenKey=try await js(main.webView,"cat.state.hidden && K.keyboard.resolve('KeyA').down") as? Bool
    try check(!main.panel.isVisible && hiddenKey==true,"the OBS scene keeps accepting keys with the desktop overlay hidden")
    app.handleKey(0,down:false)
    app.manuallyHidden=false;app.updateVisibility()
    _=try await js(settings,"send({obsSwitch:false});1")
    try await Task.sleep(nanoseconds:200_000_000)
    try check(app.obs==nil,"settings disabled the local OBS listener")
    _=try await js(main.webView,"cat.sleepNow();1")
    try await Task.sleep(nanoseconds:250_000_000)
    try check(app.statusPaw == .resting, "sleep event switches to an outline")
    app.handleKey(0,down:true)
    try await Task.sleep(nanoseconds:250_000_000)
    try check(app.statusPaw == .online, "wake event restores the solid paw")
    app.handleKey(0,down:false)
    _ = try await js(settings,"applyPrefs({agentEnabled:true,focusGoal:'Review',musicEnabled:true});1")
    try await Task.sleep(nanoseconds:400_000_000)
    guard let local = app.links.server, let endpoint = URL(string:"http://127.0.0.1:\(local.port)/agent/status") else {
        throw CheckError.failed("Agent did not start")
    }
    try check(app.options(for:main)["agentInfo"] == nil && defaults.string(forKey:"focusGoal") == "Review","private settings stay separate")
    var update = URLRequest(url:endpoint)
    update.httpMethod="POST"
    update.setValue("application/json",forHTTPHeaderField:"Content-Type")
    update.setValue("Bearer "+local.token,forHTTPHeaderField:"Authorization")
    update.httpBody=Data(#"{"state":"coding"}"#.utf8)
    // Observe delivery at the public bridge. Production pages have no dev inspector.
    _ = try await js(main.webView,"window.realAgent=cat.setAgent;cat.setAgent=data=>{window.agentEvent=data.state;return window.realAgent(data)};1")
    let before = try await js(main.webView,"K.life.today().keys") as? Int
    let response = try await URLSession.shared.data(for:update)
    try await Task.sleep(nanoseconds:800_000_000)
    let code = try await js(main.webView,"window.agentEvent") as? String
    let after = try await js(main.webView,"K.life.today().keys") as? Int
    try check((response.1 as? HTTPURLResponse)?.statusCode == 200 && code=="coding" && before != nil && before==after, "authenticated status reached WKWebView without counting simulated keys")
    _ = try await js(settings,"applyPrefs({inputMode:'paused',agentEnabled:false,musicEnabled:false});1")
    try await Task.sleep(nanoseconds:350_000_000)
    app.handleKey(0,down:true)
    let blocked = try await js(main.webView,"!K.keyboard.resolve('KeyA').down") as? Bool
    try check(blocked == true && app.links.paused && main.panel.ignoresMouseEvents && app.links.server == nil && defaults.string(forKey:"agentToken")==nil,"pause stops input, releases window, disconnect revokes token")
    app.settings.window?.orderOut(nil);main.panel.orderOut(nil)
}

let instance=NSApplication.shared
instance.setActivationPolicy(.accessory)
Task { @MainActor in
    do{try await run();exit(0)}catch{fputs("CHECK FAILED: \(error)\n",stderr);exit(1)}
}
instance.run()
