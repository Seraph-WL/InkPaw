// Inspect the actual desktop bones. A correct fingertip target alone won't
// catch a swivel to the other side of the elbow or a twisted thigh skin.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:480,height:490}});
    const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    const metrics = await page.evaluate(async()=>{
      Math.random=()=>.42;
      cat.freeze();
      cat.options({coat:'inkpaw',role:'both',sleepAfter:120,festival:false,tune:{nightOn:false}});
      await K.cat.art.pending;
      K.renderer.render=()=>{};
      const mesh=K.cat.art.mesh;
      const node=name=>mesh.getObjectByName(name);
      function reset(){
        cat.reset();
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
        cat.step(1);
      }
      reset();
      const elbows=['ForeLower.R','ForeLower.L'].map(node);
      const previous=elbows.map(bone=>bone.getWorldPosition(K.V()));
      const peakStep=[0,0];
      cat.mouseMove(-55,12);
      cat.mouseButton(true,0);
      for(let i=0;i<30;i++){
        cat.step(1/60);
        elbows.forEach((bone,index)=>{
          const current=bone.getWorldPosition(K.V());
          peakStep[index]=Math.max(peakStep[index],current.distanceTo(previous[index]));
          previous[index].copy(current);
        });
      }
      cat.mouseButton(false,0);
      cat.releaseInputs();
      reset();
      const orientation=bone=>bone.getWorldQuaternion(new THREE.Quaternion());
      const pelvis=node('Pelvis');
      const rest=orientation(pelvis);
      const relative=bone=>orientation(pelvis).invert().multiply(orientation(bone));
      const legs=['HindUpper.R','HindUpper.L','HindLower.R','HindLower.L'].map(node);
      const bind=legs.map(relative);
      const peakRotation=legs.map(()=>0);
      let rearFrames=0;
      cat.test('turnaround');
      for(let i=0;i<480;i++){
        cat.step(1/60);
        if(rest.angleTo(orientation(pelvis))<Math.PI*.95)continue;
        rearFrames++;
        legs.forEach((bone,index)=>{
          const angle=bind[index].angleTo(relative(bone));
          peakRotation[index]=Math.max(peakRotation[index],angle*180/Math.PI);
        });
      }
      // A small mouse move during side sleep waits for the planted pads
      // to release. Check both 30 Hz sampling phases of the same reach,
      // including the return after the short mouse hold expires.
      reset();
      cat.options({sleepAfter:.15});
      cat.step(22);
      const rolled=K.cat.art.rolling;
      cat.options({sleepAfter:120});
      cat.mouseMove(40,14);
      const frames=[],toe=node('ToeContact.R');
      let wakeStep=0,held=0;
      for(let i=0;i<96;i++){
        cat.step(1/60);
        const pair=elbows.map(bone=>bone.getWorldPosition(K.V()));
        if(i>=2)pair.forEach((elbow,j)=>{
          wakeStep=Math.max(wakeStep,elbow.distanceTo(frames[i-2][j]));
        });
        if(toe.getWorldPosition(K.V()).distanceTo(K.mouseProp.top(K.V()))<.01)held++;
        frames.push(pair);
      }
      return {peakStep,peakRotation,rearFrames,rolled,wakeStep,held};
    });
    console.log(JSON.stringify(metrics));
    assert(metrics.rolled>.95 && metrics.held>5,'Expected a full side nap followed by a mouse grip');
    assert(metrics.wakeStep<.22,'Elbow jumped on the way from side sleep to the mouse or back');
    assert(metrics.rearFrames>20,'Missing rear-facing hold');
    assert(metrics.peakStep[0]<.24 && metrics.peakStep[1]<.11,'Elbow jumped during mouse pickup');
    assert(metrics.peakRotation.every(a=>a<90),'Leg flipped relative to the pelvis during the turn');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
