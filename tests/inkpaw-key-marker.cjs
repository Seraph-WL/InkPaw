// At desktop size the pad hides the centre at impact. Check the actual cap
// vertices then, and the rendered pixels as the paw leaves the keyboard.
const assert=require('node:assert/strict');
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
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const report=await page.evaluate(()=>{
      cat.freeze();
      const {keyboard,camera,renderer,scene}=K, rows=[];
      const canvas=document.createElement('canvas');
      canvas.width=innerWidth;canvas.height=innerHeight;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      function greenPixels(key){
        const p=keyboard.keyTop(key,K.V()).project(camera);
        const x=Math.round((1+p.x)*innerWidth/2),y=Math.round((1-p.y)*innerHeight/2);
        ctx.clearRect(0,0,innerWidth,innerHeight);
        ctx.drawImage(renderer.domElement,0,0);
        const pixels=ctx.getImageData(x-4,y-3,8,6).data;
        let count=0;
        for(let i=0;i<pixels.length;i+=4){
          const [r,g,b]=pixels.subarray(i,i+3);
          if(g>r+8 && g>b+20)count++;
        }
        return count;
      }
      function checkHints(expected){
        const actual=cat.inspect().hints.map(h=>h.key);
        if(actual.join()!==expected.join())throw Error('expected labels ['+expected+'], got ['+actual+']');
        scene.traverseVisible(o=>{
          if(o.name==='InkPaw key contact' || o.isSprite && o.parent?.userData.base)
            throw Error('unexpected key marker');
        });
      }
      function land(code,showLabel=true){
        const k=keyboard.resolve(code);
        const colors=keyboard.group.children.find(m=>m.geometry?.attributes.skinCoords).geometry.attributes.color;
        const color=(key=k)=>new THREE.Color().fromBufferAttribute(colors,key.first);
        const base=color(), other=keyboard.resolve('KeyH'), unchanged=color(other);
        cat.key(code,true);cat.key(code,false);
        for(let frame=0;frame<30 && !k.down;frame++){
          if(!color().equals(base)||k.glow)throw Error(code+' lit before contact');
          checkHints([]);
          cat.step(1/60);
        }
        if(!k.down || color().equals(base))throw Error(code+' missed impact');
        if(!color(other).equals(unchanged))throw Error(code+' also lit another key');
        checkHints(showLabel?[code]:[]);
        return {k,color,base};
      }
      // Intentionally omit privacy. The default must work on a fresh desktop.
      for(const [code,layout,board] of [['KeyG','61','cream'],['F1','108','dark'],['NumpadEnter','108','cream'],['Space','87','pink']]){
        cat.reset();cat.options({coat:'inkpaw',board,deskKit:{layout},persist:false,festival:false,tune:{nightOn:false}});
        cat.step(.7);
        const {k,color,base}=land(code);
        cat.step(.05);checkHints([code]);
        const lit=color();
        if(lit.g<=lit.r || lit.g<=lit.b)throw Error(code+' cap did not turn green');
        cat.step(.12);checkHints([code]);
        const visible=greenPixels(k);
        cat.step(2);checkHints([]);
        const idle=greenPixels(k), final=color();
        if(k.down || k.depth>.001 || k.glow>.002 || ['r','g','b'].some(c=>Math.abs(final[c]-base[c])>.002))
          throw Error(code+' failed to return to original colour');
        rows.push({code,layout,visible,idle});
      }
      // A rapid run should retain colour only briefly on previous caps.
      const run=['KeyA','KeyL','KeyS','KeyK','KeyQ','KeyP'];
      for(const [index,code] of run.entries()){
        cat.key(code,true);cat.key(code,false);
        cat.step(.1);checkHints(run.slice(0,index+1));
        if(keyboard.resolve(code).glow<.5)throw Error(code+' missing rapid strike');
      }
      cat.step(1);checkHints([]);
      if(run.some(code=>keyboard.resolve(code).glow>.002))throw Error('stale burst colour');
      cat.reset();cat.step(.7);
      land('KeyG');
      const hint=cat.inspect().hints.find(item=>item.key==='KeyG');
      if(!hint || hint.width>.2)throw Error('missing original small label');
      cat.step(.2);checkHints(['KeyG']);
      const renders=[],render=renderer.render;
      renderer.render=function(...args){
        if(args[0]===scene){
          checkHints(['KeyG']);
          renders.push(scene.children.some(o=>o.isSprite && o.userData.base && o.visible));
        }
        return render.apply(this,args);
      };
      try{cat.captureOBS();}finally{renderer.render=render;}
      if(renders.length!==2 || renders[0] || !renders[1])throw Error('OBS label visibility '+renders);
      cat.options({privacy:true});checkHints([]);
      cat.step(1);
      land('KeyD',false);
      cat.step(.2);checkHints([]);
      cat.options({privacy:false});cat.step(1);
      land('KeyJ');
      cat.options({inputMode:'rhythm'});checkHints([]);
      cat.key('KeyF',true);cat.key('KeyF',false);
      cat.options({inputMode:'exact'});cat.step(.12);checkHints([]);
      return rows;
    });
    console.table(report);
    for(const row of report)assert(row.visible>row.idle,row.code+' no green pixels on return');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
