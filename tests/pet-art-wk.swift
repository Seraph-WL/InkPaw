// sh tests/run-wk-scene.sh tests/pet-art-wk.swift companion/web/index.html
import Cocoa
import WebKit

enum ArtCheck: Error { case failed(String) }

@MainActor func run() async throws {
    let file = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
    let config = ModelResource.configuration(webDirectory: file.deletingLastPathComponent())
    config.websiteDataStore = .nonPersistent()
    config.userContentController.addUserScript(WKUserScript(source: """
        window.artErrors = [];
        addEventListener('error', e => artErrors.push(String(e.message || e.error)));
        addEventListener('unhandledrejection', e => artErrors.push(String(e.reason)));
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    let window = NSPanel(contentRect: NSRect(x: 35, y: 35, width: 360, height: 368),
        styleMask: [.borderless,.nonactivatingPanel], backing: .buffered, defer: false)
    let view = WKWebView(frame: window.contentView!.bounds, configuration: config)
    window.contentView = view
    window.ignoresMouseEvents = true
    if let edge = NSScreen.screens.max(by: { $0.frame.maxX < $1.frame.maxX })?.frame {
        window.setFrameOrigin(CGPoint(x: edge.maxX-6, y: edge.midY-160))
    }
    window.orderFrontRegardless()
    defer { window.orderOut(nil) }

    // Use the packaged file and the same local scheme handler as the app.
    // The optional cup recording observes the normal render clock. Keep
    // deterministic stepping for the 19-character test below.
    let recording = CommandLine.arguments.dropFirst(2).first == "--record-cup"
    var page = URLComponents(url: file, resolvingAgainstBaseURL: false)!
    if !recording { page.query = "dev&nopointer" }
    view.loadFileURL(page.url!, allowingReadAccessTo: file.deletingLastPathComponent())
    func js(_ script: String) async throws -> Any? {
        try await withCheckedThrowingContinuation { c in
            view.evaluateJavaScript(script) { result, error in
                if let error { c.resume(throwing:error) } else { c.resume(returning:result) }
            }
        }
    }
    func waitFor(_ code: String, _ label: String) async throws {
        for _ in 0..<120 {
            if (try? await js(code)) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        let errors = try? await js("JSON.stringify(window.artErrors)")
        throw ArtCheck.failed(label+" "+String(describing:errors))
    }
    if recording {
        // live-cup.cjs starts a fresh WKWebView for each cup. Pull PNGs
        // only after playback so IPC can't determine the frame cadence.
        let args = CommandLine.arguments
        guard args.count == 6 else { throw ArtCheck.failed("--record-cup driver output style") }
        let source = try String(contentsOfFile: args[3], encoding: .utf8)
        let folder = URL(fileURLWithPath: args[4], isDirectory: true)
        try await waitFor("!!window.cat?.options && !!K.cat.art.mesh && !K.dev", "desktop")
        let value = try await view.callAsyncJavaScript(source, arguments: ["style": args[5]],
                                                       in: nil, contentWorld: .page)
        guard let raw = value as? String, let data = raw.data(using: .utf8),
              let row = try JSONSerialization.jsonObject(with: data) as? [String:Any],
              let frames = row["frames"] as? Int, frames > 0,
              row["errors"] as? [String] == [] else {
            throw ArtCheck.failed(String(describing: value).suffix(500).description)
        }
        try data.write(to: folder.appendingPathComponent("stats.json"))
        for i in 0..<frames {
            guard let png = try await js("window.liveFrames[\(i)]") as? String,
                  let bytes = Data(base64Encoded: png) else { throw ArtCheck.failed("frame \(i)") }
            try bytes.write(to: folder.appendingPathComponent("\(i).png"))
        }
        return
    }
    try await waitFor("!!window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure'", "local GLB")
    guard let ids = try await js("Object.keys(CatProfiles.names)") as? [String],
          ids.count == 19, ids.contains("inkpaw"), ids.contains("spaniel"), ids.contains("deepseekChan") else {
        throw ArtCheck.failed("19 desktop characters required")
    }

    // Observe one uninterrupted turn using native requestAnimationFrame.
    // Sample all other poses below with the scene's deterministic clock.
    _ = try await js("""
        cat.options({coat:'ragdoll',privacy:true,persist:false,festival:false,sleepAfter:300,
          wardrobe:'none',inputMode:'exact',role:'both',tune:{nightOn:false}});
        // Compare yaw on the desk plane without counting the forward lean.
        window.facing=()=>{
          const v=K.V(0,0,1).transformDirection(K.cat.art.mesh.matrixWorld);
          v.y=0;
          return v.normalize();
        };
        window.morph=(name,key)=>{
          const mesh=K.cat.art.mesh.getObjectByName(name);
          return mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]];
        };
        true
        """)
    try await waitFor("!K.cat.art.pending && K.cat.art.id==='ragdoll'", "ragdoll GLB")
    _ = try await js("cat.test('turnaround');true")
    try await waitFor("facing().z<-.98", "rear view in native WebKit")
    try await waitFor("facing().x<-.45 && morph('Mouth','Open')>.7", "yawn on return")
    try await waitFor("cat.state.turnAt==null && facing().z>.99", "seated again")
    _ = try await js("cat.freeze();true")

    for id in ids {
        let result = try await view.callAsyncJavaScript("""
          try {
            const check=(ok,why)=>{if(!ok)throw Error(why);};
            const art=K.cat.art,old=art.mesh;
            const previous=old.getObjectByName(art.id==='deepseekChan'?'Face':'Head Mesh').material.map.image;
            cat.reset();
            cat.options({coat:id,eye:'auto'});
            await art.pending;
            check(!art.error && art.id===id,'load '+art.error);
            const root=art.mesh,blue=id==='deepseekChan',dog=id==='spaniel';
            if(window.ImageBitmap && previous instanceof ImageBitmap){
              check(!previous.width && !previous.height,'previous bitmap still open');
            }
            const atlas=root.getObjectByName(blue?'Face':'Head Mesh').material.map.image;
            check(atlas.width>0 && atlas.height>0,'empty coat');
            const node=name=>root.getObjectByName(name);
            const world=name=>node(name).getWorldPosition(K.V());
            const single=()=>root===art.mesh && root.visible && root.parent===K.cat.body &&
              K.cat.body.children.filter(c=>c.name==='InkPawFullFigure').length===1;
            const sides=['L','R'];
            const closed=()=>sides.every(s=>morph('Eye.'+s,'Blink')>.94 && !node('Iris.'+s).visible);
            function settle(){
              cat.reset();
              cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
              cat.step(.77);
            }
            settle();
            check(single() && !old.parent && !K.scene.getObjectById(old.id),'stale model after selection');
            check(K.cat.species===(blue?'whalegirl':dog?'dog':'cat'),'species');
            check(node(blue?'BlueRig':'InkPawRig') && !!node('EarFold.L')===dog &&
              !!node('Crest')===blue && node(blue?'Face':'Head Mesh').isSkinnedMesh &&
              art.hitMeshes.every(m=>m.isSkinnedMesh),'wrong rig');
            const box=art.screenBounds();
            check(box.left>0 && box.right<innerWidth && box.top>0 && box.bottom<innerHeight,
              'clipped '+JSON.stringify(box));

            // Read the rendered irises. This also checks the shader tint
            // on the whale girl, whose iris colour lives in the atlas.
            const irises=sides.map(s=>node('Iris.'+s));
            function eyes(eye){
              cat.options({eye});
              check(single() && !art.pending,'eye change reloaded model');
              const camera=K.camera,renderer=K.renderer,mask=camera.layers.mask;
              try{
                for(const iris of irises)iris.layers.enable(6);
                camera.layers.set(6);
                renderer.render(K.scene,camera);
                const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
                const pixels=new Uint8Array(w*h*4);
                gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
                return pixels;
              }finally{
                camera.layers.mask=mask;
                for(const iris of irises)iris.layers.disable(6);
              }
            }
            const cool=eyes('blue'),warm=eyes('gold'),odd=eyes('odd');
            let gold=0,azure=0;
            for(let i=0;i<odd.length;i+=4){
              if(odd[i+3]<150 || Math.abs(cool[i]-warm[i])+Math.abs(cool[i+2]-warm[i+2])<15)continue;
              const diff=p=>Math.abs(odd[i]-p[i])+Math.abs(odd[i+2]-p[i+2]);
              if(diff(warm)<5)gold++;
              if(diff(cool)<5)azure++;
            }
            check(gold>4 && azure>4,'odd eyes '+[gold,azure]);
            cat.pet(true,innerWidth*.45);cat.step(.56);
            check(closed() && single(),'pet to close both eyes');
            cat.pet(false);
            if(!blue && !dog){
              check(single() && sides.every(s=>node('Whiskers.'+s)?.visible),'whiskers follow the model');
            }
            settle();
            const start=world('Mark.Eyes');
            cat.test('turnaround');cat.step(1.85);
            check(facing().x>.9,'profile');
            cat.step(1.55);
            check(facing().z<-.97 && world('Mark.Eyes').z<world('Head').z,'rear view');
            cat.step(2.95);
            check(facing().x<-.45 && morph('Mouth','Open')>.7,'turning jaw');
            cat.step(1.93);
            check(single() && facing().z>.99 && cat.state.turnAt==null,'return from turn');
            cat.test('board');cat.step(3.6);
            check(single() && closed() && K.cat.lying.amount>.98 && cat.state.lieAt==='board' &&
              world('Mark.Eyes').y<start.y-.25,'sleep on keyboard');
            cat.key('KeyD',true);cat.key('KeyD',false);cat.step(2.9);
            check(single() && !cat.state.asleep && K.cat.lying.amount<.01 &&
              world('Mark.Eyes').y>start.y-.13,'wake on key');

            // Validate both a contact marker and actual vertices of the
            // selected limb. Blue's index fingers have independent bones.
            const hands=sides.map(s=>['ToeContact.'+s,blue?'Hand.'+s+' Mesh':'Foreleg.'+s]);
            for(const code of ['KeyA','KeyL','Space','mouse']){
              settle();
              const mouse=code==='mouse',tail=code==='Space';
              if(mouse)cat.mouseButton(true,0);
              else cat.key(code,true);
              cat.step(mouse?.52:.34);
              const key=mouse?null:K.keyboard.resolve(code);
              check(mouse || key.down,'press '+code);
              const target=mouse?K.mouseProp.top(K.V()):K.keyboard.keyTop(key,K.V());
              const parts=tail?[['TailContact',blue?'Fluke Mesh':'Tail']]:hands;
              let nearest=Infinity,marker=Infinity;
              const point=K.V();
              for(const [pin,name] of parts){
                const mesh=node(name);
                marker=Math.min(marker,world(pin).distanceTo(target));
                for(let i=0;i<mesh.geometry.attributes.position.count;i++){
                  mesh.boneTransform(i,point).applyMatrix4(mesh.matrixWorld);
                  nearest=Math.min(nearest,point.distanceTo(target));
                }
              }
              check(marker<.015 && nearest<.065,'contact '+code+' '+[marker,nearest]);
              if(mouse)cat.mouseButton(false,0);
              else cat.key(code,false);
              cat.step(.72);
              check(mouse || !key.down,'release '+code);
            }
            if(blue){
              // Use the native pointer hit and tap path, not a preview command.
              const {cup}=K,group=cup.group;
              for(const style of ['classic','radio','soda','rover']){
                cat.options({through:false,cup:true,deskKit:{layout:'87',cupStyle:style}});
                settle();
                const model=cup.model,home=group.position.clone(),saucer=model.getObjectByName('Coaster');
                const region=()=>{
                  const p=group.localToWorld(K.V(0,.14,0)).project(K.camera);
                  return cat.hitTest((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2,true);
                };
                check(region()==='cup' && model.name==='drink-'+style,'desk hit '+style);
                cat.tap(region());
                cat.step(2.18);
                check(cup.carried && region()!=='cup' && cup.model===model && cup.opacity===1 &&
                  world('Mark.Mouth').distanceTo(K.scene.getObjectByName('Rim').getWorldPosition(K.V()))<.03 &&
                  !K.scene.getObjectByName('Tumbler'),'held '+style);
                if(saucer)check(saucer.parent===K.scene && saucer.position.distanceTo(home)<.0001,'coaster');
                cat.step(5.1);
                check(!cup.carried && cup.model===model && group.parent===K.scene &&
                  group.position.distanceTo(home)<.0001 && region()==='cup','returned '+style);
                if(saucer)check(saucer.parent===model,'returned coaster');
              }
              cat.options({deskKit:{layout:'auto',cupStyle:'classic'}});
            }
            check(!artErrors.length,artErrors.join(', '));
            return 'ok';
          } catch (error) { return String(error)+' '+error.stack; }
          """, arguments: ["id":id], in:nil, contentWorld:.page)
        guard let answer = result as? String, answer == "ok" else {
            throw ArtCheck.failed(id+" "+String(describing:result))
        }
        print("PASS WKWebView "+id)
    }
    print("原生 WebKit 已验证 19 只桌宠的独立模型、完整边界、异瞳、摸头闭眼、转身与哈欠、伏键睡醒、打字、鼠标和尾巴空格，并实测大肥鱼点杯喝水。")
}

let application=NSApplication.shared
application.setActivationPolicy(.accessory)
Task { @MainActor in
    do { try await run(); exit(0) }
    catch { fputs("\(error)\n",stderr); exit(1) }
}
application.run()
