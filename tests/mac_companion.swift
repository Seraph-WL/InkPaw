import Cocoa
import WebKit
import ApplicationServices
import ServiceManagement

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
@MainActor func waitFor(_ view:WKWebView, _ expression:String, _ message:String) async throws {
    for _ in 0..<100 {
        if (try? await js(view,expression)) as? Bool == true { print("PASS",message);return }
        try await Task.sleep(nanoseconds:40_000_000)
    }
    throw CheckError.failed(message)
}

@MainActor func checkWelcome(_ app:AppDelegate) async throws {
    let pet=app.main, panel=app.panel, view=pet.webView
    // Supply a real WK input, independent of translations and illustration timing.
    // Events below go only to this disposable panel. Never post them globally.
    _=try await js(view,"""
        window.savedBridge={memory:cat.memory,options:cat.options,startOnboarding:cat.startOnboarding,inputPermission:cat.inputPermission};
        window.welcomeOrder=[];
        cat.memory=data=>welcomeOrder.push('memory');
        cat.options=prefs=>welcomeOrder.push('options');
        cat.startOnboarding=info=>welcomeOrder.push(info.keyboardAllowed);
        cat.inputPermission=access=>welcomeOrder.push(access);
        window.nameProbe=document.createElement('input');
        nameProbe.style.cssText='position:fixed;left:20px;top:20px;width:180px;height:44px;z-index:99999;pointer-events:auto';
        document.body.append(nameProbe);1
        """)
    app.onboarding=true
    app.pageLoaded(pet)
    app.keyboardAllowed=false
    try await waitFor(view, "JSON.stringify(welcomeOrder)==='[\"memory\",\"options\",true,false]'", "welcome follows options and memory, then receives permission changes")
    panel.orderFrontRegardless()
    app.catMessage(pet,["onboardingName":true])
    app.catMessage(pet,["hit":"welcome"])
    try check(!panel.isKeyWindow && !panel.ignoresMouseEvents && panel.canBecomeKey, "only the editor is focusable and launch does not take focus")
    let count=app.input.eventCount
    app.handleKey(0,down:true);app.handleKey(0,down:false)
    try check(app.input.eventCount==count && app.naming, "naming cannot feed key activity or partner typing")
    for type in [NSEvent.EventType.leftMouseDown,.leftMouseUp] {
        let click=NSEvent.mouseEvent(with:type,location:CGPoint(x:70,y:panel.frame.height-42),modifierFlags:[],
            timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:panel.windowNumber,context:nil,eventNumber:7,clickCount:1,pressure:1)!
        panel.sendEvent(click)
    }
    try await waitFor(view, "document.activeElement===nameProbe", "native welcome click reaches the WK input")
    for type in [NSEvent.EventType.keyDown,.keyUp] {
        let key=NSEvent.keyEvent(with:type,location:.zero,modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,
            windowNumber:panel.windowNumber,context:nil,characters:"a",charactersIgnoringModifiers:"a",isARepeat:false,keyCode:0)!
        panel.sendEvent(key)
    }
    try await waitFor(view,"nameProbe.value==='a'", "temporary keyboard focus edits only the pet name")
    app.catMessage(pet,["onboarded":true])
    try check(!app.onboarding && !app.naming && !panel.canBecomeKey && !panel.isKeyWindow && panel.ignoresMouseEvents &&
        app.defaults.bool(forKey:"onboarded"),"finishing onboarding relinquishes focus, click target and records completion")
    app.keyboardAllowed=true
    _=try await js(view,"Object.assign(cat,savedBridge);nameProbe.remove();1")
}

@MainActor func checkWeekly(_ app:AppDelegate) async throws {
    _=try await js(app.main.webView, "window.oldRead=cat.readWeekly;window.weeklyReads=0;cat.readWeekly=()=>++weeklyReads;1")
    app.catMessage(app.main,["openWeekly":true])
    guard let stats=app.stats.view, let window=app.stats.window else {throw CheckError.failed("weekly window")}
    try await waitFor(stats,"document.getElementById('weekly-tab')?.getAttribute('aria-selected')==='true' && tune.typeRate===6", "cold weekly navigation receives current personality")
    try await waitFor(app.main.webView,"weeklyReads===1","weekly selection tells the main pet to clear its envelope")
    _=try await js(stats,"document.getElementById('today-tab').click();1")
    app.stats.memoryChanged()
    try await waitFor(stats,"document.getElementById('today-tab').getAttribute('aria-selected')==='true'", "ordinary saves leave the current tab alone")
    app.catMessage(app.main,["openWeekly":true])
    try check(app.stats.window===window,"envelope reuses the existing journal")
    try await waitFor(app.main.webView,"weeklyReads===2","repeat weekly navigation")
    _=try await js(stats,"document.getElementById('today-tab').click();document.getElementById('weekly-tab').click();1")
    try await waitFor(app.main.webView,"weeklyReads===3","manual weekly tab also marks the letter as read")
    _=try await js(app.main.webView,"cat.readWeekly=oldRead;1")
    window.close()
}

