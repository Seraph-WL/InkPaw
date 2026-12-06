const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:380,height:390}});
    await page.goto(pathToFileURL(path.join(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    const result=await page.evaluate(async()=>{
      cat.freeze();cat.reset();
      cat.options({coat:'inkpaw',deskKit:{layout:'108'},privacy:false,keySound:'mechanical',persist:true});
      await K.cat.art.pending;
      cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e8;
      cat.step(.65);
      const figure=K.cat.art.mesh;
      const chains=['R','L'].map(s=>['ForeUpper','ForeLower','ForePaw','ToeContact'].map(n=>figure.getObjectByName(n+'.'+s)));
      const points=chain=>chain.map(b=>b.getWorldPosition(K.V()));
      const lengths=p=>p.slice(1).map((v,i)=>v.distanceTo(p[i]));
      const bind=chains.map(chain=>lengths(points(chain)));
      const rest=chains.map(chain=>points(chain)[3]);
      let frame=0,notes=0,checkMouse=false;
      const pending=new Map();
      const metrics={lengthError:0,angleMin:180,angleMax:0,extension:0,contactError:0,mouseError:0,
        visibleForearmPx:[[Infinity,0],[Infinity,0]],crossings:0,landings:[],syncErrors:0,releaseFrames:0};
      const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      K.sound.keystroke=()=>{notes++;};
      // All samples use public input and a complete simulation tick. These
      // measurements read the rig directly and need no GPU readbacks.
      K.renderer.render=()=>{};
      function tick(){
        const before=notes;
        frame++;cat.step(1/60);
        const state=cat.inspect(),legs=chains.map(points);
        const projected=legs.map(joints=>joints.map(p=>p.clone().project(K.camera)));
        for(let i=0;i<3;i++)for(let j=0;j<3;j++){
          const [a,b]=projected[0].slice(i,i+2),[c,d]=projected[1].slice(j,j+2);
          if(orient(a,b,c)*orient(a,b,d)<0 && orient(c,d,a)*orient(c,d,b)<0)metrics.crossings++;
        }
        let landed=0;
        for(const [i,joints] of legs.entries()){
          const [upper,elbow,wrist,toe]=joints;
          const [,e,w]=projected[i],span=metrics.visibleForearmPx[i];
          const pixels=Math.hypot((e.x-w.x)*innerWidth/2,(e.y-w.y)*innerHeight/2);
          span[0]=Math.min(span[0],pixels);span[1]=Math.max(span[1],pixels);
          lengths(joints).forEach((len,j)=>{metrics.lengthError=Math.max(metrics.lengthError,Math.abs(len-bind[i][j]));});
          const angle=upper.clone().sub(elbow).angleTo(wrist.clone().sub(elbow))*180/Math.PI;
          metrics.angleMin=Math.min(metrics.angleMin,angle);metrics.angleMax=Math.max(metrics.angleMax,angle);
          metrics.extension=Math.max(metrics.extension,upper.distanceTo(wrist)/(bind[i][0]+bind[i][1]));
          if(i===0 && checkMouse)metrics.mouseError=Math.max(metrics.mouseError,toe.distanceTo(K.mouseProp.top(K.V())));
          const key=state.paws[i?'R':'L'].key,cap=key && K.keyboard.resolve(key);
          if(!cap?.down)continue;
          metrics.contactError=Math.max(metrics.contactError,toe.distanceTo(K.keyboard.keyTop(cap,K.V())));
          if(!pending.has(key))continue;
          metrics.landings.push([key,frame-pending.get(key)]);
          if(cap.depth<=0 || !state.hints.some(h=>h.key===key))metrics.syncErrors++;
          pending.delete(key);landed++;
        }
        if(notes-before!==landed)metrics.syncErrors++;
      }
      const step=n=>{for(let i=0;i<n;i++)tick();};
      function press(key){pending.set(key,frame);cat.key(key,true);}
      const singles=['KeyQ','KeyP','Enter','KeyZ','Backspace','F1','Numpad1'];
      for(const key of singles){
        press(key);step(6);cat.key(key,false);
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
      for(const key of ['KeyK','KeyJ']){press(key);step(8);cat.key(key,false);step(17);}
      cat.mouseMove(1300,20);step(27);cat.mouseMove(-1800,1600);step(33);
      cat.mouseButton(false,0);checkMouse=false;step(42);
      return metrics;
    });
    console.log(JSON.stringify(result));
    assert(result.lengthError<1e-5 && result.extension<=.97001);
    assert(result.angleMin>=29.99 && result.angleMax<=170.01);
    assert(result.contactError<.002 && result.mouseError<.005);
    assert.equal(result.crossings,0);
    assert.equal(result.landings.length,25);
    for(const [min,max] of result.visibleForearmPx)assert(max/min<1.05,JSON.stringify(result.visibleForearmPx));
    assert(result.landings.every(([,frames])=>frames===2));
    assert.equal(result.syncErrors,0);
    assert(result.releaseFrames>=13 && result.releaseFrames<=18);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
