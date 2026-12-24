// tests/run-wk-scene.sh tests/soul-wk.swift companion/web/index.html [png-directory]
// The same WKWebView and local model handler used in the native panel.
// No event tap, permission request, stored preferences or speaker output.
import Cocoa
import WebKit

enum SceneFailure: Error { case failed(String) }

@MainActor func inspectWardrobe() async throws {
    let file = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
    let folder = CommandLine.arguments.dropFirst(2).first.map { URL(fileURLWithPath: $0, isDirectory: true) }
    if let folder { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
    let config = ModelResource.configuration(webDirectory: file.deletingLastPathComponent())
    config.websiteDataStore = .nonPersistent()
    let errors = """
        window.sceneErrors=[];
        window.addEventListener('error',event=>sceneErrors.push(event.message));
        window.addEventListener('unhandledrejection',event=>sceneErrors.push(String(event.reason)));
        const originalError=console.error;
        console.error=(...args)=>{sceneErrors.push(args.join(' ').slice(0,240));originalError(...args)};
        """
    config.userContentController.addUserScript(WKUserScript(source: errors, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    let frame = NSRect(x:0,y:0,width:424,height:434)
    let view = WKWebView(frame:frame, configuration:config)
    let panel = NSPanel(contentRect:frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    panel.ignoresMouseEvents = true
    panel.contentView = view
    panel.orderBack(nil)
    defer { panel.orderOut(nil) }
    var page = URLComponents(url:file,resolvingAgainstBaseURL:false)!
    page.query = "dev&nopointer"
    view.loadFileURL(page.url!, allowingReadAccessTo:file.deletingLastPathComponent())
    for _ in 0..<150 {
        if (try? await view.evaluateJavaScript("!!window.cat?.step && !!K.cat.art.mesh")) as? Bool == true { break }
        try await Task.sleep(nanoseconds:100_000_000)
    }
    func run(_ script:String, _ args:[String:Any] = [:]) async throws -> Any? {
        try await withCheckedThrowingContinuation { continuation in
            view.callAsyncJavaScript(script,arguments:args,in:nil,in:.page) { result in
                switch result {
                case let .success(value): continuation.resume(returning:value)
                case let .failure(error): continuation.resume(throwing:error)
                }
            }
        }
    }
    let setup = """
        cat.freeze();
        cat.options({persist:false,cup:true,sound:false,keySound:'off',inputMode:'rhythm',musicEnabled:true,musicPhones:true,
          language:'zh',wardrobe:'none',collar:'red',deskGlyphs:['清','欢','福'],shopDecor:'lamp',
          wardrobeOwned:['sweater','raincoat','sakura','phonesMint'],tune:{nightOn:false}});
        K.shopItems.envelope(true);
        return Object.keys(CatProfiles.names);
        """
    guard let coats = try await run(setup) as? [String], coats.count == 19 else {
        throw SceneFailure.failed("Incomplete cast")
    }
    let preview = """
        const {scene,renderer,shopItems,cat:{art}}=K;
        const check=(ok,message)=>{if(!ok)throw Error(coat+' '+message);};
        const pictures={},gl=renderer.getContext();
        const capture=name=>{
          check(gl.getError()===0 && !sceneErrors.length,name+' '+sceneErrors.join(','));
          if(save)pictures[name]=renderer.domElement.toDataURL().split(',')[1];
        };
        cat.setMusic({playing:false,immediate:true});cat.setAgent({state:'idle',immediate:true});
        cat.options({coat,wardrobe:'none',festival:false,cup:true});await art.pending;
        check(art.mesh?.visible && art.id===coat,'missing model');
        cat.reset();cat.step(.95,30);
        const torso=art.mesh.getObjectByName('Skirt');
        const source=art.mesh;
        const hit=(node,local)=>{
          const p=node.localToWorld(local).project(K.camera);
          return cat.hitTest((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2,true);
        };
        check(hit(shopItems.press,K.V(0,.16,.08))==='press','stamp hit');
        check(hit(shopItems.mail,K.V(0,.133,.04))==='mail','letter hit');
        cat.tap('press');cat.step(.1);
        for(const id of ['sweater','raincoat']){
          cat.options({wardrobe:id+'+sakura',musicHeadphones:'phonesMint'});
          K.cat.setOutfit(id+'+sakura','xmas');
          cat.reset();cat.step(.94);
          const slots=()=>K.cat.outfit.slots;
          check(slots().torso?.id===id && slots().crown==='xmas' && slots().sideClip==='sakura','dressing');
          check(slots().neck===(id==='raincoat'?null:'collar'),'neckline');
          check(torso ? !torso.visible : scene.getObjectByName('InkPaw '+id)?.visible,'garment not mounted');
          capture(id);
          cat.key('KeyF',true);cat.step(.21);cat.key('KeyF',false);cat.step(.9);
          cat.setAgent({state:'thinking'});cat.setMusic({playing:true});cat.step(.85);
          check(!K.cat.hatVisible && slots().headphones && scene.getObjectByName('readingGlasses')?.visible,'head layers');
          capture(id+'-music');
          cat.setMusic({playing:false});cat.setAgent({state:'idle',immediate:true});cat.step(.74);
          check(K.cat.hatVisible && slots().sideClip==='sakura','pin not restored');
          cat.test('sidelying');cat.step(3.15,30);
          capture(id+'-rest');
          cat.test('sitting');cat.step(2.3,30);
        }
        cat.options({wardrobe:'none',cup:false});cat.step(.9);
        check(!torso || torso.visible,'dress not restored');
        cat.setAgent({state:'waiting'});cat.step(.98);
        check(scene.getObjectByName('agentFlag')?.visible,'no flag');
        capture('flag');
        cat.setAgent({state:'idle',immediate:true});
        cat.peek('right');cat.step(1);
        check(cat.hitTest(innerWidth-14,innerHeight/2)==='peek' && cat.hitTest(5,5)==='none','edge target');
        capture('edge');
        cat.peek(null);cat.step(.9);
        check(art.mesh===source,'figure was replaced');
        return pictures;
        """
    if ProcessInfo.processInfo.environment["INKPAW_STRESS_SWITCH"] == "1" {
        // Same camera and same settled desk at the end of each lap. The
        // driver can reserve memory, so compare live resources, not an RSS
        // ceiling that changes with OS memory pressure.
        var baseline: [String: Int]?
        for lap in 1...3 {
            for (index, coat) in coats.enumerated() {
                _ = try await run("cat.options({deskGlyphs:[...'清欢福'].slice(0,count)});", ["count":index%3+1])
                _ = try await run(preview,["coat":coat,"save":false])
            }
            let meter = """
              cat.options({coat:'inkpaw',deskGlyphs:[...'清欢福'],cup:true,wardrobe:'none',festival:false});
              await K.cat.art.pending;cat.reset();cat.step(1.04,30);
              const r=K.renderer.info;
              return {geometries:r.memory.geometries, textures:r.memory.textures, programs:r.programs.length};
              """
            guard let sample = try await run(meter) as? [String:Int],
                  (sample["geometries"] ?? 0) > 0 && (sample["textures"] ?? 0) > 0 else {
                throw SceneFailure.failed("Missing WebKit resource counts")
            }
            print("WebKit lap \(lap) · \(coats.count) figures · \(sample)")
            if let baseline, sample != baseline { throw SceneFailure.failed("WebKit resources grew") }
            baseline = sample
        }
        return
    }
    for coat in coats {
        guard let pngs = try await run(preview,["coat":coat,"save":folder != nil]) as? [String:String] else {
            throw SceneFailure.failed(coat)
        }
        if let folder {
            guard pngs.count == 8 else { throw SceneFailure.failed("Incomplete renders for \(coat)") }
            for (tag,text) in pngs {
                guard let data=Data(base64Encoded:text),data.count>1200,NSImage(data:data) != nil else {
                    throw SceneFailure.failed("No pixels for \(coat) \(tag)")
                }
                try data.write(to:folder.appendingPathComponent("\(coat)-\(tag).png"))
            }
        }
        print("PASS \(coat) · WK wardrobe, layers, hits, rest, flag and peek")
    }
}
let app=NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in
    do { try await inspectWardrobe(); exit(0) }
    catch { fputs("\(error)\n",stderr); exit(1) }
}
app.run()
