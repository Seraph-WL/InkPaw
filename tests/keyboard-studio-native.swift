// Compile with the desktop host sources (except main.swift) in a disposable bundle containing web/.
import Cocoa
import WebKit

@main enum KeyboardStudioCheck {
    struct Failure: Error {let check:String}
    @MainActor static func wait(_ view:WKWebView,_ expression:String) async throws {
        for _ in 0..<90 {
            if (try? await view.evaluateJavaScript(expression)) as? Bool==true{return}
            try await Task.sleep(nanoseconds:100_000_000)
        }
        throw Failure(check:expression)
    }
    @MainActor static func run() async throws {
        let suite="local.inkpaw.studio."+UUID().uuidString
        let prefs=UserDefaults(suiteName:suite)!
        defer{prefs.removePersistentDomain(forName:suite)}
        prefs.set("exact",forKey:"inputMode")
        let host=AppDelegate(defaults:prefs)
        defer{withExtendedLifetime(host){}}
        host.statusReports=false
        host.cats=[CatPanel(app:host,index:0)]
        host.applyScale(1,keepOrigin:false)
        let pet=host.main
        pet.panel.orderBack(nil)
        let settings=host.settings
        settings.show()
        let pane=settings.view!
        try await wait(pane,"document.readyState==='complete' && care.coat==='inkpaw'")
        let display=try await pane.evaluateJavaScript("document.querySelector('#app-version').textContent") as? String
        guard display==Bundle.main.inkPawVersion,display?.isEmpty==false else{throw Failure(check:"settings version")}
        try await wait(pet.webView,"K.keyboard.count===109 && typeof cat.key==='function'")
        for eye in ["green","auto"] {
            _ = try await pane.evaluateJavaScript("(()=>{const field=document.querySelector('[data-field=eye] select');field.value='\(eye)';field.dispatchEvent(new Event('change',{bubbles:true}));return true})()")
            try await wait(pet.webView,"K.cat.look.eye==='\(eye)' && K.keyboard.resolve('ShiftRight').base.getHexString()==='79b4fb'")
            guard host.eyeColor == eye else {throw Failure(check:"eye color not saved")}
        }
        _ = try await pane.evaluateJavaScript("""
        showTab('桌面');const control=document.querySelector('#desk-concept-studio select');
        control.value='68';control.dispatchEvent(new Event('change',{bubbles:true}));true
        """)
        try await wait(pet.webView,"K.keyboard.count===68")
        _ = try await pane.evaluateJavaScript("document.querySelector('[data-design=soda]').click();true")
        try await wait(pet.webView,"K.keyboard.group.getObjectByName('conceptKeyboard')?.visible===true && K.mouseProp.group.getObjectByName('conceptMouse')?.visible===true")
        try await wait(pet.webView,"K.cup.model.name==='drink-soda' && K.deskOrnament.model?.name==='ornament-pinwheel'")
        guard let saved=prefs.dictionary(forKey:"deskKit"),saved["layout"] as? String=="68",saved["keyboard"] as? String=="soda",saved["mouse"] as? String=="soda",saved["cupStyle"] as? String=="soda",saved["ornament"] as? String=="pinwheel",prefs.string(forKey:"keyboardColor")=="soda" else{throw Failure(check:"saved options")}
        try await wait(pane,"window.inkCareCanRelease()===true")
        host.handleKey(0,down:true)
        try await wait(pet.webView,"K.keyboard.resolve('KeyA').down")
        host.handleKey(0,down:false)
        try await wait(pet.webView,"!K.keyboard.resolve('KeyA').down")
        _ = try await pane.evaluateJavaScript("""
        (()=>{const slider=document.querySelector('#habit-pomoFocus');
        slider.value=30;slider.dispatchEvent(new Event('input',{bubbles:true}));return true})()
        """)
        try await wait(pet.webView,"TUNING.pomoFocus===30")
        guard host.tune["pomoFocus"] as? Int == 30 else {throw Failure(check:"focus length not saved")}
        for mode in ["follow","gamepad","auto"] {
            _ = try await pane.evaluateJavaScript("""
            (()=>{const pad=document.getElementById('desk-controller');
            pad.value='\(mode)';pad.dispatchEvent(new Event('change',{bubbles:true}));return true})()
            """)
            try await wait(pane,"care.tune.gamepadOn===\(mode != "auto") && care.deskKit.controller==='\(mode == "gamepad" ? "gamepad" : "auto")'")
            try await wait(pet.webView,"TUNING.gamepadOn===\(mode != "auto")")
            guard host.deskControllerEnabled == (mode == "gamepad") && host.tune["pomoFocus"] as? Int == 30 else {
                throw Failure(check:"controller mode or focus settings lost")
            }
        }
        let second=AppDelegate(defaults:prefs)
        defer{withExtendedLifetime(second){}}
        second.statusReports=false;second.cats=[CatPanel(app:second,index:0)]
        try await wait(second.main.webView,"K.keyboard.layout==='68' && K.cat.look.board==='soda' && K.cup.model.name==='drink-soda' && K.deskOrnament.model?.name==='ornament-pinwheel'")
        print("PASS macOS settings → live 68-key soda set, cup and pinwheel → native down/up → fresh host restore")
    }
    static func main(){
        let app=NSApplication.shared;app.setActivationPolicy(.accessory)
        Task{@MainActor in do{try await run();exit(0)}catch{fputs("\(error)\n",stderr);exit(1)}}
        app.run()
    }
}
