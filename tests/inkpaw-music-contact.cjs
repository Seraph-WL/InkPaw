// A planted toe marker can clear the case while the skinned toes cut into
// the nearest switch. Check both paws against the rendered meshes.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:460,height:470}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const results=await page.evaluate(async()=>{
      Math.random=()=>.42;
      cat.freeze();
      const results=[];
      for(const layout of ['auto','61','108']){
        cat.options({coat:'inkpaw',musicEnabled:true,collar:'red',deskKit:{layout,keyboard:layout==='auto'?'vinyl':'cream'},tune:{nightOn:false}});
        await K.cat.art.pending;
        cat.reset();
        cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
        K.renderer.render=()=>{};
        cat.step(.7);
        cat.setMusic({playing:true});
        let low=Infinity,high=-Infinity;
        const toe=K.cat.art.mesh.getObjectByName('ToeContact.L');
        for(let frame=0;frame<432;frame++){
          cat.step(1/60);
          const hits=probePawKeycaps();
          if(hits.length)throw Error(layout+' frame '+frame+' intersects caps: '+hits);
          const y=toe.getWorldPosition(K.V()).y;
          low=Math.min(low,y);high=Math.max(high,y);
        }
        results.push({layout,travel:high-low});
        cat.setMusic({playing:false,immediate:true});
      }
      return results;
    });
    for(const {layout,travel} of results)assert(travel>.10,layout+' lost the beat');
    console.log('1296 music frames without paw/keycap intersections',results);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
