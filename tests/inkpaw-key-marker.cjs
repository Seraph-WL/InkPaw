// Compare real desktop pixels with / without the contact marker while the pad covers the key.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:252,height:258}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer&bg=eadcc8');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(()=>{
      cat.freeze();
      window.marks=()=>{
        const live=[];
        K.scene.traverseVisible(o=>{if(o.name==='InkPaw key contact')live.push(o);});
        return live;
      };
      window.strike=code=>{cat.key(code,true);cat.key(code,false);};
    });
    const capture=async name=>{
      if(!process.env.KEY_MARKER_FRAMES)return;
      fs.mkdirSync(process.env.KEY_MARKER_FRAMES,{recursive:true});
      await page.screenshot({path:path.join(process.env.KEY_MARKER_FRAMES,name+'.png')});
    };
    for(const [code,layout,board] of [['KeyG','61','cream'],['F1','108','dark'],['NumpadEnter','108','cream'],['Space','87','pink']]){
      const report=await page.evaluate(({code,layout,board})=>{
        cat.reset();cat.options({coat:'inkpaw',board,privacy:false,deskKit:{layout},persist:false,festival:false,tune:{nightOn:false}});
        cat.step(.7);
        const {keyboard,camera,renderer,scene}=K, key=keyboard.resolve(code);
        strike(code);
        let steps=0;
        while(!key.down && steps++<25){
          if(marks().length)throw Error(code+' showed before impact');
          cat.step(1/60);
        }
        if(!key.down || marks().length!==1)throw Error(code+' missing marker on impact');
        const marker=marks()[0];
        const center=keyboard.keyTop(key,K.V()).project(camera);
        const x=(1+center.x)*innerWidth/2, y=(1-center.y)*innerHeight/2;
        const canvas=document.createElement('canvas');
        canvas.width=innerWidth;canvas.height=innerHeight;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        function frame(visible){
          marker.visible=visible;renderer.render(scene,camera);
          ctx.clearRect(0,0,innerWidth,innerHeight);
          ctx.drawImage(renderer.domElement,0,0,innerWidth,innerHeight);
          return ctx.getImageData(0,0,innerWidth,innerHeight).data;
        }
        const a=frame(false),b=frame(true);
        let ink=0;
        for(let i=0;i<a.length;i+=4){
          if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])<60)continue;
          const dx=(i/4)%innerWidth+.5-x,dy=Math.floor(i/4/innerWidth)+.5-y;
          if(Math.abs(dx)>5*key.w+2 || Math.abs(dy)>4*key.height+5)throw Error(code+' marker off cap');
          ink++;
        }
        return {code,ink};
      },{code,layout,board});
      assert(report.ink>25,code+' marker is occluded by paw or label');
      console.log(report);
      await capture(code);
      const held=await page.evaluate(code=>{
        cat.step(.16);
        const marker=marks()[0];
        const gap=marker.getWorldPosition(K.V()).distanceTo(K.keyboard.keyTop(K.keyboard.resolve(code)));
        const obs=[],render=K.renderer.render;
        K.renderer.render=function(...args){if(args[0]===K.scene)obs.push(marks().length);return render.apply(this,args);};
        try{cat.captureOBS();}finally{K.renderer.render=render;}
        cat.step(.35);
        return {gap,obs,remaining:marks().length};
      },code);
      assert(held.gap<1e-4 && !held.remaining,code+' marker must follow the rebounding key, then fade');
      assert.deepEqual(held.obs,[0,1],'OBS must hide both hints and markers');
    }
    const counts=await page.evaluate(()=>{
      cat.reset();cat.options({deskKit:{layout:'61'},board:'cream'});cat.step(.7);
      strike('F12');cat.step(.15);
      const missing=marks().length;
      strike('KeyA');cat.step(.12);strike('KeyL');cat.step(.12);
      return {missing,burst:marks().length};
    });
    assert.deepEqual(counts,{missing:0,burst:2});
    await capture('burst');
    const readable=await page.evaluate(()=>{
      for(const code of ['KeyS','KeyD','KeyF']){strike(code);cat.step(.1);}
      cat.step(.05);
      const live=marks().filter(m=>m.parent.material.opacity>.5);
      return live.filter(m=>m.material.opacity>.5).length;
    });
    assert.equal(readable,1,'adjacent key labels must give way to the newest strike');
    await capture('roll');
    const hidden=await page.evaluate(()=>{
      cat.options({privacy:true});
      const visible=marks().length;
      strike('KeyK');cat.step(.2);
      return visible+marks().length;
    });
    assert.equal(hidden,0,'privacy must also discard live markers');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
