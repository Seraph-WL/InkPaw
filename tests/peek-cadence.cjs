// Drive the actual desktop scheduling loop on several display clocks. The
// separate soul-desktop test measures the live WebGL visuals and frame rate.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:324,height:332}});
    const root = process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh && cat.state.ticks>=3);
    const samples = await page.evaluate(()=>{
      cat.visible(false);
      let clock=performance.now(),next,id=0,callbacks=0,draws=0;
      const timers=new Map();
      window.requestAnimationFrame=callback=>{next=callback;return 1;};
      window.cancelAnimationFrame=()=>{next=null;};
      window.setTimeout=(fn,ms)=>{timers.set(++id,{at:clock+ms,fn});return id;};
      window.clearTimeout=handle=>timers.delete(handle);
      performance.now=()=>clock;
      K.renderer.render=world=>{
        if(world!==K.scene)return;
        draws++;
        world.updateMatrixWorld(true);
      };
      function refresh(hz){
        const due=clock+1000/hz;
        for(const [key,timer] of timers){
          if(timer.at>due+.0001)continue;
          clock=timer.at;
          timers.delete(key);
          timer.fn();
        }
        clock=due;
        if(!next)return;
        const draw=next;
        next=null;
        callbacks++;
        draw(clock);
      }
      const results=[];
      cat.visible(true);
      for(const hz of [60,90,120,144,240]){
        const start=clock;
        cat.peek('left');
        while(clock-start<1500 && !cat.inspect().peek.parked)refresh(hz);
        const entry=clock-start;
        const rates=[];
        for(const hover of [false,true]){
          const frames=draws,wakes=callbacks,ticks=cat.state.ticks;
          for(let i=0;i<hz*2;i++){
            if(hover)cat.cursor(16+i%3,166);
            refresh(hz);
          }
          rates.push({frames:draws-frames,wakes:callbacks-wakes,ticks:cat.state.ticks-ticks});
        }
        const back=clock;
        cat.peek(null);
        while(clock-back<1500 && cat.inspect().peek.moving)refresh(hz);
        results.push({hz,entry,exit:clock-back,rates});
        for(let i=0;i<6;i++)refresh(hz);
      }
      return results;
    });
    for(const sample of samples){
      const description=JSON.stringify(sample);
      assert(sample.entry>=600 && sample.entry<760,description);
      assert(sample.exit>=540 && sample.exit<700,description);
      for(const rate of sample.rates){
        assert(rate.frames>=29 && rate.frames<=31,description);
        assert(rate.wakes<=32,description);
        assert.equal(rate.ticks,rate.frames,description);
      }
    }
    console.log('PASS timed transitions and 15 fps idle/hover on 60, 90, 120, 144 and 240 Hz clocks');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
