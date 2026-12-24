// The lying spring can rebound after the cat is already upright. Start the
// next gesture on the first available frame without resetting the springs.
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const installProbe=require('./full-figure-review/contact-probe.cjs');

function checkRecovery(){
  const figure=K.cat.art.mesh,point=K.V();
  const height=name=>figure.getObjectByName(name).getWorldPosition(point).y;
  let frames=0;
  for(const meal of ['snack','drink'])for(const action of ['groom','cover']){
    const label=[K.cat.art.id,meal,action].join(' ');
    cat.releaseInputs();cat.reset();cat.step(.74);
    cat.test(meal);
    cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
    cat.step(2);
    if(!K.scene.getObjectByName('mealProp')?.visible || K.cat.lying.amount<.95)
      throw Error(label+' failed to reach the bowl');
    for(let i=0;cat.state.scene || cat.state.lying;i++){
      if(i>=8*60)throw Error(label+' failed to rise');
      cat.step(1/60);
    }
    const cover=action==='cover';
    if(cover)cat.setSecureInput(true);
    else cat.test(action);
    let raised=false;
    for(let i=1;i<=(cover?108:204);i++){
      if(cover && i===61)cat.setSecureInput(false);
      cat.step(1/60);
      const hits=probeContacts();
      if(hits.length)throw Error(label+' frame '+i+' '+hits.join(', '));
      raised||=height('ToeContact.L')>height('Mark.Mouth');
      frames++;
    }
    if(!raised)throw Error(label+' paw never reached the face');
  }
  return frames;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const pets=process.argv.includes('--all')?
      await page.evaluate(()=>['inkpaw',...Object.keys(K.catCoatArt.profiles)]):['inkpaw','white','maine'];
    let frames=0;
    for(const id of pets){
      await page.evaluate(async coat=>{
        cat.freeze();K.renderer.render=()=>{};
        cat.options({coat,role:'both',collar:'red',persist:false,festival:false,deskKit:{layout:'108'},tune:{nightOn:false}});
        await K.cat.art.pending;
        if(K.cat.art.id!==coat || K.cat.art.error)throw Error('Failed to select '+coat);
      },id);
      await page.evaluate(installProbe);
      frames+=await page.evaluate(checkRecovery);
    }
    console.log(pets.length,'cats,',frames,'frames of grooming and covering eyes after meals without paw intersections');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
