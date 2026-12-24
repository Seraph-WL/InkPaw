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
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await page.evaluate(()=>{
      cat.freeze();cat.options({language:'zh',inputMode:'exact',persist:true,festival:false,sleepAfter:2,
        musicEnabled:true,deskKit:{keyboard:'vinyl'},tune:{nightOn:false}});
      cat.memory(null);cat.reset();cat.step(.5);
      window.point=name=>K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
      window.notes=()=>K.scene.children.filter(o=>o.name.startsWith('musicNote.') && o.visible && o.material.opacity>.45);
      window.totals=()=>[K.life.today().keys,K.life.mem.wardrobe.totalKeys,K.life.mem.wardrobe.activityTiles];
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
    assert.equal(await page.evaluate(()=>notes().length),0);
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
      cat.options({wardrobe:'topOffice',musicHeadphones:'phonesBloom',wardrobeOwned:['phonesBloom']});
      const before=totals();
      cat.setMusic({playing:true,title:'稻香'});cat.step(.2);
      const pickup=notes().length;
      const phones=K.scene.getObjectByName('musicHeadphones');
      const hat=K.cat.hatVisible;
      const title=document.querySelector('#music-line').textContent;
      const vinyl=K.scene.getObjectByName('vinylRecord'),angle=vinyl.rotation.y;
      const glyphs=new Set(),inks=new Set(),counts=[];
      for(let tick=0;tick<37;tick++){
        cat.step(.1);
        counts.push(notes().length);
        for(const note of notes()){
          if(glyphs.has(note.name))continue;
          glyphs.add(note.name);
          // Read the painted note body, not antialiasing or its paper border.
          const c=note.material.map.image, pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          const fills=new Map();
          for(let i=0;i<pixels.length;i+=4){
            const [r,g,b,a]=pixels.subarray(i,i+4);
            if(a<255 || Math.max(r,g,b)-Math.min(r,g,b)<65)continue;
            const key=(r<<16)|(g<<8)|b;
            fills.set(key,(fills.get(key)||0)+1);
          }
          const dominant=[...fills].sort((a,b)=>b[1]-a[1])[0];
          if(dominant?.[1]>300)inks.add(dominant[0]);
        }
      }
      const heights=[];
      for(let i=0;i<7;i++){cat.step(.1);heights.push(point('ToeContact.L').y);}
      return {view:cat.inspect(),title,pickup,hat,before,after:totals(),style:phones.userData.style,
        counts,glyphs:glyphs.size,inks:inks.size,spin:vinyl.rotation.y-angle,delta:Math.max(...heights)-Math.min(...heights)};
    });
    assert.equal(music.title,'稻香');assert.equal(music.view.speech,null);
    assert(music.view.links.sway>.8 && music.view.links.phones && !music.view.asleep);
    assert(Math.abs(music.spin)>1);
    assert(music.delta>.06,'idle music should raise and lower a paw');
    assert.equal(music.pickup,2);
    assert.equal(music.glyphs,4);assert.equal(music.inks,4);
    assert(music.counts.every(n=>n>=2 && n<=4) && music.counts.includes(4),JSON.stringify(music.counts));
    assert.equal(music.style,'phonesRetro','a shared preview must not unlock a paid style');
    assert(!music.hat);
    assert.deepEqual(music.before,music.after);
    await sample('music');
    const typing=await page.evaluate(()=>{
      cat.key('KeyJ',true);cat.step(.06);
      const key=K.keyboard.resolve('KeyJ').down,view=cat.inspect();
      cat.key('KeyJ',false);cat.step(.6);
      return {key,view};
    });
    assert(typing.key);assert.equal(typing.view.links.sway,0);
    assert(typing.view.links.phones);assert.equal(typing.view.hints[0].key,'KeyJ');
    const duet=await page.evaluate(()=>{
      // Compare two complete bars with the same phase while idle and typing.
      // Any skipped beat, shortened trail or smaller glyph will change a frame.
      const keys=['KeyD','KeyJ','Space','KeyF'];
      const trace=typing=>{
        const frames=[];
        for(let i=0;i<144;i++){
          const code=keys[Math.floor(i/6)%keys.length];
          if(typing && i%6===0)cat.key(code,true);
          if(typing && i%6===2)cat.key(code,false);
          cat.step(1/30);
          frames.push(notes().map(n=>[n.name,n.userData.side,
            Math.round(n.scale.x*1000),Math.round(n.material.opacity*1000)]));
        }
        return frames;
      };
      cat.step(1.5);
      const idle=trace(false),typing=trace(true);
      return {mismatch:typing.findIndex((frame,i)=>JSON.stringify(frame)!==JSON.stringify(idle[i])),
        counts:[...new Set(typing.map(frame=>frame.length))].sort(),
        both:typing.every(frame=>new Set(frame.map(n=>n[1])).size===2)};
    });
    assert.deepEqual(duet,{mismatch:-1,counts:[3,4],both:true});
    const outro=await page.evaluate(()=>{
      cat.step(1.88);
      const phones=K.scene.getObjectByName('musicHeadphones');
      const before=notes(),ink=before.map(n=>n.material.opacity);
      cat.setMusic({playing:false});cat.step(.135);
      const alpha=phones.getObjectByName('Headband').material.opacity;
      const fading=before.every((n,i)=>!n.visible || n.material.opacity<ink[i]);
      const visible=phones.visible && !cat.inspect().links.playing;
      cat.setMusic({playing:true});cat.step(.25);
      const back=phones.visible && phones.getObjectByName('Headband').material.opacity===1;
      return {alpha,fading,visible,back,count:before.length};
    });
    assert(outro.alpha>.3 && outro.alpha<.8 && outro.fading && outro.visible && outro.back && outro.count>=2,JSON.stringify(outro));
    const stopped=await page.evaluate(()=>{
      cat.options({wardrobe:'birthday'});cat.step(.12);
      const hidden=!K.cat.hatVisible;
      cat.setMusic({playing:false});cat.step(.36);
      const restored=K.cat.hatVisible && K.cat.outfit.kind==='birthday';
      const count=notes().length,phones=K.scene.getObjectByName('musicHeadphones').visible;
      cat.options({wardrobe:'none'});
      return {hidden,restored,count,phones};
    });
    assert.deepEqual(stopped,{hidden:true,restored:true,count:0,phones:false});
    const cut=await page.evaluate(()=>{
      cat.setMusic({playing:true});cat.step(.44);
      cat.setMusic({playing:false});cat.step(.04);
      cat.options({musicEnabled:false});cat.step(.016);
      const visible=K.scene.getObjectByName('musicHeadphones').visible;
      cat.options({musicEnabled:true});
      return [visible,notes().length];
    });
    assert.deepEqual(cut,[false,0],'turning off the setting must cut off a fading track');
    const pause=await page.evaluate(()=>{
      cat.options({musicDisplay:'notes',musicPhones:false,inputMode:'rhythm'});
      cat.setMusic({playing:true,title:'hidden'});cat.key('KeyF',true);cat.step(.1);
      const rhythm=cat.inspect();cat.options({inputMode:'paused'});
      const before=totals();cat.key('KeyF',true);cat.mouseButton(true);cat.setAgent({state:'coding'});cat.step(.8);
      return {before,after:totals(),rhythm,view:cat.inspect()};
    });
    assert.equal(await page.evaluate(()=>notes().length),0);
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
        const specs=K.scene.getObjectByName('readingGlasses');
        return {name:cat.inspect().links.agent,glasses:specs?.visible,tilt:specs?.rotation.z,
          cup:K.cup.group.visible,paw:point('ToeContact.R').distanceTo(K.cup.group.position),
          flag:K.scene.getObjectByName('agentFlag')?.visible,
          confetti:K.scene.getObjectByName('agentConfetti')?.children.length,speech:cat.inspect().speech};
      },state);
      assert.equal(status.name,state);
      assert.equal(status.glasses,state!=='done');
      if(state==='waiting')assert(status.speech && (status.cup?status.paw<.45:status.flag));
      if(state==='done')assert(status.speech && status.confetti===10);
      if(state==='error')assert(Math.abs(status.tilt+8*Math.PI/180)<1e-5);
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
    const drops=await page.evaluate(()=>{
      cat.reset();cat.options({inputMode:'rhythm',persist:true});
      const draw=PetRewards.draw,events=[];
      PetRewards.draw=(...args)=>{events.push(args);return draw(...args);};
      try {
        cat.memory({v:1,days:{},wardrobe:{totalKeys:298}});
        for (const code of ['KeyQ','KeyJ']) {cat.key(code,true);cat.key(code,false);}
        return {events,day:K.life.today(),wallet:K.life.shop()};
      } finally {PetRewards.draw=draw;}
    });
    assert.deepEqual(drops.events,[['keys']]);
    assert.equal(drops.wallet.balance,1);
    assert.deepEqual(Object.keys(drops.day.glyphs[0]).sort(),['ch','rare','source']);
    assert(!/KeyQ|KeyJ/.test(JSON.stringify(drops.day)));
    assert.deepEqual(errors,[]);
    console.log('Secure input, rhythm, pause, music, real-key priority and assistant gestures passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
