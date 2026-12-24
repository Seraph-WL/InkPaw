// Verify the actual tip through the transition. A shot of the fully pressed
// bar alone cannot catch a one-frame return to the idle tail during a pat.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const contacts=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

function handoff(id){
  const art=K.cat.art,key=K.keyboard,bar=key.resolve('Space');
  const point=K.V(),screen=K.V(),top=K.V();
  const stats={id,inputs:0,frames:0,margin:1,step:0,gap:0};
  const whale=id==='deepseekChan';
  const fluke=whale && art.mesh.getObjectByName('Fluke Mesh');
  const trials=[['sleeping',5],['sleeping',5,true],['sidelying',4.2],
    ['annoy',.78],['annoy',1.45],['board',4.3],['drink',3.1],['sleeping',.52]];
  if(art.id!==id || art.error)throw Error('Failed to load '+id);
  for(const [action,seconds,roll] of trials){
    cat.releaseInputs();
    cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    cat.step(1);
    cat.test(action);
    if(roll){
      cat.step(4);
      cat.state.lying.landed-=19;
    }
    cat.step(seconds);
    const start=K.cat.tailTip(K.V());
    let pressed=false;
    cat.key('Space',true);cat.key('Space',false);
    for(let i=1;i<=124;i++){
      cat.step(1/60);
      K.scene.updateMatrixWorld(true);
      const fail=reason=>{throw Error([id,action,seconds,roll?'roll':'',i,reason].join(' '));};
      const tip=K.cat.tailTip(point),step=start.distanceTo(tip);
      if(!(step<.315))fail('tail jump '+step);
      stats.step=Math.max(stats.step,step);
      start.copy(tip);
      // During the tuck and unroll the outer coat can leave the panel
      // even with the contact marker several pixels inside the frame.
      let floor=Infinity,margin=1;
      function sample(v){
        const x=screen.copy(v).project(K.camera).x;
        margin=Math.min(margin,1-Math.abs(x));
        floor=Math.min(floor,v.y-key.group.position.y);
      }
      if(whale){
        const {hits}=probeStroke();
        if(hits.length)fail(hits.join(', '));
        for(let j=0;j<fluke.geometry.attributes.position.count;j++){
          sample(fluke.boneTransform(j,point).applyMatrix4(fluke.matrixWorld));
        }
      }else{
        const hits=probeTailContacts();
        if(hits.length)fail(hits.join(', '));
        for(const v of posedVertices('Tail'))sample(v);
      }
      if(!(floor>-.005))fail('below desk '+floor);
      if(!(margin>.012))fail('cropped tail '+margin);
      stats.margin=Math.min(stats.margin,margin);
      if(bar.down){
        key.keyTop(bar,top);
        const gap=Math.abs(start.y-top.y);
        if(!(gap<.012 && Math.abs(start.x-top.x)<bar.w*.053 && Math.abs(start.z-top.z)<.065))fail('missed key '+gap);
        stats.gap=Math.max(stats.gap,gap);
        pressed=true;
      }
      stats.frames++;
    }
    if(!pressed || bar.down || cat.state.asleep)throw Error(id+' did not complete '+action+' to Space');
    stats.inputs++;
  }
  return stats;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    await page.addInitScript(()=>{
      let seed=241;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const roster=await page.evaluate(()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',inputMode:'exact',wardrobe:'none',privacy:true,festival:false,
        persist:false,sleepAfter:300,tune:{annoyOn:true,nightOn:false}});
      K.renderer.render=()=>{};
      return Object.keys(CatProfiles.names);
    });
    assert.equal(roster.length,19);
    for(const id of roster){
      await page.evaluate(async id=>{
        cat.options({coat:id});
        await K.cat.art.pending;
      },id);
      await page.evaluate(contacts);
      console.log(await page.evaluate(handoff,id));
    }
    // This combination has the longest sideways sweep of the fluke.
    await page.evaluate(async()=>{
      cat.options({coat:'deepseekChan',deskKit:{layout:'61'}});
      await K.cat.art.pending;
      const definition=K.cat.currentDefinition('deepseekChan');
      definition.shape={...definition.shape,tail:1.5,girth:1.18};
      cat.options({coat:'custom',custom:{definition}});
      await K.cat.art.pending;
    });
    await page.evaluate(contacts);
    console.log('61 large fluke',await page.evaluate(handoff,'deepseekChan'));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
