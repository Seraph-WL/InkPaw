// Run after compare-motion.cjs. Verify the MP4 timeline and the offline viewer.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {verify}=require('./compare-motion.cjs');
const {values}=parseArgs({options:{out:{type:'string'}}});
const out=path.resolve(values.out||path.join(__dirname,'../../../build/cast-review'));

async function checkSplit(page){
  const images=[];
  for(const value of [100,0,50]){
    await page.locator('#split').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'));},value);
    images.push((await page.locator('#square').screenshot()).toString('base64'));
  }
  const pixels=await page.evaluate(require('./split-pixels.cjs'),{images,edge:22});
  assert(pixels.changes>100);assert.equal(pixels.count,0);
  return pixels;
}

async function checkPosture(page,ready,acting=false){
  const release=require('./watch-release.cjs'),posture=acting?release.acting:release.posture;
  const file=path.join(out,posture+'.html');
  if(!fs.existsSync(file))return;
  const url=pathToFileURL(file).href;
  await page.setViewportSize({width:1340,height:900});
  await page.goto(url+(acting?'#inkpaw/yawn0/split/28':'#inkpaw/typing4/split/49'));
  await ready();
  const {shots,frames,movie}=await page.evaluate(()=>pet);
  assert.equal(movie,posture+'.mp4');
  assert.equal(shots.length,acting?10:7);
  assert.deepEqual(shots.map(s=>s.slow),acting?[1,1,1,3,3,3,1,3,1,1]:[1,1,1,3,3,3,3]);
  if(acting)assert.deepEqual(shots.map(s=>s.action),[
    'inkpaw-yawn0','ragdoll-look1','maine-play2','inkpaw-wake3','devon-wake4',
    'lihua-nudge5','spaniel-inkpawLift6','spaniel-ear7','deepseekChan-yawn8','deepseekChan-stretch9'
  ]);
  assert.equal(await page.evaluate(()=>fps),24);
  verify(path.join(out,movie),{fps:24,frames,shots},s=>s.name+' · '+s.label+' · '+s.view);
  for(const s of shots){
    const i=s.hero-s.start;
    assert(i>=0&&i<s.count&&i%s.slow===0);
    await page.goto(url+'#'+s.action.replace('-','/')+'/split/'+(i+1));
    await page.waitForFunction(([a,n])=>shot.action===a&&frame===n,[s.action,i]);
    await ready();
    assert.deepEqual(await page.evaluate(()=>[video.paused,Math.floor(video.currentTime*fps)]),[true,s.hero]);
    await checkSplit(page);
  }
  await page.setViewportSize({width:390,height:844});
  await page.click('[data-view="pair"]');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log(posture,shots.length,'aligned chapters,',frames,'frames');
}

