// Build alongside companion/mac (omit main.swift) in a disposable app bundle with the web resources.
// Button and wheel events target this process. A brief pointer warp tests absolute-only input.
import AppKit
import WebKit

struct Failure:Error {var message:String}
@main enum NativeMouse {
    @MainActor static func run() async throws {
        let suite="local.inkpaw.mousecheck."+UUID().uuidString
        let prefs=UserDefaults(suiteName:suite)!
        defer {prefs.removePersistentDomain(forName:suite)}
        prefs.set("zh",forKey:"language")
        let app=AppDelegate(defaults:prefs)
        defer {withExtendedLifetime(app) {}}
        app.statusReports=false
        app.cats=[CatPanel(app:app,index:0)]
        app.applyScale(1,keepOrigin:false)
        let pet=app.main
        pet.panel.orderBack(nil)
        let receiver=NSPanel(contentRect:NSRect(x:0,y:0,width:90,height:30),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        receiver.orderBack(nil)
        func wait(_ expr:String,_ name:String) async throws {
            for _ in 0..<70 {
                if (try? await pet.webView.evaluateJavaScript(expr)) as? Bool==true{return}
                try await Task.sleep(nanoseconds:35_000_000)
            }
            throw Failure(message:name)
        }
        try await wait("typeof window.cat?.mouseButton==='function' && K.cat?.art?.id==='inkpaw' && document.readyState==='complete'","load")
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
            try await wait("K.cat.arms[0].paw.getWorldPosition(K.V()).distanceTo(K.mouseProp.top(K.V()))<.21","paw reaches mouse")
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
        print("PASS macOS local NSEvent → app monitors → native WebView visible L/R/middle/up/down cue; clears after release.")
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
