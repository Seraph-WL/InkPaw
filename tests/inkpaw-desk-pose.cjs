// Front camera checks for the distinction between a yawn and a wash. Also
// measure the reach at the contact frame, not just the final planted pose.
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:480,height:490}});
    await page.addInitScript(()=>{Math.random=()=>.42;});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art?.mesh?.name==='InkPawFullFigure');
    const report=await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',role:'both',festival:false,sleepAfter:120,tune:{nightOn:false}});
      await K.cat.art.pending;
      const figure=K.cat.art.mesh;
      const point=name=>figure.getObjectByName(name).getWorldPosition(K.V());
      const pixel=v=>v.project(K.camera).multiply(K.V(innerWidth/2,innerHeight/2,0));
      const reset=()=>{
        cat.releaseInputs();cat.reset();
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
        cat.step(.8);
      };
      reset();
      K.renderer.render=()=>{};
      const result={};
      for(const action of ['yawn','groom']){
        reset();cat.test(action);
        let high=-Infinity,min=Infinity,open=0;
        for(let i=0;i<180;i++){
          cat.step(1/60);
          const toe=pixel(point('ToeContact.L')),lip=pixel(point('Mark.Mouth'));
          if(action==='yawn'){
            const mouth=figure.getObjectByName('Mouth');
            if(mouth.morphTargetInfluences[mouth.morphTargetDictionary.Open]<.6)continue;
            open++;
          }
          high=Math.max(high,toe.y-lip.y);min=Math.min(min,toe.distanceTo(lip));
        }
        result[action]={high,min,open};
      }
      reset();cat.key('F1',true);
      let flare=0,landed=0;
      for(let i=0;i<20;i++){
        cat.step(1/60);
        const [upper,e,w,toe]=['ForeUpper','ForeLower','ForePaw','ToeContact'].map(n=>point(n+'.L'));
        if(toe.distanceTo(K.keyboard.keyTop(K.keyboard.resolve('F1'),K.V()))>.002)continue;
        const line=new THREE.Line3(pixel(upper),pixel(w));
        pixel(e);
        flare=Math.max(flare,line.closestPointToPoint(e,true,K.V()).distanceTo(e)/line.distance());
        landed++;
      }
      result.strike={flare,landed};
      reset();cat.mouseMove(-30,15);cat.mouseButton(true,0);
      cat.step(.45);
      let worst=0;
      for(let i=0;i<60;i++){
        if(i%6===0)cat.mouseMove(38*Math.cos(i/9),20*Math.sin(i/9));
        cat.step(1/60);
        worst=Math.max(worst,point('ToeContact.R').distanceTo(K.mouseProp.top(K.V())));
      }
      result.gripError=worst;
      return result;
    });
    console.log(JSON.stringify(report));
    assert(report.yawn.open>=8 && report.yawn.high<0 && report.yawn.min>28,'paw masks open mouth');
    assert(report.groom.min<15 && report.groom.high>10,'wash missed mouth or cheek');
    assert(report.strike.landed>=14 && report.strike.flare<.15,'F1 contact or elbow drift');
    assert(report.gripError<.005,'grip missed the moving shell');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
