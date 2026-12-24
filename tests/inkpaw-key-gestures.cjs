// Partner pulses and the settings typo use the rig, never the host keyboard.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const {clock}=require('./full-figure-review/action-audit.cjs');
const probe=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');

function observe(){
  const art=K.cat.art,animate=art.animate;
  art.animate=f=>{window.sample=f;return animate(f);};
  K.renderer.render=()=>{};
  window.edges=0;
  window.webkit={messageHandlers:{cat:{postMessage(){edges++;}}}};
  for(const event of ['keydown','keyup'])addEventListener(event,()=>edges++);
  window.historyOfInput=()=>{
    const s=sample.state;
    return JSON.stringify([s.lastUserKey,s.lastKey,s.lastKeyUp,s.lastInputWall,s.strokes,s.typingBeats,
      s.backs,s.lastOops,s.mods.size,K.life.mem.wardrobe,K.life.mem.days,edges]);
  };
  window.checkKeyGaze=(name,i,key)=>{
    // Use the actual iris and eye line, including the offset of a number pad.
    const eye=art.mesh.getObjectByName('Iris.R');
    const morph=k=>eye.morphTargetInfluences[eye.morphTargetDictionary[k]];
    const gaze=morph('LookRight')-morph('LookLeft');
    const eyes=art.mesh.getObjectByName('Mark.Eyes').getWorldPosition(K.V()).project(K.camera);
    const dx=K.keyboard.keyTop(key,K.V()).project(K.camera).x-eyes.x;
    if(Math.abs(dx)>.06 && gaze*dx<=0)throw Error([name,i,key.code,dx,gaze].join(' '));
  };
  window.trace=(name,count)=>{
    const keys=[],sides=[];
    const history=historyOfInput(),prior=new Set();
    let mistake=false,look=0;
    for(let i=0;i<count;i++){
      if(K.deskPreview)advancePreview();else cat.step(1/60);
      const contact=Object.entries(sample.paws).filter(([,p])=>p.key?.down);
      for(const [side,paw] of contact){
        const {hits,gap}=probeStroke(paw.key);
        if(hits.length || !(gap<.012))throw Error([name,i,hits,gap].join(' '));
        if(!prior.has(paw.key)){
          keys.push(paw.key.code);sides.push(side);
          checkKeyGaze(name,i,paw.key);
        }
      }
      prior.clear();
      for(const [,paw] of contact)prior.add(paw.key);
      if(!K.deskPreview && cat.inspect().hints.length)throw Error('anonymous key label');
      look=Math.max(look,sample.gaze[1]);
      if(sample.state.act?.kind==='oops'){
        if(keys.at(-1)!=='Backspace')throw Error('reaction before correction');
        mistake=true;
      }
    }
    if(historyOfInput()!==history || prior.size)throw Error(name+' leaked input');
    if(name==='friendtyping' && (sides.join('')!=='LRLR' || mistake || look<.45))throw Error('missed reply '+sides);
    if(name==='oops' && (keys.length!==2 || !mistake || look<.45))throw Error('missed correction '+keys);
    return keys;
  };
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(()=>{
      cat.freeze();
      cat.options({privacy:false,persist:true,tune:{nightOn:false}});
      // Start one genuine press away from earning a reward.
      cat.memory({v:1,lastSeen:Date.now(),days:{},wardrobe:{totalKeys:PetRewards.step-1,owned:[]}});
    });
    await page.evaluate(probe);await page.evaluate(observe);
    const live=await page.evaluate(()=>{
      // A full blink hides the iris and zeroes its gaze morphs. Sample
      // the visible gaze on every layout and exercise closure separately.
      const reset=()=>{cat.reset();cat.state.nextBlink=Infinity;cat.step(.65);};
      const check=(test,why)=>{if(!test)throw Error(why);};
      const results={};
      for(const layout of ['61','104','108']){
        cat.options({deskKit:{layout}});
        reset();
        const idle=cat.state.lastInput;
        cat.test('friendtyping');
        results[layout]=trace('friendtyping',75);
        check(cat.state.lastInput===idle,'reset user idle time');
        // A physical shortcut reaches the key much sooner than its preview.
        reset();
        const ctrl=K.keyboard.resolve('ControlRight'),c=K.keyboard.resolve('KeyC');
        cat.key(ctrl.code,true);cat.step(.26);
        cat.key(c.code,true);
        for(let i=0;i<8 && !c.down;i++)cat.step(1/60);
        check(ctrl.down && c.down,'missed copy chord');
        checkKeyGaze('copy',layout,c);
        cat.key(c.code,false);cat.key(ctrl.code,false);
        cat.step(.45);

        reset();
        cat.key(ctrl.code,true);cat.step(.26);
        // The lid will be fully closed at contact, two 60 Hz frames later.
        cat.state.nextBlink=sample.t-.026;
        cat.key(c.code,true);
        for(let i=0;i<8 && !c.down;i++)cat.step(1/60);
        const iris=K.cat.art.mesh.getObjectByName('Iris.R');
        const blink=()=>iris.morphTargetInfluences[iris.morphTargetDictionary.Blink];
        check(ctrl.down && c.down && !iris.visible && blink()>.99,'missing closed copy '+layout);
        const target=K.keyboard.keyTop(c,K.V()).project(K.camera);
        const eyes=K.cat.art.mesh.getObjectByName('Mark.Eyes').getWorldPosition(K.V()).project(K.camera);
        check((target.x-eyes.x)*sample.gaze[0]>0,'lost gaze during blink '+layout);
        cat.step(.116);
        check(ctrl.down && c.down && iris.visible && blink()<.01,'failed to reopen '+layout);
        checkKeyGaze('copy after blink',layout,c);
        cat.key(c.code,false);cat.key(ctrl.code,false);
        cat.step(.45);
      }
      for(const age of [.08,.17,.27,.51,.66]){
        reset();cat.test('friendtyping');cat.step(age);
        const before=K.life.mem.wardrobe.totalKeys,key=K.keyboard.resolve('KeyQ');
        cat.key(key.code,true);cat.step(.09);
        check(key.down && !cat.state.keyGesture,'missed physical takeover '+age);
        cat.test('friendtyping');cat.step(.75);cat.test('friendtyping');cat.step(.18);
        check(key.down && !cat.state.keyGesture,'overrode held key');
        cat.key(key.code,false);cat.step(.5);
        check(!key.down && K.life.mem.wardrobe.totalKeys===before+1,'key held or counted twice');
      }
      const checkReturn=()=>{
        for(let i=0;i<54;i++){
          cat.step(1/120,120);
          const {hits}=probeStroke();
          check(!hits.length,'handoff '+i+' '+hits.join(','));
        }
      };
      cat.options({deskKit:{layout:'61'}});
      reset();check(K.requestCare('yarn'),'missing toy');cat.step(2.1,120);
      cat.key('Space',true);cat.key('Space',false);checkReturn();
      check(!K.shopItems.playing,'play ignored input');
      reset();cat.test('friendtyping');cat.step(.12,120);cat.mouseButton(true);
      checkReturn();cat.step(.25);cat.test('friendtyping');cat.step(.2);
      check(cat.inspect().paws.L.onMouse && !cat.state.keyGesture,'lost grip');
      cat.mouseButton(false);
      return results;
    });
    const settings=await browser.newPage({viewport:{width:1200,height:854}});
    settings.on('pageerror',e=>errors.push(e.message));
    await settings.addInitScript(clock);
    await settings.goto(pathToFileURL(path.join(web,'settings.html')).href);
    const frame=await (await settings.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure',null,{polling:50});
    await frame.evaluate(probe);await frame.evaluate(observe);
    await frame.evaluate(()=>{for(let i=0;i<9;i++)advancePreview();});
    await settings.locator('#more-actions').click();
    for(const name of ['friendtyping','oops']){
      await settings.locator('#preview-motion').selectOption(name);
      await frame.waitForFunction(name=>window.auditAction===name,name,{polling:20});
      console.log(name,await frame.evaluate(name=>trace(name,47),name));
    }
    await settings.locator('#preview-motion').selectOption('sitting');
    await frame.waitForFunction(()=>auditAction==='sitting',null,{polling:20});
    await settings.locator('#preview-motion').selectOption('oops');
    await frame.waitForFunction(()=>auditAction==='oops',null,{polling:20});
    const drops=()=>frame.evaluate(()=>{
      for(let i=0;i<14;i++)advancePreview();
      return K.scene.children.filter(c=>c.isSprite && c.visible && c.material.map===K.fxTexture('sweat')).length;
    });
    assert.equal(await drops(),1);
    await settings.locator('#preview-motion').selectOption('sitting');
    await frame.waitForFunction(()=>auditAction==='sitting',null,{polling:20});
    assert.equal(await drops(),0);
    // A returning mouse hand must be available to hold right Ctrl. The next
    // selection can also arrive while the previous key is still depressed.
    for(const [layout,prior,steps,next,letters] of [
      ['108','drag',25,'clipboard',['KeyC','KeyV']],['61','typing',56,'save',['KeyS']]]){
      await settings.evaluate(layout=>document.querySelector('#scene-mount iframe').contentWindow.postMessage({
        channel:'inkpaw.desk-preview.v1',kind:'look',
        value:{coat:'deepseekChan',deskKit:{layout},privacy:true}
      },'*'),layout);
      await frame.waitForFunction(layout=>K.cat.art.id==='deepseekChan' && K.keyboard.layout===layout,layout,{polling:30});
      await frame.evaluate(async()=>{
        await K.cat.art.pending;
        for(let i=0;i<12;i++)advancePreview();
      });
      await frame.evaluate(probe);
      for(const action of [prior,next]){
        await settings.locator('#preview-motion').selectOption(action);
        await frame.waitForFunction(id=>auditAction===id,action,{polling:20});
        if(action===prior)await frame.evaluate(n=>{for(let i=0;i<n;i++)advancePreview();},steps);
      }
      const reached=await frame.evaluate(letters=>{
        const keys=letters.map(k=>K.keyboard.resolve(k)),ctrl=K.keyboard.resolve('ControlRight');
        const seen=new Set();
        for(let i=0;i<50;i++){
          advancePreview();
          const {hits,gap}=probeStroke(ctrl);
          if(hits.length || ctrl.down && !(gap<.012))throw Error('shortcut '+i+' '+hits+' '+gap);
          for(const key of keys)if(key.down){
            if(!ctrl.down || !(probeStroke(key).gap<.012))throw Error('missed chord '+key.code);
            seen.add(key.code);
          }
        }
        if([ctrl,...keys].some(k=>k.down))throw Error('shortcut remained held');
        return [...seen];
      },letters);
      assert.deepEqual(reached,letters);
    }
    assert.deepEqual(errors,[]);
    console.log('Anonymous partner gestures and local takeover',live);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
