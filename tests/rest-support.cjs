// Watch the live forepaw skin throughout each step, including the first
// queued keystroke. A valid final rest pose cannot detect a floating transfer.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const installProbe=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

function transition({pose,key}){
  cat.reset();
  cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
  cat.step(.74);cat.test(pose);
  let down=0,up=0,landed=false;
  const cap=K.keyboard.resolve(key);
  // Sample the whole roll, including the part previously skipped on
  // the way to the wake key. A single planted paw can mask a sliding one.
  const turning=pose==='sidelying';
  const wake=turning?174:114;
  const paws=turning?['L','R'].map(side=>K.cat.art.mesh.getObjectByName('ToeContact.'+side)):null;
  let anchors;
  for(let frame=0;frame<wake+66;frame++){
    if(frame===wake){
      if(!turning)cat.step(.7);
      else if(K.cat.art.rolling<.99)throw Error('did not finish rolling');
      if(K.cat.lying.amount<.9)throw Error('failed to settle');
      cat.key(key,true);cat.key(key,false);
    }
    if(frame)cat.step(1/60);
    const {hits,gap}=probeForeSupport();
    const distance=Math.min(...gap);
    if(turning && frame<wake && K.cat.art.rolling>0){
      const pos=paws.map(paw=>paw.getWorldPosition(K.V()));
      anchors??=pos;
      const drift=pos.map((v,i)=>v.distanceTo(anchors[i]));
      if(Math.max(...gap)>=.025 || Math.max(...drift)>.006){
        throw Error([K.cat.art.id,K.keyboard.layout,pose,frame,'paw moved',JSON.stringify({gap,drift})].join(' '));
      }
    }
    if(frame<wake)down=Math.max(down,distance);
    else {
      up=Math.max(up,distance);
      landed ||= cap.down;
    }
    if(hits.length || !(distance<.025)){
      throw Error([K.cat.art.id,K.keyboard.layout,pose,key,frame,JSON.stringify({hits,gap})].join(' '));
    }
  }
  if(!landed)throw Error('lost first key after '+pose);
  return {down,up};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:416,height:416}});
    await page.addInitScript(()=>{
      performance.now=()=>520;
      let seed=241;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const poses=['resting','sleeping','sidelying','board','drink','snack','stretch'];
    const pets=process.argv.includes('--all')?
      await page.evaluate(()=>Object.keys(CatProfiles.names).filter(id=>id!=='deepseekChan')):
      ['inkpaw','ragdoll','maine','spaniel'];
    for(const pet of pets){
      let down=0,up=0;
      for(const layout of ['61','108']){
        const id=await page.evaluate(async({pet,layout})=>{
          cat.freeze();K.renderer.render=()=>{};
          cat.options({coat:pet,festival:false,persist:false,deskKit:{layout},tune:{nightOn:false}});
          await K.cat.art.pending;
          if(K.keyboard.layout!==layout || K.cat.art.error)throw Error('failed to load '+pet+' / '+layout);
          return K.cat.art.id;
        },{pet,layout});
        assert.equal(id,pet);
        await page.evaluate(installProbe);
        for(const pose of poses){
          const key=layout==='61'?'KeyG':pose==='sleeping'?'ControlLeft':'Escape';
          const result=await page.evaluate(transition,{pose,key});
          down=Math.max(down,result.down);up=Math.max(up,result.up);
        }
      }
      console.log(pet,poses.length*2,'transitions, maximum support gap',down.toFixed(4),up.toFixed(4));
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
