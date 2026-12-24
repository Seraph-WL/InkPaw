const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:380,height:390}});
    await page.addInitScript(()=>{
      let seed=914307;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(process.env.INKPAW_TEST_WEB||path.join(__dirname,'../companion/web'),'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    const measure=async stress=>{
      cat.freeze();cat.reset();
      // Keep typing for the full stress run. After 30 seconds the automatic
      // slam would turn both forearms towards the camera as they lift the board.
      // inkpaw-paw-transitions checks that grip, lift and recovery separately.
      cat.options({coat:'inkpaw',deskKit:{layout:'108'},privacy:false,keySound:'mechanical',persist:true,
        tune:{slamOn:false}});
      await K.cat.art.pending;
      cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e8;
      cat.step(.65);
      const figure=K.cat.art.mesh;
      if(figure?.name!=='InkPawFullFigure')throw Error('Full InkPaw GLB did not load');
      const chains=['R','L'].map(s=>['ForeUpper','ForeLower','ForePaw','ToeContact'].map(n=>figure.getObjectByName(n+'.'+s)));
      const points=chain=>chain.map(b=>b.getWorldPosition(K.V()));
      const lengths=p=>p.slice(1).map((v,i)=>v.distanceTo(p[i]));
      const bind=chains.map(chain=>lengths(points(chain)));
      const rest=chains.map(chain=>points(chain)[3]);
      // In the front camera a resting elbow should sit close to the line
      // from its shoulder to its wrist. The old pose formed a wide W.
      function checkSupport(joints){
        if(joints[1].z>=Math.min(joints[0].z,joints[2].z))throw Error('Resting elbow folded forward');
        const [a,e,w]=joints.map(v=>v.project(K.camera));
        const dx=(w.x-a.x)*innerWidth,dy=(w.y-a.y)*innerHeight;
        const ex=(e.x-a.x)*innerWidth,ey=(e.y-a.y)*innerHeight;
        const flare=Math.abs(ex*dy-ey*dx)/(dx*dx+dy*dy);
        if(!(flare<=.045))throw Error('Supporting elbow flares outside the ribs');
        return flare;
      }
      for(let i=0;i<8;i++){
        for(const chain of chains)checkSupport(points(chain));
        cat.step(.4);
      }
      // Slide relative to the ribcage, independent of how far the whole cat leans.
      const chest=figure.getObjectByName('Chest');
      const blades=chains.map(([upper])=>upper.parent);
      if(blades.some((bone,i)=>bone.name!=='Scapula.'+['R','L'][i] || bone.parent!==chest))
        throw Error('The upper legs must attach to separate shoulder blades');
      const bladeInChest=bone=>chest.worldToLocal(bone.getWorldPosition(K.V()));
      const bladeRest=blades.map(bladeInChest);
      let frame=0,notes=0,checkMouse=false;
      const pending=new Map();
      const metrics={bladeTravel:[0,0],lengthError:0,angleMin:180,angleMax:0,extension:0,contactError:0,mouseError:0,
        supportFlare:{},visibleForearmPx:[[Infinity,0],[Infinity,0]],crossings:0,landings:[],syncErrors:0,releaseFrames:0,chordFrames:[0,0],heldSamples:0};
      const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      K.sound.keystroke=()=>{notes++;};
      // All samples use public input and a complete simulation tick. These
      // measurements read the rig directly and need no GPU readbacks.
      K.renderer.render=()=>{};
      function tick(){
        const before=notes;
        frame++;cat.step(1/60);
        const state=cat.inspect(),legs=chains.map(points);
        if(state.smash!=null)throw Error('Keyboard lift interrupted the typing run at frame '+frame);
        const projected=legs.map(joints=>joints.map(p=>p.clone().project(K.camera)));
        for(let i=0;i<3;i++)for(let j=0;j<3;j++){
          const [a,b]=projected[0].slice(i,i+2),[c,d]=projected[1].slice(j,j+2);
          if(orient(a,b,c)*orient(a,b,d)<0 && orient(c,d,a)*orient(c,d,b)<0)metrics.crossings++;
        }
        if(stress && state.paws.L.down && state.paws.R.down){
          const keys=[state.paws.L.key,state.paws.R.key];
          if(keys.includes('F12') && keys.includes('KeyJ'))metrics.chordFrames[0]++;
          if(keys.includes('KeyQ') && keys.includes('Numpad1'))metrics.chordFrames[1]++;
        }
        let landed=0;
        for(const [i,joints] of legs.entries()){
          const [upper,elbow,wrist,toe]=joints;
          metrics.bladeTravel[i]=Math.max(metrics.bladeTravel[i],bladeInChest(blades[i]).distanceTo(bladeRest[i]));
          const [,e,w]=projected[i],span=metrics.visibleForearmPx[i];
          const pixels=Math.hypot((e.x-w.x)*innerWidth/2,(e.y-w.y)*innerHeight/2);
          span[0]=Math.min(span[0],pixels);span[1]=Math.max(span[1],pixels);
          lengths(joints).forEach((len,j)=>{metrics.lengthError=Math.max(metrics.lengthError,Math.abs(len-bind[i][j]));});
          const angle=upper.clone().sub(elbow).angleTo(wrist.clone().sub(elbow))*180/Math.PI;
          metrics.angleMin=Math.min(metrics.angleMin,angle);metrics.angleMax=Math.max(metrics.angleMax,angle);
          metrics.extension=Math.max(metrics.extension,upper.distanceTo(wrist)/(bind[i][0]+bind[i][1]));
          if(i===0 && checkMouse)metrics.mouseError=Math.max(metrics.mouseError,toe.distanceTo(K.mouseProp.top(K.V())));
          const arm=state.paws[i?'R':'L'],key=arm.key,cap=key && K.keyboard.resolve(key);
          if(!arm.down || !cap?.down)continue;
          metrics.heldSamples++;
          metrics.contactError=Math.max(metrics.contactError,toe.distanceTo(K.keyboard.keyTop(cap,K.V())));
          if(!pending.has(key))continue;
          metrics.landings.push([key,frame-pending.get(key)]);
          if(cap.depth<=0 || !state.hints.some(h=>h.key===key))metrics.syncErrors++;
          pending.delete(key);landed++;
        }
        if(!stress && notes-before!==landed)metrics.syncErrors++;
      }
      const step=n=>{for(let i=0;i<n;i++)tick();};
      function press(key){pending.set(key,frame);cat.key(key,true);}
      const singles=['KeyQ','KeyP','Enter','KeyZ','Backspace','F1','Numpad1'];
      if(stress){
        for(const key of singles){
          cat.key(key,true);step(5);cat.key(key,false);step(18);
        }
        const keys=['F1','KeyP','Enter','Numpad1','KeyQ','KeyZ','KeyF','KeyJ','KeyK','KeyG','ArrowLeft','F12'];
        const active=[];
        let seed=328799;
        for(let i=0;i<2200;i++){
          // Reproduce an automatic night yawn in the middle of a chord
          // even on a daytime machine. Measure the arms throughout it.
          if(i===1600)cat.state.yawnAt=cat.state.lastKey;
          if(i===1610 && !cat.state.yawn)throw Error('Yawn not exercised during rapid typing');
          seed=seed*48271%2147483647;
          const key=keys[seed%keys.length];
          cat.key(key,true);active.push(key);step(2);
          if(active.length>2)cat.key(active.shift(),false);
        }
        for(const key of active)cat.key(key,false);
        step(24);
        return metrics;
      }
      for(const key of singles){
        press(key);step(6);
        // A single distant strike still needs one planted, aligned leg.
        const support=chains.map(points).filter((leg,i)=>leg[3].distanceTo(rest[i])<.003);
        if(support.length!==1)throw Error('Missing planted paw on '+key);
        metrics.supportFlare[key]=checkSupport(support[0]);
        cat.key(key,false);
        const start=frame;
        do{tick();}while(frame-start<24 && chains.some((c,i)=>points(c)[3].distanceTo(rest[i])>.003));
        metrics.releaseFrames=Math.max(metrics.releaseFrames,frame-start);
        step(12);
      }
      for(const key of ['KeyA','KeyL','KeyS','KeyK','KeyD','KeyJ','KeyQ','KeyP',
        'KeyZ','Slash','KeyE','KeyI','KeyR','KeyU','KeyT','KeyY']){
        press(key);step(2);cat.key(key,false);step(2);
      }
      step(30);cat.mouseMove(-120,12);cat.mouseButton(true,0);step(24);checkMouse=true;
      for(const key of ['KeyK','KeyJ']){
        press(key);step(8);
        const [upper,elbow,wrist]=points(chains[0]);
        if(upper.sub(elbow).angleTo(wrist.sub(elbow))>140*Math.PI/180)
          throw Error('Mouse elbow straightened while the other paw typed '+key);
        cat.key(key,false);step(17);
      }
      cat.mouseMove(1300,20);step(27);cat.mouseMove(-1800,1600);step(33);
      cat.mouseButton(false,0);checkMouse=false;step(42);
      return metrics;
    };
    for(const stress of [false,true]){
      if(stress){
        await page.reload();
        await page.waitForFunction(()=>window.cat?.step);
      }
      const result=await page.evaluate(measure,stress);
      console.log(JSON.stringify(result));
      assert(result.lengthError<1e-5 && result.extension<=.97001);
      assert(result.angleMin>=29.99 && result.angleMax<=170.01);
      assert(result.contactError<.002 && result.mouseError<.005);
      assert.equal(result.crossings,0);
      assert(result.bladeTravel.every(d=>d>.02),'Both shoulders should slide over the ribs during reach');
      for(const [min,max] of result.visibleForearmPx)assert(max/min<1.05,JSON.stringify(result.visibleForearmPx));
      if(stress){
        assert(result.chordFrames.every(count=>count>0),'Both problem chords must be sampled in motion');
        assert(result.heldSamples>1000,'Stress replay did not reach the keyboard');
        continue;
      }
      assert.equal(result.landings.length,25);
      assert(result.landings.every(([,frames])=>frames===2));
      assert.equal(result.syncErrors,0);
      assert(result.releaseFrames>=13 && result.releaseFrames<=18);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