async function checkTail(page,ready){
  const file=path.join(out,'tail-transitions.html');
  if(!fs.existsSync(file))return;
  const url=pathToFileURL(file).href;
  await page.setViewportSize({width:1360,height:850});
  await page.goto(url+'#ragdoll/chord/split/44');
  await ready();
  const {shots,frames,movie}=await page.evaluate(()=>pet);
  assert.equal(shots.length,16);
  assert.equal(await page.evaluate(()=>frame),43);
  assert.equal(await page.evaluate(()=>fps),30);
  assert.deepEqual(shots.map(s=>s.hz),[...Array(7).fill(60),...Array(9).fill(120)]);
  assert.equal(new Set(shots.map(s=>s.action)).size,shots.length);
  const nap=shots.find(s=>s.action==='ragdoll-sleeping');
  assert.equal(nap.wake,nap.lead+180);
  assert(nap.hits[0]>nap.wake && nap.hits.at(-1)<nap.count-1);
  const ctrl=shots.find(s=>s.action==='maine-ctrl');
  assert.equal(ctrl.lead,47);
  assert(ctrl.hits.length>0 && ctrl.hits.at(-1)<ctrl.count-1);
  assert.deepEqual(shots.slice(10,12).map(s=>[s.action,s.lead,!!s.desktop]),
    [['maine-hock',158,false],['maine-window',179,true]]);
  assert.deepEqual(shots.slice(12).map(s=>[s.action,s.thump,s.settle,s.hits.length>0]),[
    ['inkpaw-settle',true,true,false],['spaniel-settle',true,true,false],
    ['ragdoll-first',true,false,true],['maine-last',true,false,true]]);
  assert.deepEqual(await page.locator('#actions button').evaluateAll(bs=>bs.map(b=>b.dataset.action)),
    shots.map(s=>s.action));
  assert.equal(await page.locator('#file').getAttribute('href'),movie);
  assert(Math.abs(await page.evaluate(()=>video.duration*fps)-frames)<.1);
  const pixels=await checkSplit(page);
  for(const item of shots){
    const view=item.hz===120?'split':'pair';
    await page.goto(url+'#'+item.action.replace('-','/')+'/'+view+'/1');
    await page.waitForFunction(a=>shot.action===a&&frame===0,item.action);
    await ready();
    if(item.desktop)assert.match(await page.textContent('#count'),/360 × 368 桌面/);
    assert.equal(await page.locator('#landing').isVisible(),!['resting','board','settle'].includes(item.action.split('-')[1]));
    if(item.thump){
      assert.equal(await page.textContent('#phase'),'拍桌中');
      assert.equal(await page.textContent('#onset'),item.settle?'开始收势':'按下空格');
    }
    assert.equal(await page.locator('#wakeCue').isVisible(),item.action==='ragdoll-sleeping');
    const cues=[['prior',item.lead-1],['onset',item.lead]];
    if(item.wake)cues.push(['wakeCue',item.wake]);
    if(item.hits.length)cues.push(['landing',item.hits[0]]);
    for(const [id,n]of cues){
      await page.click('#'+id);
      await ready();
      assert.deepEqual(await page.evaluate(()=>[video.paused,frame,Math.floor(video.currentTime*fps)]),
        [true,n,item.start+n]);
      if(id==='landing')assert.equal(await page.textContent('#phase'),'已触键');
      if(item.settle && id==='onset')assert.equal(await page.textContent('#phase'),'收势中');
    }
  }
  for(const width of [1024,820,390,320]){
    await page.setViewportSize({width,height:800});
    for(const mode of ['pair','page','split']){
      await page.click('[data-view="'+mode+'"]');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Tail overflow at '+width);
    }
  }
  console.log('Tail transitions:',shots.length,'chapters,',frames,'frames,',pixels.count,'misaligned pixels');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1360,height:850},locale:'zh-CN'});
    const errors=[];
    await page.context().setOffline(true);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
    const url=pathToFileURL(path.join(out,'motion-comparison.html')).href;
    const ready=()=>page.waitForFunction(()=>!waiting&&!video.seeking&&video.readyState>=2,null,{timeout:12000});
    await page.goto(url+'#ragdoll/groom/split/55');
    await ready();
    const {fps,pets:[pet]}=await page.evaluate(()=>JSON.parse(document.getElementById('bank').textContent));
    const {shots,frames,movie}=pet;
    assert.equal(fps,24);assert.equal(shots.length,45);
    assert.deepEqual(shots.filter(s=>s.action.endsWith('-groom')).map(s=>s.id),
      ['ragdoll','spaniel','deepseekChan']);
    assert.equal(new Set(shots.map(s=>s.id)).size,19);
    assert.equal(new Set(shots.map(s=>s.action.split('-')[1])).size,41);
    verify(path.join(out,movie),{fps,shots,frames});
    const actions=await page.locator('#actions button').evaluateAll(bs=>bs.map(b=>b.dataset.action));
    assert.deepEqual(actions,shots.map(s=>s.action));
    assert.equal(await page.locator('#subject').textContent(),'02布偶猫 · 洗脸');
    assert.equal(await page.evaluate(()=>frame),54);
    const images=[];
    const box=await page.locator('#split').boundingBox();
    await page.mouse.move(box.x+box.width*.5,box.y+box.height*.43);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.25,box.y+box.height*.43,{steps:3});
    await page.mouse.up();
    assert.equal(await page.inputValue('#split'),'25');
    for(const key of ['End','Home','End']){
      await page.keyboard.press(key);
      if(images.length===2)await page.mouse.click(box.x+box.width*.5,box.y+box.height*.43);
      assert.equal(await page.inputValue('#split'),['100','0','50'][images.length]);
      images.push((await page.locator('#square').screenshot()).toString('base64'));
    }
    const pixels=await page.evaluate(require('./split-pixels.cjs'),{images,edge:22});
    assert(pixels.changes>100,'Two identical frames');assert.equal(pixels.count,0);
    for(const [i,item]of shots.entries()){
      const view=['pair','split','page'][i%3],at=Math.floor(item.count*.47);
      const hash='#'+item.action.replace('-','/')+'/'+view+'/'+(at+1);
      await page.goto(url+hash);
      await page.waitForFunction(([v,a,n])=>view===v&&shot.action===a&&frame===n,[view,item.action,at]);
      await ready();
      assert.equal(await page.evaluate(()=>Math.floor(video.currentTime*fps)),item.start+at);
      assert.equal(await page.locator('#actions [aria-pressed=true]').getAttribute('data-action'),item.action);
      assert.equal(await page.evaluate(()=>video.paused),true);
    }
    await page.click('#prev');await ready();
    const previous=await page.evaluate(()=>frame);
    await page.keyboard.press('ArrowRight');await ready();
    assert.equal(await page.evaluate(()=>frame),previous+1);
    await page.click('[data-rate="0.25"]');
    await page.click('[data-action="inkpaw-space"]');
    await page.waitForFunction(()=>!video.paused&&frame>1&&video.playbackRate===.25);
    await page.keyboard.press('Space');
    const paused=await page.evaluate(()=>frame);
    await page.click('[data-view="page"]');
    assert.equal(await page.evaluate(()=>frame),paused);
    assert.equal(await page.evaluate(()=>video.paused),true);
    for(const width of [1024,820,390,320]){
      await page.setViewportSize({width,height:800});
      for(const key of ['pair','page','split']){
        await page.click('[data-view="'+key+'"]');
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
      }
    }
    await checkTail(page,ready);
    await checkPosture(page,ready);
    await checkPosture(page,ready,true);
    assert.deepEqual(errors,[]);
    console.log('Offline comparison:',shots.length,'chapters,',frames,'frames,',pixels.count,'misaligned pixels');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
