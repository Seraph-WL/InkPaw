// Exercise the desk clock, including an ambient blink deliberately due in
// the middle of a performed eye closure. A photo or frozen eyelids miss it.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

async function exercise({id,hz}){
  const {state}=cat;
  cat.options({coat:id,wardrobe:'none',festival:false,musicEnabled:true,
    sleepAfter:90,persist:false,tune:{nightOn:false,annoyOn:true,wakeAnnoy:100,crossAt:60}});
  await K.cat.art.pending;
  const root=K.cat.art.mesh;
  function check(ok,message){if(!ok)throw Error(id+' '+hz+' Hz '+message);}
  check(K.cat.art.id===id && !K.cat.art.error,'load');
  const part=name=>root.getObjectByName(name);
  function weight(name,key){
    const m=part(name);
    return m.morphTargetInfluences[m.morphTargetDictionary[key]];
  }
  const morph=()=>weight('Eye.R','Blink');
  const fan=()=>Math.max(weight('Whiskers.R','Focus'),weight('Whiskers.L','Focus'));
  const at=name=>part(name).getWorldPosition(K.V());
  const tick=()=>cat.step(1/hz,hz);
  function start(kind,due=Infinity){
    cat.releaseInputs();cat.reset();
    state.nextAct=state.nextTwitch=state.nextBlink=Infinity;
    cat.step(1,hz);
    state.nextBlink=state.lastInput+1+due;
    if(kind)cat.test(kind);
    state.nextAct=Infinity;
  }
  start(null);
  check(morph()<.01,'open eye inherited a size adjustment '+morph());
  start('groom',2.58);
  let washPeak=0,washRise=0,previous=0;
  for(let i=1;i<=Math.ceil(hz*3.46);i++){
    tick();
    const lid=morph();
    washPeak=Math.max(washPeak,lid);
    if(i/hz>=2.55)washRise=Math.max(washRise,lid-previous);
    previous=lid;
  }
  check(washPeak>.92 && washRise<.015 && previous<.08,'blink during last stroke '+[washPeak,washRise,previous]);
  // The jaw opens, closes, and the tongue touches the nose. The lids
  // should only open once throughout the last part of the exhale.
  start('yawn',1.71);
  let last=1,peak=0,step=0,reclose=0;
  for(let i=1;i<=Math.ceil(hz*2.55);i++){
    tick();
    const closed=morph();
    peak=Math.max(peak,fan());
    if(i/hz>=1.48){
      reclose=Math.max(reclose,closed-last);
      step=Math.max(step,Math.abs(last-closed));
    }
    last=closed;
  }
  check(peak>.4 && fan()<.01,'missing whisker fan or release '+peak);
  check(reclose<.01 && step*hz<3.3 && last<.02,'second closure during exhale '+[reclose,step,last]);
  // Start listening on an idle desk. Reserve the eyelids through the
  // whole slow close and release instead of inserting a fast blink.
  start(null,1.32);
  cat.setMusic({playing:true});
  let jump=0,immersion=0;
  last=morph();
  for(let i=1;i<=4*hz;i++){
    tick();
    const closed=morph();
    if(i/hz>1.15)jump=Math.max(jump,Math.abs(closed-last));
    last=closed;
    immersion=Math.max(immersion,closed);
  }
  cat.setMusic({playing:false,immediate:true});
  check(jump*hz<3.4 && immersion>.97 && last<.21,'blink over the listening beat '+[immersion,jump,last]);
  start(null);
  K.reactToItem('play:yarn');K.shopItems.use('yarn');
  let engaged=0;
  for(let i=0;i<2*hz;i++){tick();engaged=Math.max(engaged,fan());}
  check(engaged>.47,'no tracking response '+engaged);
  start('sleeping',1.48);
  cat.step(4,hz);
  check(morph()>.98 && fan()<.01,'awake during a nap');
  cat.key('KeyJ',true);cat.key('KeyJ',false);
  const mark=K.scene.getObjectByName('petAnger');
  let maxLag=-1,sampled=0,anger=0,hit=0;
  for(let i=1;i<=hz;i++){
    tick();
    const lie=K.cat.lying.amount;
    if(lie>=.355 && lie<.56){
      maxLag=Math.max(maxLag,at('Pelvis').z-at('HindPaw.R').z);
      sampled++;
    }
    const opacity=mark.visible?mark.material.opacity:0;
    if(i/hz<=.135)check(opacity<.01,'anger mark covered the last sleep sticker');
    anger=Math.max(anger,opacity);
    if(!hit && K.keyboard.resolve('KeyJ').down)hit=i;
  }
  check(sampled && maxLag<.27,'late hock formed a corner '+[maxLag,sampled]);
  check(anger>.70 && hit && hit/hz<.78,'lost wake or input '+[anger,hit]);
  return {id,hz,peak,reclose,washPeak,washRise,immersion,engaged,maxLag,hit};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:350,height:360}});
    await page.addInitScript(()=>{let seed=582;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const ids=await page.evaluate(()=>{
      cat.freeze();K.renderer.render=()=>{};
      return ['inkpaw',...Object.keys(K.catCoatArt.profiles)];
    });
    const rows=[];
    for(const id of process.argv.includes('--all')?ids:['inkpaw','ragdoll','devon']){
      for(const hz of [24,60,120])rows.push(await page.evaluate(exercise,{id,hz}));
    }
    console.log(JSON.stringify(rows));
    assert(rows.length>=9);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
