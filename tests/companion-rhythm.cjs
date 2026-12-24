// Real scheduled bubbles stay on the same clock regardless of how often a
// user changes a garment. Nothing in this test reads real keyboard activity.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await b.newPage({viewport:{width:290,height:296},timezoneId:'Asia/Shanghai',offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    await page.addInitScript(()=>{let seed=6127;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    await page.clock.setFixedTime(new Date('2026-12-22T23:44:00+08:00'));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step&&K.cat.art.mesh);
    const result=await page.evaluate(()=>{
      cat.freeze();
      const tune={nightOn:false,breakAfter:0,annoyOn:false};
      const owned=['sweater','raincoat','phonesMint','phonesBloom'];
      cat.memory({lastSeen:Date.now(),v:1,days:{},wardrobe:{totalKeys:75000,owned}});
      cat.options({persist:true,language:'zh',wardrobe:'none',musicEnabled:true,musicPhones:true,
        sleepAfter:0,festival:false,inputMode:'rhythm',tune});
      const real=K.bubbleTexture;
      let timeline,tick;
      K.bubbleTexture=function(line,...args) {
        timeline.push({tick,line});return real.call(this,line,...args);
      };
      function trial(kind) {
        timeline=[];cat.reset();
        Object.assign(cat.state,{nextAct:1e8,nextBlink:1e8,nextTwitch:1e8,lastInputWall:Date.now(),greetPending:false});
        const start=cat.state.nextChatter-7;
        for(tick=0;tick<160;tick++){
          const before=timeline.length,deadline=cat.state.nextChatter;
          if(kind==='wear'){
            const options=tick%2?{wardrobe:'raincoat',musicHeadphones:'phonesMint'}:
              {wardrobe:'sweater',musicHeadphones:'phonesBloom'};
            cat.options(options);
          }
          if(cat.state.nextChatter!==deadline)throw Error('wardrobe moved the scheduled time');
          // Additional renderer/animation randomness must not move a
          // scheduled message, even when a model is rebuilt every second.
          if(kind==='wear')for(let n=0;n<tick%17;n++)Math.random();
          cat.step(1,10);
          if(before!==timeline.length){
            const delta=deadline-start-tick;
            if(delta<-.01||delta>1.01||timeline.length!==before+1)
              throw Error('bubble outside its existing time slot '+delta);
            const gap=cat.state.nextChatter-deadline;
            if(gap<48||gap>86.11)throw Error('unexpected subsequent idle interval '+gap);
          }
        }
        return timeline;
      }
      const base=trial('idle'),wear=trial('wear');
      timeline=[];
      cat.options({pomodoro:true,tune:{...tune,nightOn:true,nightAt:21}});
      cat.state.nightSaidAt=0;
      cat.state.greetPending=true;
      cat.state.nextChatter=0;
      cat.key('KeyF',true);cat.key('KeyF',false);
      cat.step(8,20);
      const focused=timeline;
      timeline=[];
      cat.options({pomodoro:false,tune:{...tune,nightOn:true,nightAt:21}});
      cat.step(5,20);
      const night=timeline;
      K.bubbleTexture=real;
      return {base,wear,focused,night,bank:CompanionVoice.lines};
    });
    assert(result.base.length>=2 && result.base.length<=4);
    assert.deepEqual(result.base.map(v=>v.tick),result.wear.map(v=>v.tick));
    for(const {line} of result.base)assert(result.bank.idle.includes(line),line);
    for(const {line} of result.wear)assert(result.bank.phones.includes(line),line);
    for(let i=1;i<result.wear.length;i++){
      assert.notEqual(result.wear[i].line,result.wear[i-1].line);
      assert(result.wear[i].tick-result.wear[i-1].tick>=48);
    }
    assert.deepEqual(result.focused,[]);
    assert(result.night.some(({line})=>result.bank.bedtime.includes(line)));
    assert.deepEqual(errors,[]);
    console.log('PASS · 160 wardrobe changes, unchanged bubble schedule',result.base.map(v=>v.tick),'and quiet focus');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
