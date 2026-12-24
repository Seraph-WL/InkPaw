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
    await page.addInitScript(()=>{let seed=420;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art?.mesh?.name==='InkPawFullFigure');
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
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
      const head=figure.getObjectByName('Head');
      const neutral=head.quaternion.clone(),lipHeight=point('Mark.Mouth').y;
      let tilt=0,lift=0,closure=1;
      for(const action of ['yawn','groom']){
        reset();cat.test(action);
        let high=-Infinity,min=Infinity,open=0;
        for(let i=0;i<180;i++){
          cat.step(1/60);
          const toe=pixel(point('ToeContact.L')),lip=pixel(point('Mark.Mouth'));
          if(action==='yawn'){
            const mouth=figure.getObjectByName('Mouth');
            if(mouth.morphTargetInfluences[mouth.morphTargetDictionary.Open]<.6)continue;
            tilt=Math.max(tilt,neutral.angleTo(head.quaternion));
            lift=Math.max(lift,point('Mark.Mouth').y-lipHeight);
            for(const side of ['L','R']){
              const eye=figure.getObjectByName('Eye.'+side);
              closure=Math.min(closure,eye.morphTargetInfluences[eye.morphTargetDictionary.Blink]);
            }
            open++;
          }
          high=Math.max(high,toe.y-lip.y);min=Math.min(min,toe.distanceTo(lip));
        }
        result[action]={high,min,open};
      }
      Object.assign(result.yawn,{tilt,lift,closure});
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
      // Screen left corresponds to the cat's anatomical right. A plain
      // mouse move (no held button) should survive a free-paw keystroke.
      for(const grip of [false,true]){
        reset();
        const home=point('ToeContact.R');
        if(grip){cat.cursor(30,300);cat.mouseMove(-60,15);cat.step(.25);}
        cat.key('KeyK',true);
        let support=0,strike=0;
        for(let i=1;i<=12;i++){
          cat.step(.01);
          const expected=grip ? K.mouseProp.top(K.V()) : home;
          support=Math.max(support,point('ToeContact.R').distanceTo(expected));
          if(i>=5)strike=Math.max(strike,point('ToeContact.L').distanceTo(K.keyboard.keyTop(K.keyboard.resolve('KeyK'),K.V())));
        }
        if(grip){
          // The IK target can be exact even when the pad hangs off the shell.
          K.scene.updateMatrixWorld(true);
          const toe=point('ToeContact.R');
          const pad=window.posedVertices('Foreleg.R').filter(v=>v.distanceTo(toe)<.16);
          const center=pad.reduce((sum,v)=>sum.add(v),K.V()).divideScalar(pad.length);
          const crown=K.mouseProp.group.localToWorld(K.V(0,.10,0));
          result.padOffset=pixel(center).distanceTo(pixel(crown));
        }
        const span=Math.abs(point('ToeContact.R').x-point('ToeContact.L').x);
        cat.key('KeyK',false);cat.step(.55);
        result[grip?'mouseK':'keyK']={support,strike,span,released:!cat.inspect().paws.L.onMouse};
      }
      for(const pose of ['resting','sleeping','board']){
        reset();cat.test(pose);cat.step({resting:1.8,sleeping:5,board:2.6}[pose]);
        const eyeHeight=pixel(point('Mark.Eyes')).y;
        const angles=['L','R'].map(side=>{
          const arm=point('ForePaw.'+side).sub(point('ForeLower.'+side));
          return Math.atan2(Math.abs(arm.y),arm.z)*180/Math.PI;
        });
        // Measure the projected coat too. Level forearms can still read as
        // pillars when the paws point straight along the camera axis.
        K.scene.updateMatrixWorld(true);
        const high=name=>Math.max(...window.posedVertices(name).map(v=>pixel(v).y));
        const hump=Math.max(...['Torso','Haunch.L','Haunch.R','Tail'].map(high))-high('Head Mesh');
        const tuck=['L','R'].map(side=>(point('ForePaw.'+side).x-point('ToeContact.'+side).x)*(side==='L'?1:-1));
        result[pose]={eyeHeight,pelvis:point('Pelvis').y,spine:point('Spine').y,angles,hump,tuck};
      }
      return result;
    });
    console.log(JSON.stringify(report));
    assert(report.yawn.open>=8 && report.yawn.high<0 && report.yawn.min>28,'paw masks open mouth');
    assert(report.yawn.tilt>=.24 && report.yawn.tilt<=.32 && report.yawn.lift>.1 && report.yawn.closure>.95,
      'yawn should lift the muzzle and squeeze both eyes shut');
    assert(report.groom.min<15 && report.groom.high>10,'wash missed mouth or cheek');
    assert(report.strike.landed>=14 && report.strike.flare<.15,'F1 contact or elbow drift');
    assert(report.gripError<.005,'grip missed the moving shell');
    assert(report.padOffset<2,'visible pad missed the mouse crown on K');
    for(const chord of [report.keyK,report.mouseK]){
      assert(chord.support<.005 && chord.strike<.002 && chord.released,'K displaced the supporting paw or missed contact');
    }
    assert(report.keyK.span<.55 && report.mouseK.span<1.84,'paws spread too far on K');
    assert(report.resting.eyeHeight-report.sleeping.eyeHeight>6,'alert chin did not settle into the desk nap');
    for(const pose of [report.resting,report.sleeping,report.board]){
      assert(pose.hump<11,'back or haunches tower above the head in front view');
      assert(pose.tuck.every(x=>x>.04),'wrists should frame the tucked paws');
      assert(pose.pelvis<.52 && pose.spine<.58,'hindquarters too high');
      assert(pose.angles.every(deg=>deg<11),'forearms should lie forward, nearly level');
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
