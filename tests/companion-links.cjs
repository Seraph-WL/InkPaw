// Run against the same local GLB as the native companion. No host input is needed.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:510,height:520}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await page.evaluate(()=>{
      cat.freeze();cat.options({language:'zh',inputMode:'exact',persist:true,festival:false,sleepAfter:2,
        musicEnabled:true,deskKit:{keyboard:'vinyl'},tune:{nightOn:false}});
      cat.memory(null);cat.reset();cat.step(.5);
      window.point=name=>K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
      window.totals=()=>[K.life.today().keys,K.life.mem.wardrobe.totalKeys,K.life.mem.wardrobe.activityFish];
    });
    const sample=async name=>{
      if(process.env.INKPAW_ACTION_PREVIEWS)await page.screenshot({
        path:path.join(process.env.INKPAW_ACTION_PREVIEWS,'link-'+name+'.png'),omitBackground:true
      });
    };
    const locked=await page.evaluate(()=>{
      cat.state.hit='pet';
      cat.key('KeyD',true);cat.step(.1);
      const before=cat.inspect().hints.length;
      const cap=K.keyboard.resolve('KeyD'),lit=cap.glow;
      for(const code of ['KeyZ','KeyX','KeyC','Space'])cat.key(code,true);
      const count=totals();
      cat.setSecureInput(true);
      const immediate=cat.inspect().hints.length;
      const remaining=[cap.glow,cap.depth,cap.glowHold];
      cat.key('KeyA',true);cat.mouseButton(true);cat.pet(true,20);
      cat.setAgent({state:'coding'});cat.setMusic({playing:true,title:'private'});
      cat.step(.55);
      const eye=point('Mark.Eyes').project(K.camera);
      const pads=['L','R'].map(side=>point('ToeContact.'+side).project(K.camera).sub(eye).toArray());
      return {before,immediate,lit,remaining,hit:cat.state.hit,count,after:totals(),pads,view:cat.inspect()};
    });
    assert.equal(locked.hit,'none','forget the host hit target when secure input takes over');
    assert(locked.before>0);assert.equal(locked.immediate,0);assert.deepEqual(locked.count,locked.after);
    assert(locked.lit>.5);assert.deepEqual(locked.remaining,[0,0,0]);
    assert.equal(locked.view.speech,'我没看哦');assert.equal(locked.view.links.phones,false);
    assert.equal(locked.view.hints.length,0);
    assert(locked.pads[0][0]>.05 && locked.pads[1][0]<-.05 && locked.pads.every(p=>Math.abs(p[1])<.10),JSON.stringify(locked.pads));
    await sample('secure');
    const unlocked=await page.evaluate(()=>{
      cat.setAgent({state:'idle'});cat.setMusic({playing:false});
      cat.step(1.6);const speech=cat.inspect().speech;
      cat.setSecureInput(false);cat.step(.3);const hold=cat.inspect().links.cover;
      cat.step(.7);return {speech,hold,view:cat.inspect()};
    });
    assert.equal(unlocked.speech,null);assert.equal(unlocked.hold,1);assert.equal(unlocked.view.links.cover,0);
    assert.equal(unlocked.view.hints.length,0);assert(!unlocked.view.tailKey);
    const music=await page.evaluate(()=>{
      cat.setMusic({playing:true,title:'稻香'});cat.step(.2);
      const title=cat.inspect().speech;
      const vinyl=K.scene.getObjectByName('vinylRecord'),angle=vinyl.rotation.y;
      cat.step(3.7);
      const heights=[];
      for(let i=0;i<7;i++){cat.step(.1);heights.push(point('ToeContact.L').y);}
      return {view:cat.inspect(),title,spin:vinyl.rotation.y-angle,delta:Math.max(...heights)-Math.min(...heights)};
    });
    assert.equal(music.title,'♪ 正在听：稻香');assert.equal(music.view.speech,null);
    assert(music.view.links.sway>.8 && music.view.links.phones && !music.view.asleep);
    assert(Math.abs(music.spin)>1);
    assert(music.delta>.06,'idle music should raise and lower a paw');
    await sample('music');
    const typing=await page.evaluate(()=>{
      cat.key('KeyJ',true);cat.step(.06);
      const key=K.keyboard.resolve('KeyJ').down,view=cat.inspect();
      cat.key('KeyJ',false);cat.step(.6);
      return {key,view};
    });
    assert(typing.key);assert.equal(typing.view.links.sway,0);
    assert(typing.view.links.phones);assert.equal(typing.view.hints[0].key,'KeyJ');
    const pause=await page.evaluate(()=>{
      cat.options({musicTitles:false,musicPhones:false,inputMode:'rhythm'});
      cat.setMusic({playing:true,title:'hidden'});cat.key('KeyF',true);cat.step(.1);
      const rhythm=cat.inspect();cat.options({inputMode:'paused'});
      const before=totals();cat.key('KeyF',true);cat.mouseButton(true);cat.setAgent({state:'coding'});cat.step(.8);
      return {before,after:totals(),rhythm,view:cat.inspect()};
    });
    assert.equal(pause.rhythm.speech,null);assert.equal(pause.rhythm.links.phones,false);
    assert.equal(pause.rhythm.hints.length,0);assert.deepEqual(pause.before,pause.after);
    assert(!pause.view.paws.L.down && !pause.view.paws.R.down && !pause.view.paws.L.onMouse);
    const coding=await page.evaluate(()=>{
      cat.options({inputMode:'exact',musicEnabled:false});cat.setAgent({state:'coding',tool:'example'});
      const before=totals(),keys=new Set(),sides=new Set();
      for(let i=0;i<40;i++){
        cat.step(.05);
        for(const [side,p] of Object.entries(cat.inspect().paws))if(p.down){keys.add(p.key);sides.add(side);}
      }
      const after=totals(),hints=cat.inspect().hints;
      cat.key('KeyG',true);cat.step(.06);
      const typed=K.keyboard.resolve('KeyG').down;
      cat.key('KeyG',false);cat.step(.75);cat.setAgent({state:'idle'});
      return {before,after,keys:[...keys],sides:[...sides].sort(),hints,typed,actual:totals()};
    });
    assert.deepEqual(coding.before,coding.after);assert(coding.keys.length>=2);assert.equal(coding.hints.length,0);
    assert.deepEqual(coding.sides,['L','R']);
    assert(coding.typed);assert.equal(coding.actual[0],coding.after[0]+1);
    for(const state of ['thinking','waiting','done','error']){
      const status=await page.evaluate(state=>{
        cat.setAgent({state});cat.step(.75);
        return {name:cat.inspect().links.agent,bell:K.scene.getObjectByName('agentBell')?.visible,
          raised:point('ToeContact.L').y>1.2,speech:cat.inspect().speech};
      },state);
      assert.equal(status.name,state);
      if(state!=='error')assert(status.raised);
      if(state==='waiting'||state==='done')assert(status.bell && status.speech);
      await sample(state);
    }
    assert.equal(await page.evaluate(()=>{cat.setAgent({state:'say',note:'OK'});return cat.inspect().speech;}),'OK');
    const zones=await page.evaluate(()=>{
      cat.setAgent({state:'idle'});cat.reset();
      const results={};
      for(const layout of Object.keys(DeskLayouts.names)){
        cat.options({inputMode:'rhythm',deskKit:{layout}});
        results[layout]=['KeyF','KeyJ','KeyA','KeyP'].map(code=>{
          cat.key(code,true);cat.step(.1);
          const view=cat.inspect(),hit=Object.entries(view.paws).find(([,p])=>p.down);
          cat.key(code,false);cat.step(.25);
          return [hit?.[0],hit?.[1].key,view.hints.length];
        });
      }
      return results;
    });
    for(const [layout,hits] of Object.entries(zones)){
      assert.deepEqual(hits.map(h=>h[0]),['R','L','R','L'],layout);
      assert.deepEqual(hits.slice(0,2),hits.slice(2),layout);
      assert(hits.every(h=>h[2]===0),layout);
    }
    const reminder=await page.evaluate(()=>{
      cat.reset();cat.options({inputMode:'exact',musicEnabled:true,tune:{nightOn:false,breakAfter:1}});
      cat.setMusic({playing:true});cat.key('KeyJ',true);
      cat.state.workStart=Date.now()-120000;cat.step(2);
      const held=!!cat.state.nag;
      cat.key('KeyJ',false);cat.step(2);
      return {held,released:!!cat.state.nag};
    });
    assert.deepEqual(reminder,{held:false,released:true});
    assert.deepEqual(errors,[]);
    console.log('Secure input, rhythm, pause, music, real-key priority and assistant gestures passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
