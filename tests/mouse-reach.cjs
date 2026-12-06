// Measure the painted shoulder and pad in screen pixels using the desktop input path.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:328,height:334}});
    const root = process.env.PET_WEB || path.join(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(() => window.cat?.step);
    const coats = await page.evaluate(() => Object.keys(CatProfiles.names).filter(id=>CatProfiles.speciesOf({coat:id})==='cat'));
    for (const coat of coats) {
      const r = await page.evaluate(async coat => {
        cat.freeze();cat.reset();cat.options({coat,role:'both',collar:'none',wardrobe:'none',persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=1e7;cat.step(.7);
        const art=K.cat.art.mesh, model=art.getObjectByName('InkPawRig');
        const node=name=>art.getObjectByName(name);
        const px=v=>{v.project(K.camera);return new THREE.Vector2((v.x+1)*164,(1-v.y)*167);};
        const world=obj=>obj.getWorldPosition(K.V());
        let rigFrames=0,maxBoneError=0,sample;
        if(model){
          const chains=['L','R'].map(side=>['ForeUpper','ForeLower','ForePaw'].map(name=>node(name+'.'+side)));
          const lengths=chain=>[world(chain[0]).distanceTo(world(chain[1])),world(chain[1]).distanceTo(world(chain[2]))];
          const bind=chains.map(lengths);
          sample=()=>{
            chains.forEach((chain,i)=>lengths(chain).forEach((length,j)=>{
              maxBoneError=Math.max(maxBoneError,Math.abs(length-bind[i][j]));
            }));
            rigFrames+=chains.length;
            return {heel:px(world(node('HindPaw.R'))),hip:px(world(node('Pelvis'))),
              shoulder:px(world(node('ForeUpper.R'))),hand:px(world(node('ToeContact.R'))),
              anchor:px(world(node('ToeContact.L'))),mouse:px(K.mouseProp.top(K.V()))};
          };
        }else{
          const hand=node('paintedFin0'),brace=node('paintedFin1');
          const tip=p=>px(p.localToWorld(p.userData.tip.clone()));
          const uv=art.geometry.attributes.uv,pos=art.geometry.attributes.position,foot=PET_ART[coat].foot;
          const vertexAt=(x,y)=>{
            let index=0,nearest=Infinity;
            for(let i=0;i<uv.count;i++){
              const d=(uv.getX(i)-x)**2+(1-uv.getY(i)-y)**2;
              if(d<nearest){nearest=d;index=i;}
            }
            return ()=>px(art.localToWorld(K.V().fromBufferAttribute(pos,index)));
          };
          const heel=vertexAt(foot[0]-.18,foot[1]-.018),hip=vertexAt(foot[0],foot[1]-.15);
          sample=()=>({heel:heel(),hip:hip(),shoulder:px(world(hand)),hand:tip(hand),anchor:tip(brace),mouse:px(K.mouseProp.top(K.V()))});
        }
        const rest=sample();
        cat.mouseMove(-220,-35);cat.mouseButton(true,0);
        const f=[rest];
        for(let n=0;n<30;n++){cat.step(1/60);f.push(sample());}
        const hold=f.at(-1);
        cat.step(2);const dragStart=sample();
        cat.mouseMove(1300,20);cat.step(.45);const dragEnd=sample();
        // Drag diagonally into the front-left travel stop, then watch the
        // actual release arc through the grip timeout and back onto the desk.
        const samples=[...f,dragStart,dragEnd];
        cat.mouseMove(-1800,1600);
        for(let i=0;i<32;i++){cat.step(1/60);samples.push(sample());}
        const far=samples.at(-1);
        cat.mouseButton(false,0);cat.step(1.35);
        for(let i=0;i<34;i++){cat.step(1/60);samples.push(sample());}
        const returned=sample(),restLength=rest.hand.distanceTo(rest.shoulder);
        const peak=Math.max(...samples.map(s=>s.hand.distanceTo(s.shoulder)/restLength));
        const hipFollow=rest.hip.x-far.hip.x,shoulderFollow=rest.shoulder.x-far.shoulder.x;
        // Start the grip with this paw already on a key. Its departure must
        // start at that key, including when both inputs arrive in one frame.
        cat.key('KeyL',true);cat.step(.19);
        cat.mouseMove(-75,10);cat.mouseButton(true,0);cat.key('KeyL',false);
        let previous=sample().hand,largest=0;
        for(let n=0;n<22;n++){
          cat.step(1/60);const here=sample().hand;
          largest=Math.max(largest,previous.distanceTo(here));previous=here;
        }
        const resumed=sample();cat.mouseButton(false,0);
        const air=Math.max(...f.map(frame=>{
          const chord=hold.hand.clone().sub(rest.hand),u=frame.hand.clone().sub(rest.hand).dot(chord)/chord.lengthSq();
          return rest.hand.y+chord.y*u-frame.hand.y;
        }));
        return {rigFrames,maxBoneError,peak,hipFollow,shoulderFollow,farGap:far.hand.distanceTo(far.mouse),body:rest.shoulder.x-hold.shoulder.x,lead:rest.shoulder.x-f[3].shoulder.x,
          pawEarly:rest.hand.distanceTo(f[3].hand),holding:hold.hand.distanceTo(hold.mouse),
          braceStep:rest.anchor.x-hold.anchor.x,braceLift:rest.anchor.y-Math.min(...f.map(s=>s.anchor.y)),
          heelDrift:Math.max(hold.heel.distanceTo(far.heel),hold.heel.distanceTo(dragEnd.heel)),braceDrift:hold.anchor.distanceTo(far.anchor),braceReturn:returned.anchor.distanceTo(rest.anchor),arc:air,
          drag:dragEnd.mouse.distanceTo(dragStart.mouse),duringDrag:dragEnd.mouse.distanceTo(dragEnd.hand),
          dragBody:dragEnd.shoulder.x-dragStart.shoulder.x,interruption:largest,resumed:resumed.hand.distanceTo(resumed.mouse),
          release:returned.hand.distanceTo(rest.hand),returnBody:returned.shoulder.distanceTo(rest.shoulder)};
      },coat);
      console.log(coat,JSON.stringify(r));
      if(coat==='inkpaw')assert(r.rigFrames>=80 && r.maxBoneError<.0001,'Blender reach must preserve both bone lengths');
      assert(r.peak<1.25 && r.farGap<2,coat+' exceeded its seated reach at the far corner');
      assert(r.hipFollow>8 && r.hipFollow<r.shoulderFollow && r.shoulderFollow>28,coat+' hips did not carry the shoulder');
      assert(r.body>12 && r.lead>r.pawEarly && r.arc>3,coat+' reaches with no weight transfer or lift');
      assert(r.heelDrift<2,coat+' slid its hind foot during the drag');
      assert(r.braceStep>10 && r.braceStep<36 && r.braceLift>2 && r.braceDrift<2 && r.braceReturn<2,coat+' did not replant its supporting paw');
      assert(r.holding<2 && r.duringDrag<2 && r.drag>4 && Math.abs(r.dragBody)>1.5,coat+' lost its mouse or support');
      assert(r.interruption<27 && r.resumed<3,coat+' snapped between a key and the held mouse');
      assert(r.release<3 && r.returnBody<3,coat+' failed to settle after the mouse was released');
    }
    const layouts=await page.evaluate(async()=>{
      const report=[];
      for(const layout of ['61','68','84','87','98','104','108']){
        cat.reset();cat.options({coat:'inkpaw',deskKit:{layout},persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=1e7;cat.step(.5);
        const node=name=>K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
        const screen=v=>{v.project(K.camera);return new THREE.Vector2(v.x*164,v.y*167);};
        const pad=()=>screen(node('ToeContact.R'));
        const length=()=>pad().distanceTo(screen(node('ForeUpper.R')));
        const neutral=length();
        cat.mouseMove(-1600,1600);cat.mouseButton(true,0);cat.step(.55);
        const ratio=length()/neutral;
        const a=K.keyboard.resolve('KeyA');
        cat.key('KeyA',true);
        for(let i=0;i<14 && !a.down;i++)cat.step(1/60);
        if(!a.down)throw Error(layout+' key did not land while the opposite paw held the mouse');
        const mouseGap=pad().distanceTo(screen(K.mouseProp.top(K.V())));
        const keyGap=screen(node('ToeContact.L')).distanceTo(screen(K.keyboard.keyTop(K.keyboard.resolve('KeyA'),K.V())));
        report.push({layout:K.keyboard.layout,ratio,mouseGap,keyGap});
        cat.key('KeyA',false);cat.mouseButton(false,0);
      }
      return report;
    });
    assert.deepEqual(layouts.map(r=>r.layout),['61','68','84','87','98','104','108']);
    for(const r of layouts)assert(r.ratio<1.25 && r.mouseGap<2 && r.keyGap<2,JSON.stringify(r));
    console.log('Layouts and simultaneous opposite-paw strike',layouts);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
