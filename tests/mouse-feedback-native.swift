// Build alongside companion/mac (omit main.swift) in a disposable app bundle with the web resources.
// Button and wheel events target this process. A brief pointer warp tests absolute-only input.
// --gestures-only keeps the panel hidden and sends events directly to its view.
// No event monitors, physical cursor movement or system event posting in this mode.
import AppKit
import WebKit
import Carbon.HIToolbox

struct Failure:Error {var message:String}
@main enum NativeMouse {
    @MainActor static func run() async throws {
        let suite="local.inkpaw.mousecheck."+UUID().uuidString
        let prefs=UserDefaults(suiteName:suite)!
        defer {prefs.removePersistentDomain(forName:suite)}
        prefs.set("zh",forKey:"language")
        // The wake-up check requests a specific G cap and its floating label.
        // Use the opt-in exact mode before constructing the host.
        prefs.set("exact",forKey:"inputMode")
        let app=AppDelegate(defaults:prefs,headless:true)
        defer {withExtendedLifetime(app) {}}
        let gesturesOnly=CommandLine.arguments.contains("--gestures-only")
        if gesturesOnly {
            guard !app.privacy else {throw Failure(message:"InkPaw should show key labels in exact mode")}
            app.coat="orange"
            guard !app.privacy else {throw Failure(message:"other coats should keep their labels")}
            app.coat="inkpaw"
            app.privacy=true
            guard app.privacy else {throw Failure(message:"explicit privacy preference ignored")}
            prefs.removeObject(forKey:"privacy")
        }
        app.manuallyHidden=gesturesOnly
        app.statusReports=false
        app.cats=[CatPanel(app:app,index:0)]
        app.applyScale(1,keepOrigin:false)
        let pet=app.main
        func wait(_ expr:String,_ name:String) async throws {
            for _ in 0..<70 {
                if (try? await pet.webView.evaluateJavaScript(expr)) as? Bool==true{return}
                try await Task.sleep(nanoseconds:35_000_000)
            }
            throw Failure(message:name)
        }
        try await wait("typeof window.cat?.mouseButton==='function' && K.cat?.art?.id==='inkpaw' && document.readyState==='complete'","load")
        if gesturesOnly {
            guard !pet.panel.isVisible else {throw Failure(message:"isolated test must stay hidden")}
            // WKWebView suspends requestAnimationFrame in an offscreen
            // window. Drive the same callback when the test samples it.
            _=try await pet.webView.evaluateJavaScript("""
                cat.visible(false);
                window.requestAnimationFrame=cb=>{window.nextPetFrame=cb;return 1};
                window.samplePet=()=>{const cb=nextPetFrame;window.nextPetFrame=null;cb?.()};
                cat.visible(true);1
                """)
            try await wait("(samplePet(),cat.state.ticks>2 && !!K.cat.art.mesh)","offscreen camera")
            try await gestures(app,pet,wait)
            // Pass a brief key through the host, never through the system
            // event queue. The first tap must survive a break reminder.
            _=try await pet.webView.evaluateJavaScript("cat.reset();cat.test('nag');1")
            try await wait("(samplePet(),!!cat.state.nag && cat.state.lying?.at==='desk' && K.cat.lying.amount>.94)","resting behind keyboard")
            app.handleKey(kVK_ANSI_G,down:true)
            app.handleKey(kVK_ANSI_G,down:false)
            try await wait("(samplePet(),!cat.state.nag && !cat.state.lying && K.keyboard.resolve('KeyG').glow>.08)","wake and land G")
            guard try await pet.webView.evaluateJavaScript("K.scene.children.some(o=>o.isSprite && o.userData.base && o.visible)") as? Bool == true
                else {throw Failure(message:"missing floating key label")}
            print("PASS native reminder → keyboard wake → first G lands with cap colour and label")
            return
        }
        pet.panel.orderBack(nil)
        let receiver=NSPanel(contentRect:NSRect(x:0,y:0,width:90,height:30),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        receiver.orderBack(nil)
        app.installMouseMonitors()
        // Remote clients may position the cursor without any relative mouseMoved events.
        // Warp on a single screen without clicking, and restore the pointer after the check.
        guard let original=CGEvent(source:nil)?.location else { throw Failure(message:"pointer unavailable") }
        let screen=CGDisplayBounds(CGMainDisplayID())
        let start=CGPoint(x:screen.midX-180,y:screen.midY-70)
        let end=CGPoint(x:start.x+360,y:start.y+140)
        do {
            defer { if CGEvent(source:nil)?.location == end { CGWarpMouseCursorPosition(original) } }
            app.clickThrough=true
            CGWarpMouseCursorPosition(start)
            app.tick()
            _=try await pet.webView.evaluateJavaScript("cat.reset();1")
            try await Task.sleep(nanoseconds:300_000_000)
            _=try await pet.webView.evaluateJavaScript("window.followStart=K.mouseProp.group.position.clone();1")
            CGWarpMouseCursorPosition(end)
            app.tick()
            try await wait("K.mouseProp.group.position.x-followStart.x>.045 && K.mouseProp.group.position.z-followStart.z>.035","absolute cursor moves the mouse in both axes during click-through")
            try await wait("K.cat.art.mesh.getObjectByName('ToeContact.R').getWorldPosition(K.V()).distanceTo(K.mouseProp.top(K.V()))<.005","rendered GLB paw reaches mouse")
        }
        print("PASS macOS absolute-only pointer → mouse and paw while click-through is active")

        // NSEvent's convenience constructor can give a right-click a button-number field of zero.
        // AppKit event type must still select the right cap, including for a click between frames.
        for (down,up,expected) in [(NSEvent.EventType.leftMouseDown,.leftMouseUp as NSEvent.EventType,0),(.rightMouseDown,.rightMouseUp,1),(.otherMouseDown,.otherMouseUp,2)] {
            func post(_ type:NSEvent.EventType) {
                let ev=NSEvent.mouseEvent(with:type,location:.zero,modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:receiver.windowNumber,context:nil,eventNumber:0,clickCount:1,pressure:1)!
                if type == .otherMouseDown || type == .otherMouseUp {
                    let cg=ev.cgEvent!;cg.setIntegerValueField(.mouseEventButtonNumber,value:2)
                    cg.postToPid(getpid())
                } else {ev.cgEvent!.postToPid(getpid())}
            }
            post(down)
            try await wait(expectedCue(expected),"system down "+String(expected))
            app.reconcileMouseButtons(1<<expected)
            try await wait(expectedCue(expected),"held button")
            if expected==0 {
                // Replay an absolute pointer sample while the local NSEvent monitor holds
                // a button. A process-targeted down does not set the hardware button mask.
                try await wait("K.cat.art.mesh.getObjectByName('ToeContact.R').getWorldPosition(K.V()).distanceTo(K.mouseProp.top(K.V()))<.005","grip settles before pointer drag")
                _ = try await pet.webView.evaluateJavaScript("""
                    window.gripJoint = name => K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
                    window.gripStart = ['ToeContact.L','HindPaw.L','HindPaw.R','HindLower.R'].map(gripJoint);
                    window.mouseStart = K.mouseProp.group.position.clone(); 1
                    """)
                let pos = NSEvent.mouseLocation
                app.updatePointer(for: pet, position:pos, change:CGPoint(x:-650,y:330))
                try await wait("""
                    cat.state.mouseDown && K.mouseProp.group.position.distanceTo(mouseStart)>.09 &&
                    gripJoint('ToeContact.R').distanceTo(K.mouseProp.top(K.V()))<.005 &&
                    gripJoint('ToeContact.L').distanceTo(gripStart[0])<.005 &&
                    gripJoint('HindPaw.L').distanceTo(gripStart[1])<.018 &&
                    gripJoint('HindPaw.R').distanceTo(gripStart[2])<.018 &&
                    gripJoint('HindLower.R').distanceTo(gripStart[3])>.025
                    ""","held native drag keeps the mouse hand and support soles planted while the knee bends")
                try await wait("""
                    (()=>{
                      const mesh=K.cat.art.mesh.getObjectByName('Foreleg.R');
                      const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
                      const paw=mesh.skeleton.bones.findIndex(b=>b.name==='ForePaw.R');
                      const ray=new THREE.Raycaster(),down=K.V(0,-1,0),v=K.V();
                      let minimum=Infinity;
                      for(let i=0;i<position.count;i++){
                        if(![0,1,2,3].some(j=>skinIndex.array[i*4+j]===paw && skinWeight.array[i*4+j]>.8))continue;
                        mesh.localToWorld(mesh.boneTransform(i,v));
                        ray.set(K.V(v.x,1,v.z),down);
                        const hit=ray.intersectObjects(K.mouseProp.hitMeshes)[0];
                        if(hit)minimum=Math.min(minimum,v.y-hit.point.y);
                      }
                      return minimum>-.003 && minimum<.005;
                    })()
                    ""","painted sole sits against the actual mouse shell")
                // Both the desk mouse and the torso are drag handles in WebCatView.
                // Start on the projected rendered object, then deliver AppKit window coordinates.
                app.clickThrough=false
                for target in ["K.mouseProp.top(K.V())", "gripJoint('Chest')"] {
                    let pointScript = """
                        (()=>{const p=(\(target)).project(K.camera), x=(p.x+1)*innerWidth/2, y=(1-p.y)*innerHeight/2;
                        return [x,y,cat.hitTest(x,y)];})()
                        """
                    guard let spot = try await pet.webView.evaluateJavaScript(pointScript) as? [Any],
                          let x = spot[0] as? Double, let y = spot[1] as? Double,
                          spot[2] as? String == "drag" else { throw Failure(message:"missing drag handle: " + target) }
                    let initial = pet.panel.frame.origin
                    let start = CGPoint(x:x,y:pet.webView.bounds.height-y)
                    func dragEvent(_ type:NSEvent.EventType, _ at:CGPoint) -> NSEvent {
                        NSEvent.mouseEvent(with:type,location:at,modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,
                            windowNumber:pet.panel.windowNumber,context:nil,eventNumber:1,clickCount:1,pressure:1)!
                    }
                    pet.hit = "drag"
                    pet.webView.mouseDown(with:dragEvent(.leftMouseDown,start))
                    pet.webView.mouseDragged(with:dragEvent(.leftMouseDragged,CGPoint(x:start.x+16,y:start.y+8)))
                    guard pet.dragging, abs(pet.panel.frame.minX-initial.x-16)<1,
                          abs(pet.panel.frame.minY-initial.y-8)<1 else { throw Failure(message:"panel drag: " + target) }
                    pet.webView.mouseUp(with:dragEvent(.leftMouseUp,start))
                    pet.panel.setFrameOrigin(initial)
                }
                app.clickThrough=true
                print("PASS AppKit drag on mouse prop and body moves CatPanel")
                print("PASS native held pointer → rendered mouse grip, support forepaw and hind weight transfer")
            }
            if expected==1 {
                app.tick()
                try await wait("!K.mouseProp.group.getObjectByName('mouseInputCue').visible","missing right up during click-through")
                post(down)
                try await wait(expectedCue(1),"second right down")
            }
            post(up)
            try await wait("!K.mouseProp.group.getObjectByName('mouseInputCue').visible","system up "+String(expected))
        }
        for (delta,expected) in [(1,3),(-1,4)] {
            let wheel=CGEvent(scrollWheelEvent2Source:nil,units:.line,wheelCount:1,wheel1:Int32(delta),wheel2:0,wheel3:0)!
            wheel.postToPid(getpid())
            try await wait(expectedCue(expected),"native scroll "+String(delta))
        }
        try await wait("!K.mouseProp.group.getObjectByName('mouseInputCue').visible","clearing")
        try await gestures(app,pet,wait)
        print("PASS macOS local NSEvent → app monitors → native WebView visible L/R/middle/up/down cue; clears after release.")
    }
    @MainActor static func gestures(_ app:AppDelegate, _ pet:CatPanel,
                                    _ wait:(String,String) async throws -> Void) async throws {
        // Send down/drag/up to the native panel, even when the pointer
        // crosses a transparent gap after the initial press.
        app.clickThrough=false
        _=try await pet.webView.evaluateJavaScript("cat.options({through:false});cat.reset();1")
        let origin=pet.panel.frame.origin
        func event(_ type:NSEvent.EventType,_ dx:CGFloat=0,_ count:Int=1)->NSEvent{
            NSEvent.mouseEvent(with:type,location:CGPoint(x:160+dx,y:170),modifierFlags:[],
                timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:pet.panel.windowNumber,
                context:nil,eventNumber:2,clickCount:count,pressure:1)!
        }
        func gesture(_ distance:CGFloat, _ count:Int){
            pet.hit="drag"
            pet.updateMouseTarget()
            pet.webView.mouseDown(with:event(.leftMouseDown,0,count))
            pet.hit="none"
            pet.updateMouseTarget()
            pet.webView.mouseDragged(with:event(.leftMouseDragged,distance))
            pet.webView.mouseUp(with:event(.leftMouseUp,pet.dragging ? 0 : distance,count))
        }
        gesture(3,1)
        try await wait("cat.state.act?.kind==='tilt'","tap on body")
        gesture(0,2)
        try await wait("cat.state.act?.kind==='slowBlink'","double tap on body")
        guard pet.panel.frame.origin==origin else {throw Failure(message:"tap must not move window")}
        _=try await pet.webView.evaluateJavaScript("cat.reset();1")
        gesture(8,1)
        guard abs(pet.panel.frame.minX-origin.x-8)<1, !pet.webView.trackingPress,
              try await pet.webView.evaluateJavaScript("!cat.state.act") as? Bool==true
              else {throw Failure(message:"native drag must not also tap")}
        pet.panel.setFrameOrigin(origin)
        print("PASS native slop, double tap and exclusive window drag")

        // The keyboard and mouse are also window drag handles. A click
        // between two 30 Hz pointer samples must use the pressed key's
        // coordinates, even when the hand jitters a few points on release.
        _=try await pet.webView.evaluateJavaScript("""
            window.deskTaps=[];window.forwardTap=cat.tap;
            cat.tap=(region,count)=>{
              if(region==='desk')deskTaps.push({count,...cat.state.cursor});
              return forwardTap(region,count);
            };
            cat.cursor(-1,-1);1
            """)
        for (idx,target) in ["K.keyboard.keyTop(K.keyboard.resolve('KeyG'),K.V())","K.mouseProp.top(K.V())"].enumerated() {
            let projection="""
                (()=>{const p=(\(target)).project(K.camera);
                return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2];})()
                """
            guard let point=try await pet.webView.evaluateJavaScript(projection) as? [Double],
                  point.count==2 else {throw Failure(message:"desk projection")}
            let count=idx+1
            func deskEvent(_ type:NSEvent.EventType, _ dx:CGFloat)->NSEvent{
                NSEvent.mouseEvent(with:type,location:CGPoint(x:point[0]+dx,y:pet.webView.bounds.height-point[1]),
                    modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:pet.panel.windowNumber,
                    context:nil,eventNumber:3,clickCount:count,pressure:1)!
            }
            for distance:CGFloat in [3,8] {
                pet.hit="desk";pet.updateMouseTarget()
                pet.webView.mouseDown(with:deskEvent(.leftMouseDown,0))
                pet.webView.mouseDragged(with:deskEvent(.leftMouseDragged,distance))
                pet.webView.mouseUp(with:deskEvent(.leftMouseUp,distance<5 ? distance:0))
                let moved=pet.panel.frame.minX-origin.x
                guard abs(moved-(distance<5 ? 0:distance))<1 else {throw Failure(message:"unexpected prop drag")}
                pet.panel.setFrameOrigin(origin)
            }
            try await wait("""
                deskTaps.length===\(count) && deskTaps[\(idx)].count===\(count) &&
                Math.hypot(deskTaps[\(idx)].x-\(point[0]),deskTaps[\(idx)].y-\(point[1]))<.1
                ""","tap exactly once at pressed prop: "+target)
            if idx==0 {
                try await wait("(window.samplePet?.(), K.keyboard.resolve('KeyG').glow>.08)","tap depresses the projected G cap")
            } else {
                try await wait("(window.samplePet?.(), K.cat.art.mesh.getObjectByName('ToeContact.R').getWorldPosition(K.V()).distanceTo(K.mouseProp.top(K.V()))<.01)","tap moves paw to the prop mouse")
            }
        }
        _=try await pet.webView.evaluateJavaScript("cat.tap=forwardTap;cat.reset();1")
        print("PASS native keyboard and mouse prop taps preserve press point and ignore drags")

        app.clickThrough=true
        _=try await pet.webView.evaluateJavaScript("cat.options({through:true,shopDecor:'lamp',cup:true});1")
        pet.hit="lamp"
        pet.updateMouseTarget()
        guard pet.panel.ignoresMouseEvents else {throw Failure(message:"click through initially")}
        app.altHeld=true;pet.updateMouseTarget()
        guard !pet.panel.ignoresMouseEvents else {throw Failure(message:"Option unlock")}
        pet.webView.mouseDown(with:event(.leftMouseDown))
        app.altHeld=false;pet.updateMouseTarget()
        guard !pet.panel.ignoresMouseEvents else {throw Failure(message:"capture across Option release")}
        pet.webView.mouseUp(with:event(.leftMouseUp))
        guard pet.panel.ignoresMouseEvents else {throw Failure(message:"restore pass-through")}
        try await wait("K.shopItems.lampTarget?.userData.lit===false","Option release swallowed a captured lamp tap")
        print("PASS native Option release during a captured lamp tap")
        app.altHeld=true
        pet.hit="pet"
        pet.webView.mouseDown(with:event(.leftMouseDown))
        try await wait("cat.state.petting","head contact")
        pet.webView.reconcilePress(leftDown:true,at:1)
        pet.webView.reconcilePress(leftDown:false,at:2)
        guard pet.webView.trackingPress else {throw Failure(message:"queued release disarmed too soon")}
        pet.webView.reconcilePress(leftDown:false,at:2.2)
        try await wait("!cat.state.petting","missing head up")
        guard !pet.webView.trackingPress else {throw Failure(message:"missing up kept capture")}
        pet.hit="cup"
        pet.webView.mouseDown(with:event(.leftMouseDown))
        pet.webView.mouseUp(with:event(.leftMouseUp))
        try await wait("cat.state.scene?.kind==='drink'","cup after recovered release")
        app.altHeld=false
        print("PASS native hold, lost release recovery and subsequent drink")

        app.clickThrough=false
        _=try await pet.webView.evaluateJavaScript("""
            window.testTaps=[];window.testEdges=[];
            window.savedPeek=cat.peek;window.savedTap=cat.tap;
            cat.tap=region=>testTaps.push(region);
            cat.peek=side=>testEdges.push(side);
            1
            """)
        func press(_ region:String, _ distance:CGFloat=0) {
            pet.hit=region
            pet.updateMouseTarget()
            pet.webView.mouseDown(with:event(.leftMouseDown))
            if distance != 0 { pet.webView.mouseDragged(with:event(.leftMouseDragged,distance)) }
            pet.webView.mouseUp(with:event(.leftMouseUp,pet.dragging ? 0 : distance))
        }
        for region in ["press","mail"] {
            press(region,2)
            press(region,-16)
            pet.panel.setFrameOrigin(origin)
        }
        try await wait("testTaps.join(',')==='press,mail'","press/mail must tap once, never after dragging")
        print("PASS native letterpress and envelope tap/drag split")

        let left=CGRect(x:-2560,y:-120,width:2560,height:1440), right=CGRect(x:0,y:0,width:1920,height:1080)
        let seam=CGRect(x:-230,y:30,width:360,height:368)
        func snap(_ x:CGFloat)->PeekSide? {
            PanelPlacement.snap(for:seam,pointer:CGPoint(x:x,y:48),in:[left,right])?.0
        }
        guard snap(-10) == .right, snap(12) == .left, snap(55) == nil,
              PanelPlacement.peekOrigin(for:seam,side:.left,on:left,occupied:[30]) == CGPoint(x:-2560,y:222)
        else {throw Failure(message:"multi-monitor seam and companion spacing")}
        let area=NSScreen.main!.visibleFrame
        let center=CGPoint(x:(area.midX-pet.panel.frame.width/2).rounded(),y:area.minY)
        pet.panel.setFrameOrigin(center)
        app.saveOrigin(pet)
        let desktop=pet.panel.frame.origin
        press("drag",area.maxX-pet.panel.frame.maxX)
        guard pet.peek?.side == .right, pet.peek?.automatic == false,
              abs(pet.panel.frame.maxX-area.maxX)<1, app.savedOrigin(for:pet)==desktop,
              !pet.panel.canBecomeKey, pet.panel.ignoresMouseEvents
        else {throw Failure(message:"snap must preserve the desktop origin and ignore empty clicks")}
        pet.reconcileFullscreenPeek(true)
        pet.reconcileFullscreenPeek(false)
        guard pet.peek?.side == .right else {throw Failure(message:"fullscreen erased a manual peek")}
        press("peek",16)
        guard pet.peek?.side == .right else {throw Failure(message:"outward drag detached the peek")}
        app.clickThrough=true
        press("peek")
        guard pet.peek?.side == .right else {throw Failure(message:"click-through detached the peek")}
        app.altHeld=true
        press("peek")
        app.altHeld=false
        app.clickThrough=false
        guard !app.peeking,pet.panel.frame.origin==desktop else {throw Failure(message:"peek click did not restore the desktop")}
        press("drag",area.minX-pet.panel.frame.minX)
        guard pet.peek?.side == .left else {throw Failure(message:"left snap")}
        press("peek",80)
        guard !app.peeking,abs(pet.panel.frame.minX-area.minX-80)<1,app.savedOrigin(for:pet)==pet.panel.frame.origin
        else {throw Failure(message:"inward drag must save the new desktop position")}
        try await wait("JSON.stringify(testEdges)==='[\"right\",null,\"left\",null]'","native peek script ordering")
        let returned=pet.panel.frame.origin
        pet.reconcileFullscreenPeek(true)
        guard pet.peek?.automatic == true else {throw Failure(message:"automatic fullscreen peek")}
        pet.reconcileFullscreenPeek(false)
        guard !app.peeking,pet.panel.frame.origin==returned else {throw Failure(message:"automatic restore")}
        pet.reconcileFullscreenPeek(true)
        press("peek")
        pet.reconcileFullscreenPeek(true)
        guard !app.peeking else {throw Failure(message:"user dismissal must survive a fullscreen poll")}
        pet.reconcileFullscreenPeek(false)
        app.togglePeek()
        app.applyScale(0.7,keepOrigin:true)
        guard app.peeking,pet.panel.frame.minX==area.minX else {throw Failure(message:"peek after resizing")}
        app.togglePeek()
        app.applyScale(1,keepOrigin:true)
        pet.panel.setFrameOrigin(origin)
        app.saveOrigin(pet)
        _=try await pet.webView.evaluateJavaScript("cat.peek=savedPeek;cat.tap=savedTap;1")
        print("PASS native edge snaps, empty clicks, unlock, inward drag, resize and manual/fullscreen restoration")

    }
    static func expectedCue(_ i:Int)->String {
        "(()=>{const s=K.mouseProp.group.getObjectByName('mouseInputCue');if(!s?.visible)return false;const uv=s.material.map.offset;return Math.round(uv.x*2)+2*(2-Math.round(uv.y*3))===\(i)})()"
    }
    static func main() {
        let app=NSApplication.shared;app.setActivationPolicy(.accessory)
        Task { @MainActor in do {try await run();exit(0)}catch{fputs("\(error)\n",stderr);exit(1)} }
        app.run()
    }
}
