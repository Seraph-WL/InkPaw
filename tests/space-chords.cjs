// Exercise the real input queue in both orders. A held modifier competes
// with the tail for the same row, even after the spacebar has sprung up.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const probe=require('./full-figure-review/contact-probe.cjs');

function exercise(id){
  const board=K.keyboard,art=K.cat.art;
  if(art.id!==id || art.error)throw Error('Failed to load '+id);
  const whale=id==='deepseekChan',pin=art.mesh.getObjectByName('TailContact');
  const point=K.V(),barTop=K.V(),contact=K.V(),local=new THREE.Matrix4();
  // A planted contact can look correct from above while the lower
  // foreleg bends past it. Inspect both the paw and the toe in depth.
  const wrist=K.V(),toe=K.V(),top=K.V();
  const paws=whale?[]:['L','R'].map(side=>[
    art.mesh.getObjectByName('ForePaw.'+side),art.mesh.getObjectByName('ToeContact.'+side)]);
  const result={id,frames:0,contacts:0,maxGap:0,maxBarGap:0,swings:0};
  // Layout, key, its down/up ticks, Space down/up ticks, optional sample
  // rate, optional idle wag phase or action and its age in seconds.
  // Keep the event timeline in units of 1/60 s at every frame rate.
  const cases=[
    ['61','MetaLeft',9,13,0,4],
    ['61','KeyZ',15,37,0,4],
    ['68','KeyA',9,13,0,4],
    ['84','AltLeft',0,39,4,10],
    ['87','KeyX',17,23,0,36],
    ['98','ControlLeft',9,13,0,4],
    ['104','KeyV',19,26,0,4],
    ['108','KeyC',9,13,0,4],
    ['108','Escape',15,31,0,4],
    ['61','MetaLeft',0,38,4,10,30]
  ];
  // A planted tail and a moving paw share the short bottom row.
  // At high refresh rates the first half of the lift is visible.
  if(!whale && id!=='spaniel')cases.push(
    ['61','MetaLeft',9,13,0,4,120],
    ['61','ControlLeft',9,17,0,4,120]);
  // The plume passes the elbow twice while the paw remains planted.
  // Sample the return between the 60 Hz ticks too.
  if(id==='maine' || id==='ragdoll')cases.push(
    ['61','KeyD',0,22,4,10],
    ['68','KeyD',0,4,0,4],
    ['61','KeyA',8,23,0,12,120],
    ['104','KeyW',8,23,0,12,120],
    ['84','MetaLeft',0,39,4,10],
    ['104','ControlLeft',0,39,9,15,120],
    ['108','KeyZ',0,39,17,23,120],
    // A thump and a modifier pull the plume between the hock and the
    // planted wrist. Catch both the first sweep and the half-tick return.
    ['61','MetaLeft',0,38,0,6,120,{action:'annoy',age:0}],
    ['108','ControlLeft',0,38,4,10,120,{action:'annoy',age:0}],
    ['108','ControlLeft',0,38,0,6,60,{action:'annoy',age:.21}],
    // Keep the forepaw on Ctrl until the plume clears the
    // keyboard. A brief stroke does not exercise the fully loaded pose.
    ['108','ControlLeft',0,68,4,56,120,{phase:0}]);
  // The thick brush can turn into its own inner curve while it unrolls
  // for the first beat, or while the final desk tap yields to Space.
  if(id==='maine' || id==='ragdoll')for(const age of [.04,.09,5.84,6.02,6.12,6.15]){
    cases.push(['108','ControlLeft',0,38,4,10,120,{action:'annoy',age}]);
  }
  // An extended tab reach can drop the plume onto a neighbouring cap.
  if(id==='golden' || id==='shaded')cases.push(
    ['87','Tab',0,4,0,4],
    ['98','KeyF',9,13,0,4]);
  // The dog's low ear fringes and the heel returning from a held key.
  if(id==='spaniel')cases.push(
    ['61','MetaLeft',0,39,9,15],
    ['61','Tab',0,4,0,4],
    ['104','CapsLock',0,22,4,10],
    ['108','KeyM',8,23,0,12],
    ['84','KeyB',0,39,17,23],
    ['98','MetaRight',0,39,17,23]);
  // Holding the right modifier shifts the torso over the base of the fin.
  if(whale)cases.push(
    ['108','ShiftRight',0,39,4,10],
    // The fingers and both flukes share the reach beside Space.
    ['108','KeyN',0,39,4,10],
    ['61','MetaRight',0,39,4,10],
    ['61','KeyN',9,17,0,4,120],
    ['108','KeyB',9,17,0,4,120],
    // The released cap must not catch the fingertip on its way up.
    ['61','ControlLeft',9,17,0,4,120],
    ['104','ControlLeft',0,39,9,15,120]);
  // A returning tail may brush a wrist for only half a tick. Repeat
  // these chords from opposite points of the seated wag.
  const phaseCase={
    linuGold:['61','MetaLeft',0,38,4,10,30],
    maine:['108','Escape',15,31,0,4,60],
    ragdoll:['104','ControlLeft',0,39,9,15,120]
  }[id];
  if(phaseCase)for(const phase of [.25,.75])cases.push([...phaseCase,{phase}]);
  // Interrupt the sweep as the hook travels behind the haunch. The
  // fur can clip the hip between ticks even with perfect key contact.
  if(!whale && id!=='spaniel')cases.push(
    ['61','MetaLeft',0,38,0,6,120,{action:'inkpawTail',age:.48}],
    ['61','ControlLeft',0,39,0,8,120,{action:'inkpawTail',age:.29}],
    ['68','ControlLeft',0,36,0,6,60,{action:'inkpawTail',age:.63}],
    ['84','AltLeft',0,38,0,6,30,{action:'inkpawTail',age:.39}],
    ['87','MetaLeft',0,36,0,6,60,{action:'inkpawTail',age:.52}],
    ['98','MetaLeft',0,35,0,8,60,{action:'inkpawTail',age:.87}],
    ['104','MetaLeft',0,40,0,8,60,{action:'inkpawTail',age:.48}],
    // At this point in the seated wag, rings 13–16 of the narrowest
    // long tail pass close together as the key rises under a held Ctrl.
    ['108','ControlLeft',0,39,0,8,120,{action:'inkpawTail',age:.39,phase:.72}],
    ['61','MetaLeft',0,42,0,8,60,{action:'inkpawTail',age:1.08}],
    ['61','MetaLeft',0,38,0,6,120,{action:'tail',age:.20,phase:.55}],
    ['61','MetaLeft',0,38,0,6,120,{action:'tail',age:.275,phase:.70}]);
  // A wide brush can bottom out behind the hock mid-wag even when
  // the tip lands correctly. Fix both the idle phase and clip time.
  if(id==='maine' || id==='ragdoll')for(const hz of [30,60,120]){
    cases.push(
      ['61','MetaLeft',0,42,0,8,hz,{action:'inkpawTail',age:1.32,phase:.86}],
      ['108','ControlLeft',0,42,0,8,hz,{action:'inkpawTail',age:.93,phase:.80}],
      // On wide layouts the end of the wag is close to the window
      // edge at take-off and again as the middle of the brush passes.
      ['104','MetaLeft',0,42,0,8,hz,{action:'inkpawTail',age:1.49,phase:.15}],
      ['108','ControlLeft',0,42,0,8,hz,{action:'inkpawTail',age:1.366,phase:0}]);
  }
  for(const [layout,code,on,off,start,end,hz=60,{action,age,phase}={}] of cases){
    cat.releaseInputs();cat.options({deskKit:{layout},persist:false});cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    if(phase!==undefined){
      // reset() records the frozen clock as lastInput. Let the actual
      // idle animation run up to the requested fraction of its cycle.
      // InkPaw uses the rig's base rate and has no breed override.
      const rate=id==='inkpaw'?1:K.catCoatArt.profiles[id].rate;
      const period=2*Math.PI/(1.7*rate);
      const delay=(period*phase-cat.state.lastInput-.7)%period;
      cat.step((delay+period)%period,30);
      cat.reset();
      cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    }
    cat.step(.7);
    const key=board.resolve(code),bar=board.resolve('Space');
    const thumping=action==='annoy';
    const plume=id==='maine' || id==='ragdoll';
    const sections=plume && end-start>=45 ? tailSections() : null;
    const seated=sections?.measure(posedVertices('Tail'));
    if(action){
      cat.test(action);
      cat.step(age,thumping?60:hz);
      if(!thumping && cat.state.act?.kind!==action)throw Error(id+' did not start '+action);
    }
    let struck=false,pressed=false,chord=false;
    for(let i=0;i<Math.max(off+18,end+26,45);i+=60/hz){
      if(i===start || i===end)cat.key('Space',i===start);
      if(i===on || i===off)cat.key(code,i===on);
      cat.step(1/hz,hz);
      const at=id+' '+layout+' '+code+' '+hz+' Hz tick '+i+(action?' '+action+' +'+age+'s':'')+
        (phase===undefined?'':' wag '+phase);
      if(bar.down){
        pressed=true;
        local.copy(board.group.matrixWorld).invert();
        pin.getWorldPosition(point).applyMatrix4(local);
        board.keyTop(bar,barTop).applyMatrix4(local);
        contact.set(point.x,barTop.y,point.z).applyMatrix4(board.group.matrixWorld);
        point.sub(barTop);
        if(Math.abs(point.x)>.0525*bar.w || Math.abs(point.z)>.066 || Math.abs(point.y)>.006){
          throw Error(at+' missed spacebar '+point.toArray());
        }
      }
      const {hits,gap,barGap}=probeStroke(key,bar.down?contact:null);
      if(!whale)hits.push(...probeTailContacts(true),...probeContacts());
      if(hits.length)throw Error(at+' '+hits.join(', '));
      if(sections){
        const shape=sections.measure(posedVertices('Tail'));
        const length=shape.length/seated.length,volume=shape.bulk/seated.bulk;
        if(!(length>.90 && length<1.16 && volume>.86 && volume<1.16)){
          throw Error(at+' changed the resting plume profile '+length+' '+volume);
        }
      }
      if(action){
        chord||=key.down && bar.down && (!thumping || cat.state.thumpPhase>0);
        for(const p of posedVertices('Tail')){
          const gap=p.y-board.group.position.y;
          if(!(gap>-.005))throw Error(at+' tail below desk '+gap);
          if(!(1-Math.abs(p.project(K.camera).x)>.012))throw Error(at+' cropped plume '+p.x);
        }
      }
      if(key.down){
        struck=true;result.contacts++;
        result.maxGap=Math.max(gap,result.maxGap);
        if(!(gap<.012))throw Error(at+' skin missed key by '+gap);
        let planted=false;
        board.keyTop(key,top);
        for(const [carpus,digit] of paws){
          digit.getWorldPosition(toe);
          if(toe.distanceTo(top)>.014)continue;
          planted=true;
          carpus.getWorldPosition(wrist);
          if(!(toe.z>wrist.z))throw Error(at+' curled the planted paw behind its wrist');
        }
        if(!whale && !planted)throw Error(at+' neither toe reached the pressed cap');
      }
      if(bar.down){
        result.maxBarGap=Math.max(barGap,result.maxBarGap);
        if(!(barGap<.012))throw Error(at+' tail missed bar by '+barGap);
      }
      result.frames++;
    }
    if(!struck || !pressed || key.down || bar.down)throw Error(id+' lost input on '+layout+' '+code);
    if(action && !chord)throw Error(id+' missing chord during '+action+' on '+layout+' '+code);
    result.swings++;
  }
  return result;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    const page=await browser.newPage({viewport:{width:480,height:490}});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const ids=await page.evaluate(()=>{
      cat.freeze();
      cat.options({inputMode:'exact',wardrobe:'none',collar:'none',privacy:true,festival:false,
        persist:false,sleepAfter:300,tune:{nightOn:false}});
      K.renderer.render=()=>{};
      return Object.keys(CatProfiles.names);
    });
    assert.equal(ids.length,19);
    const pets=process.argv.includes('--all')?ids:['inkpaw','maine','ragdoll','spaniel','deepseekChan'];
    const sizes=process.argv.includes('--sizes')?
      [null,{tail:.70,girth:.88},{tail:1.50,girth:1.18}]:[null];
    for(const id of pets)for(const size of sizes){
      const label=id+(size?' '+size.tail+' × '+size.girth:' original');
      await page.evaluate(async({id,size})=>{
        cat.options({coat:id});
        await K.cat.art.pending;
        if(!size)return;
        const definition=K.cat.currentDefinition(id);
        definition.shape={...definition.shape,...size};
        cat.options({coat:'custom',custom:{definition}});
        await K.cat.art.pending;
      },{id,size});
      await page.evaluate(probe);
      const result=await page.evaluate(exercise,id).catch(e=>{throw Error(label+' '+e.message);});
      console.log(label,JSON.stringify(result));
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
