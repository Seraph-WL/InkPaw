// Verify actual skinned contacts and head travel while both hands are busy.
// Run with --all for the entire gallery. The default covers each rig.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const contactProbe=require('./full-figure-review/contact-probe.cjs');

async function exercise(id){
  const root=K.cat.art.mesh,blue=id==='deepseekChan';
  const pin=name=>root.getObjectByName(name);
  const pads=['L','R'].map(s=>pin('ToeContact.'+s)),eyes=pin('Mark.Eyes');
  const w=K.V(),a=K.V(),b=K.V(),prev=K.V();
  function reset(){
    cat.releaseInputs();cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e7;
    cat.step(.65);
  }
  const label=action=>id+' '+action;
  function gap(target){
    return Math.min(...pads.map(p=>target.distanceTo(p.getWorldPosition(w))));
  }
  const stats={id,visits:0,contacts:0,peak:0,worstGap:0,checked:0};
  function check(action){
    if(blue)return;
    const hits=probeContacts();
    if(hits.length)throw Error(label(action)+' '+hits.join(','));
    stats.checked++;
  }

  // Releasing a click while rising from a rolled nap used to lose and
  // reacquire the mouse. One click produces one uninterrupted grip.
  reset();
  cat.test('sleeping');cat.step(4);
  cat.state.lying.landed-=19;cat.step(1.5);
  cat.mouseButton(true,0);
  let held=false,landed=false;
  for(let i=1;i<=121;i++){
    if(i===31)cat.mouseButton(false,0);
    cat.step(1/60);
    const active=cat.inspect().paws.L.onMouse;
    if(active && !held)stats.visits++;
    if(gap(K.mouseProp.top(a))<.01)landed=true;
    held=active;
  }
  if(stats.visits!==1 || held || !landed)throw Error(label('interrupted wake grip ')+[stats.visits,held,landed]);

  // A move toward the face belongs to the stroke. A new click after
  // releasing the cheek must still land while the nuzzle eases out.
  reset();
  cat.mouseMove(60,-8);cat.step(1/60);
  cat.pet(true,innerWidth/2);cat.step(.10);cat.pet(false);cat.step(.31);
  if(cat.inspect().paws.L.onMouse)throw Error(label('stale grip after petting'));
  if(K.cat.eyes.some(eye=>eye.closure<.8))throw Error(label('lost the quiet blink after a pat'));
  // A click, a short mouse move and a key can arrive while the cheek
  // is still leaning into the stroke. Watch the lids during the reach.
  for(const code of ['mouse','KeyG','Space']){
    reset();
    cat.pet(true,innerWidth/2);cat.step(.12);cat.pet(false);
    if(code==='mouse')cat.mouseMove(40,12);
    else cat.key(code,true);
    cat.step(1/60);
    if(K.cat.eyes.some(eye=>!(eye.closure>.4 && eye.closure<.9)))
      throw Error(label('eyelids snapped or stalled on '+code));
    cat.step(.13);
    if(K.cat.eyes.some(eye=>eye.closure>.2))throw Error(label('closed eyes reaching for '+code));
    if(code!=='mouse')cat.key(code,false);
  }
  for(const hold of [false,true]){
    reset();
    cat.pet(true,innerWidth/2);cat.step(hold?2.4:.8);cat.pet(false);
    cat.mouseButton(true,0);cat.step(.05);
    if(K.cat.eyes.some(eye=>eye.closure>.65))throw Error(label('late look after a long stroke'));
    if(!hold)cat.mouseButton(false,0);
    cat.step(.30);
    if(!cat.inspect().paws.L.onMouse || gap(K.mouseProp.top(a))>.001)
      throw Error(label('missed mouse after petting'));
    check('grip after petting');
    if(hold)cat.mouseButton(false,0);
    cat.step(.50);
    if(cat.inspect().paws.L.onMouse)throw Error(label('stuck grip after petting'));
  }

  // The inward stop leaves little space for the number pad. The far
  // diagonal needs both shoulders to move before pressing Escape.
  const reaches=[
    [1800,1600,'NumpadAdd'],[-1800,1600,'NumpadDecimal'],
    [1800,300,'NumpadEnter'],[-300,-45,'NumpadEnter'],
    [-1800,1600,'Escape'],[-320,-35,'KeyF']
  ];
  for(const [dx,dy,code] of reaches){
    reset();
    cat.mouseMove(dx,dy);cat.mouseButton(true,0);
    eyes.getWorldPosition(prev);
    let down=false;
    for(let frame=0;frame<73;frame++){
      if(frame===34)cat.key(code,true);
      if(frame===46)cat.key(code,false);
      cat.step(1/60);
      eyes.getWorldPosition(w);
      stats.peak=Math.max(stats.peak,w.distanceTo(prev));prev.copy(w);
      if(frame<34)continue;
      const cap=K.keyboard.resolve(code),mouse=K.mouseProp.top(a);
      stats.worstGap=Math.max(stats.worstGap,gap(mouse));
      if(cap.down){
        const top=K.keyboard.keyTop(cap,b);
        stats.worstGap=Math.max(stats.worstGap,gap(top));
        stats.contacts++;down=true;
      }
      if(frame<=62)check(code+' '+frame);
    }
    if(!down)throw Error(label('missing '+code));
    cat.mouseButton(false,0);
  }

  // Alternate fast strokes. On a held drag the reaching paw must leave
  // the other elbow outside the chest when both pads return home.
  for(const hold of [false,true]){
    reset();
    if(hold){cat.mouseButton(true,0);cat.mouseMove(-320,-35);}
    eyes.getWorldPosition(prev);
    const codes=['KeyD','Slash','KeyG','Space','KeyF','Backspace'];
    for(let i=0;i<155;i++){
      const code=codes[Math.floor(i/11)%codes.length];
      if(i<126 && i%11===0)cat.key(code,true);
      if(i<126 && i%11===5)cat.key(code,false);
      if(hold && i===90)cat.mouseButton(false,0);
      cat.step(1/60);
      eyes.getWorldPosition(w);
      stats.peak=Math.max(stats.peak,w.distanceTo(prev));prev.copy(w);
      if(hold && i>=110)check('release '+i);
    }
  }

  // A queued second strike can arrive before the wake spring has settled.
  // Check both paws, including contact with a neighbouring cap while the
  // next key is already travelling. Times below are in ticks at 60 Hz.
  if(!blue && id!=='spaniel'){
    const cases=[
      ['61','board',60,[['KeyL',0,6],['Semicolon',1,5],['Enter',3,6]]],
      ['61','sleeping',60,[['Slash',0,2],['KeyL',1,4],['KeyH',4,6]]],
      ['108','sleeping',60,[['Escape',0,4],['KeyJ',32,39]]],
      ['108','board',120,[['Enter',0,6],['KeyJ',3,5]]]
    ];
    for(const [layout,pose,hz,keys] of cases){
      cat.options({deskKit:{layout},persist:false});
      reset();cat.test(pose);cat.step(3.52);
      const caps=keys.map(([name])=>K.keyboard.resolve(name)),landed=new Set();
      let first=null;
      for(let i=0;i<hz;i++){
        for(const [name,start,end] of keys){
          if(i===start*hz/60 || i===end*hz/60)cat.key(name,i===start*hz/60);
        }
        cat.step(1/hz,hz);
        if(i<hz*.45)continue;
        const at=layout+' '+pose+' '+keys[0][0]+' '+hz+' Hz '+i;
        check(at);
        for(const cap of caps)if(cap.down){
          const {gap,hits}=probeStroke(cap);
          if(!(gap<.012) || hits.length)throw Error(label(at)+' '+gap+' '+hits.join(','));
          first??=i;landed.add(cap);
        }
      }
      if(landed.size!==keys.length || first!==(hz===60?39:77))throw Error(label('queued '+keys[0][0]+' '+hz+' Hz '+first+' '+landed.size));
    }
    // The long plume and an outer wrist cross twice while uncurling.
    // Check the real held modifier, including the return at high refresh.
    for(const [layout,pose,hz] of [['61','sleeping',60],['108','board',120]]){
      cat.options({deskKit:{layout},persist:false});
      reset();cat.test(pose);cat.step(3.52);
      const keys=[['ControlLeft',0,45],['Space',6,33]];
      const landed=new Set();
      for(let i=0;i<1.3*hz;i++){
        for(const [name,on,off] of keys){
          if(i===on*hz/60 || i===off*hz/60)cat.key(name,i===on*hz/60);
        }
        cat.step(1/hz,hz);
        const hits=probeTailContacts();
        if(hits.length)throw Error(label(layout+' '+pose+' wake chord '+hz+' Hz '+i+' '+hits));
        for(const [name] of keys)if(K.keyboard.resolve(name).down)landed.add(name);
        stats.checked++;
      }
      if(landed.size!==keys.length || keys.some(([key])=>K.keyboard.resolve(key).down))
        throw Error(label(layout+' '+pose+' lost Control or Space'));
    }
  }
  return stats;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}});
    await page.addInitScript(()=>{let n=1341;Math.random=()=>(n=n*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art?.mesh);
    const ids=await page.evaluate(()=>{
      cat.freeze();K.renderer.render=()=>{};
      return Object.keys(CatProfiles.names);
    });
    for(const id of process.argv.includes('--all')?ids:['inkpaw','ragdoll','spaniel','deepseekChan']){
      await page.evaluate(async id=>{
        cat.options({coat:id,role:'both',deskKit:{layout:'108'},persist:false,festival:false,
          inputMode:'exact',privacy:true,wardrobe:'none',collar:'none',sleepAfter:120,tune:{nightOn:false}});
        await K.cat.art.pending;
        if(K.cat.art.id!==id || K.cat.art.error)throw Error(id+' unavailable');
      },id);
      if(id!=='deepseekChan')await page.evaluate(contactProbe);
      const result=await page.evaluate(exercise,id);
      console.log(result.id,result.contacts,result.checked,result.peak.toFixed(4),result.worstGap.toFixed(5));
      assert(result.worstGap<.001,JSON.stringify(result));
      assert(result.peak<.18,JSON.stringify(result));
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
