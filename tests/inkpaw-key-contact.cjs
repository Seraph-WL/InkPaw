// Measure the bones and sole markers of the full character loaded by the desktop.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:360,height:368}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art);
    const rows = await page.evaluate(async () => {
      const rows=[];
      for (const code of ['KeyG','KeyQ','F1','Numpad1','NumpadEnter']) {
        cat.freeze();cat.reset();
        cat.options({coat:'inkpaw',inputMode:'exact',deskKit:{layout:'108'},persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;
        cat.step(.7);
        const model=K.cat.art.mesh;
        if(model.name!=='InkPawFullFigure')throw Error('Wrong character: '+model.name);
        const toes=['R','L'].map(side=>model.getObjectByName('ToeContact.'+side));
        const shoulders=['R','L'].map(side=>model.getObjectByName('ForeUpper.'+side));
        const cap=K.keyboard.resolve(code);
        function xy(world) {
          const v=world.clone().project(K.camera);
          return new THREE.Vector2(v.x*innerWidth/2,v.y*innerHeight/2);
        }
        const pos=node=>xy(node.getWorldPosition(K.V()));
        const home=toes.map(pos), shoulderStart=shoulders.map(pos);
        const head=model.getObjectByName('Head');
        let previousHead=pos(head), maxHeadStep=0;
        cat.key(code,true);
        let ticks=0;
        while(!cap.down && ticks<16){
          cat.step(1/60);ticks++;
          const headNow=pos(head);
          maxHeadStep=Math.max(maxHeadStep,headNow.distanceTo(previousHead));
          previousHead=headNow;
        }
        const paws=cat.inspect().paws;
        const side=paws.L.key===code?0:paws.R.key===code?1:-1;
        if(side<0)throw Error('No striking limb for '+code);
        const target=K.keyboard.keyTop(cap,K.V());
        const pad=toes[side].getWorldPosition(K.V());
        const error=xy(pad).distanceTo(xy(target));
        let support=pos(toes[1-side]).distanceTo(home[1-side]);
        const shoulderTravel=pos(shoulders[side]).distanceTo(shoulderStart[side]);
        const suffix=side===0?'R':'L';
        const elbow=pos(model.getObjectByName('ForeLower.'+suffix));
        const upper=pos(shoulders[side]).sub(elbow).normalize();
        const forearm=pos(model.getObjectByName('ForePaw.'+suffix)).sub(elbow).normalize();
        const elbowAngle=Math.acos(THREE.MathUtils.clamp(upper.dot(forearm),-1,1))*180/Math.PI;
        const down=!!cap.down;
        cat.key(code,false);
        for(let f=0;f<55;f++){
          cat.step(1/60);
          support=Math.max(support,pos(toes[1-side]).distanceTo(home[1-side]));
        }
        rows.push({code,ticks,down,error,support,shoulderTravel,elbowAngle,maxHeadStep,returned:pos(toes[side]).distanceTo(home[side]),up:!cap.down});
      }
      return rows;
    });
    console.table(rows);
    for(const r of rows){
      assert(r.down && r.up && r.ticks<=3,r.code+' failed to strike promptly and release');
      assert(r.error<3,r.code+' sole missed the cap by '+r.error+' px');
      assert(r.support<3,r.code+' support paw slid '+r.support+' px');
      assert(r.returned<3,r.code+' did not plant its paw again');
    }
    const far=rows.find(r=>r.code==='F1');
    assert(far.shoulderTravel>10,'shoulder did not participate in the far reach');
    assert(far.maxHeadStep<24,'head lunged in a single frame during the reach');
    assert(far.elbowAngle>115 && far.elbowAngle<150,'far reach lost the visible bend at contact');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