@MainActor func run()async throws{
    let suite="local.inkpaw.check."+UUID().uuidString
    let defaults=UserDefaults(suiteName:suite)!
    defer{defaults.removePersistentDomain(forName:suite)}
    try check(DesktopPreferences.isNewProfile(defaults),"clean suite qualifies for onboarding")
    var loginStatus: SMAppService.Status = .notRegistered
    var writes = [Bool]()
    let item = LoginItem(defaults: defaults, available: true, status: { loginStatus }, change: { on in
        writes.append(on)
        loginStatus = on ? .enabled : .notRegistered
    })
    item.noteFirstLaunch()
    item.applyInitialDefault()
    try check(writes == [true] && item.settings["on"] as? Bool == true,
              "login is enabled once by default without changing onboarding")
    item.applyInitialDefault()
    item.set(false)
    item.applyInitialDefault()
    try check(writes == [true,false] && item.settings["on"] as? Bool == false &&
              DesktopPreferences.isNewProfile(defaults),"a login opt-out survives relaunch")
    loginStatus = .requiresApproval
    defaults.removeObject(forKey: LoginItem.initialized)
    item.noteFirstLaunch()
    item.applyInitialDefault()
    try check(writes == [true,false] && item.settings["approval"] as? Bool == true,
              "a system approval request is never retried behind the user's back")
    defaults.removeObject(forKey: LoginItem.initialized)
    for key in ["onboarded", "memory", "coat", "catScale", "width", "previousInputMode"] {
        defaults.set(true,forKey:key)
        try check(!DesktopPreferences.isNewProfile(defaults),"first run skips existing \(key)")
        defaults.removeObject(forKey:key)
    }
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
    var rect=CGRect(x:area.midX-180,y:area.midY-184,width:360,height:368)
    let receiver=NSPanel(contentRect:rect,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    receiver.level = .floating;receiver.isOpaque=true;receiver.backgroundColor = .white
    let view=Receiver(frame:CGRect(origin:.zero,size:rect.size));receiver.contentView=view
    main.panel.setFrame(rect,display:true)
    main.panel.orderBack(nil)
    var eyes:[Int]?
    for _ in 0..<70 {
        if main.pageReady, let xy=try? await js(main.webView,CatPanel.projectedEyes) as? [Int], xy.count==2 {
            eyes=xy
            break
        }
        try await Task.sleep(nanoseconds:200_000_000)
    }
    guard let eyes else {
        print("Native scene diagnostics",try await js(main.webView,"[document.readyState,typeof THREE,typeof K,typeof window.cat,location.pathname].join(' | ')") ?? "")
        throw CheckError.failed("WKWebView did not project the eyes")
    }
    try check((0..<360).contains(eyes[0]) && (0..<368).contains(eyes[1]),"WKWebView loaded local scene")
    // A menu-bar panel can cover the centre of the display, even when
    // transparent. Find an unobstructed point on our own receiver first.
    // Keep both windows at their usual levels for the actual hit tests.
    var pt:CGPoint { CGPoint(x:rect.minX+CGFloat(eyes[0]),y:rect.maxY-CGFloat(eyes[1])) }
    func hit()->Int{NSWindow.windowNumber(at:pt,belowWindowWithWindowNumber:0)}
    for y in [rect.minY,area.minY,area.maxY-rect.height] {
        rect.origin.y=y
        receiver.setFrame(rect,display:true)
        receiver.orderFrontRegardless()
        try await Task.sleep(nanoseconds:60_000_000)
        if hit()==receiver.windowNumber { break }
    }
    try check(hit()==receiver.windowNumber,"native receiver unobstructed before overlay")
    main.panel.setFrame(rect,display:true)
    main.panel.order(.above,relativeTo:receiver.windowNumber)
    app.js("cat.cursor(\(eyes[0]),\(eyes[1]))")
    // Wait for WebKit to report the ray hit and WindowServer to update.
    for _ in 0..<40 {
        if main.hit=="pet" && hit()==main.panel.windowNumber { break }
        try await Task.sleep(nanoseconds:50_000_000)
    }
    try check(main.hit=="pet","rendered head hit target")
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
    try await checkWelcome(app)
    app.settings.show()
    try await Task.sleep(nanoseconds:700_000_000)
    let settings=app.settings.view!
    _=try await js(settings,"document.querySelector('button[data-coat=ragdoll]').click();1")
    try await Task.sleep(nanoseconds:550_000_000)
    try check(app.coat=="ragdoll","selecting a portrait saves the new coat")
    try check(try await js(main.webView,"K.cat.look.coat") as? String == "ragdoll","new coat reached the native overlay")
    _=try await js(settings,"""
      send({prefs:{hair:'long',style:'2d',pattern:'tabby',shine:'sparkle',gloves:'pink',blush:true,whiskers:false,
        cable:false,secondCat:true,hoverFade:true,tune:{hoverFade:false,pomoFocus:40},hoverOpacity:1,wardrobe:'sailor'}});
      send({tune:{hoverFade:true,typeRate:9,annoyOn:false,slamOn:false}});1
      """)
    try await Task.sleep(nanoseconds:350_000_000)
    let retired = ["hair","style","pattern","pattern.ragdoll","shine","eyeShine","gloves","blush","whiskers","cable","mouseCable","secondCat","hoverFade"]
    let persisted = defaults.persistentDomain(forName:suite) ?? [:]
    let options = app.options(for:main)
    try check(retired.allSatisfy{persisted[$0]==nil && options[$0]==nil},"removed options stay out of preferences and live payloads")
    try check(app.catCount==1 && app.tune.count==4 && app.tune["typeRate"] as? Int==9 &&
        app.tune["pomoFocus"] as? Int==40 && app.tune["annoyOn"] as? Bool==false && app.tune["slamOn"] as? Bool==false &&
        options["wardrobe"] as? String=="sailor" && options["hoverOpacity"] as? Double==1,
        "personality, wardrobe and hover opacity survive filtering")
    _=try await js(settings,"send({preset:{typeRate:6,hoverFade:false}});send({prefs:{catCount:99,scale:0.7,wardrobe:'none'}});1")
    try await Task.sleep(nanoseconds:1_800_000_000)
    try check(app.tune.count==1 && app.tune["typeRate"] as? Int==6 && defaults.dictionary(forKey:"tune")?.count==1,"preset replaces tuning with only supported fields")
    try check(app.catCount==3 && app.cats.count==3 && app.cats.allSatisfy{$0.pageReady},"three independent cat windows at upper limit")
    let other=app.cats[1]
    _=try await js(other.webView,"window.originalOptions=cat.options;cat.options=p=>{window.deskTypes=p.deskGlyphs;originalOptions(p)};1")
    let collection=["清","欢","月","猫"]
    let day:[String:Any]=["hours":[1,0,4],"glyphCounts":["清":2]]
    app.catMessage(main,["memory":["days":["2026-12-22":day],"wardrobe":["collectedGlyphs":collection,
        "deskGlyphs":["月","月","未","猫","清","欢"]]]])
    try await waitFor(other.webView,"window.deskTypes?.join('')==='月猫清'","only three distinct collected glyphs reach secondary pets")
    app.catMessage(main,["memory":["wardrobe":["collectedGlyphs":collection,"deskGlyphs":["清","欢"]]]])
    try await waitFor(other.webView,"window.deskTypes?.join('')==='清欢'","a glyph-only edit propagates independently of shop ownership")
    _=try await js(other.webView,"cat.options=originalOptions;1")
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
    _=try await js(settings,"send({prefs:{catCount:0}});1")
    try await Task.sleep(nanoseconds:350_000_000)
    try check(app.catCount==1 && app.cats.count==1,"lower limit closes extra cat windows and keeps the main cat usable")
    try await checkWeekly(app)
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
    // No poll timer in this host. Drive the 10 Hz OBS scheduler until the
    // hidden paw lands, including when the first tick precedes the next capture.
    var hiddenKey=false
    for _ in 0..<10 {
        try await Task.sleep(nanoseconds:30_000_000)
        app.tick()
        hiddenKey = try await js(main.webView,"cat.state.hidden && K.keyboard.resolve('KeyA').down") as? Bool == true
        if hiddenKey { break }
    }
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
    let second = AppDelegate(defaults:defaults)
    second.links.configure()
    try check(second.links.server == nil && defaults.bool(forKey:"agentEnabled") &&
              defaults.string(forKey:"agentToken") == local.token && defaults.integer(forKey:"agentPort") == Int(local.port),
              "a busy port preserves the companion preference and original credentials")
    second.links.stop()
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
    update.httpBody=Data(#"{"state":"working"}"#.utf8)
    let working = try await URLSession.shared.data(for:update)
    try check((working.1 as? HTTPURLResponse)?.statusCode == 200, "working status accepted by the authenticated endpoint")
    try await waitFor(main.webView, "window.agentEvent==='working'", "working status reaches the desktop event bridge")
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
