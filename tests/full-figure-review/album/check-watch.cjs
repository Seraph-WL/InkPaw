// node tests/full-figure-review/album/check-watch.cjs --all --out build/cast-review
// Omit --all for a smoke test of a partial batch.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const release=require('./watch-release.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {values}=parseArgs({options:{out:{type:'string'},all:{type:'boolean'}}});
const dir=path.resolve(values.out||path.join(__dirname,'../../../build/cast-review'));

async function checkPoses(page,p){
  const links=await page.evaluate(()=>[...$('poses').options].slice(1).map(o=>o.value));
  assert.equal(await page.isVisible('#poses'),links.length>0);
  assert.equal(new Set(links).size,links.length);
  if(values.all)assert.equal(links.length,11);
  for(const link of links){
    const [id,key,lens,n,base,at]=link.split('/');
    assert.equal(id,p.id);
    assert(+n<=p.shots.find(s=>s.action===key).count && +at<=p.shots.find(s=>s.action===base).count);
    await page.selectOption('#poses',link);
    await page.waitForFunction(()=>!waiting&&!reader&&!pendingLink&&!video.seeking&&video.readyState>=2&&
      video.paused&&anchor?.pair&&!$('fixed').hidden&&Math.floor(video.currentTime*fps)===shot.start+frame,
      null,{timeout:8000});
    assert.deepEqual(await page.evaluate(()=>[pet.id,shot.action,view,frame+1,anchor.action,anchor.frame+1,location.hash]),
      [id,key,lens,+n,base,+at,'#'+link]);
  }
  if(links.length)await page.click('#pin');
  return links.length;
}

async function checkPinned(page,pet,size){
  await page.setViewportSize({width:1440,height:900});
  const paused=()=>page.waitForFunction(()=>!waiting&&video.paused&&!video.seeking&&video.readyState>=2&&
    Math.floor(video.currentTime*fps)===shot.start+frame&&!reader&&!pendingLink);
  const pose='#'+pet.id+'/sitting/right/9';
  await page.evaluate(hash=>{location.hash=hash;},pose);
  await page.waitForFunction(id=>pet.id===id&&shot.action==='sitting'&&frame===8,pet.id);
  await paused();
  await page.click('#pin');await paused();
  assert.deepEqual(await page.evaluate(()=>[location.hash,$('still').width,$('still').height]),
    [pose+'/sitting/9/50',size*2,size*2]);
  async function wipe(percent){
    await page.evaluate(p=>{
      const input=$(view==='quad'?'second':'split');
      input.value=p;input.dispatchEvent(new Event('input'));
    },percent);
    assert.equal(await page.inputValue('#split'),String(percent));
    return (await page.locator('#square').screenshot()).toString('base64');
  }
  const original=await wipe(100);
  await wipe(50);
  await page.click('[data-action="sleeping"]');
  await page.waitForFunction(()=>shot.action==='sleeping'&&!video.paused&&frame>1);
  await page.evaluate(()=>jump(114));await paused();
  const hash='#'+pet.id+'/sleeping/right/115/sitting/9/50';
  assert.equal(await page.evaluate(()=>location.hash),hash);
  await page.reload();await paused();
  assert.deepEqual(await page.evaluate(()=>[location.hash,anchor.frame,$('fixed').hidden,reader]),
    [hash,8,false,null]);
  // Check both sides of the divider against solo views, including all
  // four quadrants when the entire movie frame is on screen.
  for(const view of ['right','left','back','desk','quad']){
    await page.click('#view [data-view="'+view+'"]');
    const images=[await wipe(100),await wipe(0),await wipe(50)];
    if(view==='right')assert(images[0]===original,'Reopening the link changed the reference frame');
    const pixels=await page.evaluate(require('./split-pixels.cjs'),{images,edge:22,columns:view==='quad'?2:1});
    assert(pixels.changes>100,view+' needs two different poses');
    assert.equal(pixels.count,0,view+' changed outside the wipe');
  }
  const second=await page.locator('#second').boundingBox();
  await page.mouse.click(second.x+second.width*.35,second.y+second.height*.62);
  assert.equal(await page.inputValue('#split'),'35');
  await paused();
  assert.equal(await page.evaluate(()=>location.hash),hash.replace('/right/','/quad/').replace(/50$/,'35'));
  // WebKit enforces a write limit for the History API. Simulate a long
  // drag and make sure the final position still makes it to the bookmark.
  const writes=await page.evaluate(()=>{
    const replace=history.replaceState,slider=$('second');
    let count=0;
    history.replaceState=function(...args){count++;return replace.apply(this,args);};
    try{
      for(let n=0;n<350;n++){
        slider.value=n%101;
        slider.dispatchEvent(new Event('input'));
        if($('split').value!==slider.value)throw Error('Divider lagged behind input');
      }
    }finally{history.replaceState=replace;}
    return count;
  });
  assert(writes<25,'Drag flooded history');
  await paused();
  assert.equal(await page.evaluate(()=>location.hash),hash.replace('/right/','/quad/').replace(/50$/,'46'));
  await page.click('#layout');
  await page.click('#view [data-view="right"]');
  await paused();
  await page.reload();await paused();
  assert.equal(await page.evaluate(()=>location.hash),hash.replace(/50$/,'pair'));
  for(const width of [1280,821,390,320]){
    await page.setViewportSize({width,height:740});
    await page.waitForFunction(()=>square.clientWidth===square.parentElement.clientWidth ||
      Math.abs(square.clientHeight+44-square.parentElement.clientHeight)<1);
    const ok=await page.evaluate(()=>{
      const box=id=>$(id).getBoundingClientRect();
      const a=box('fixed'),b=box('current');
      const labels=[...document.querySelectorAll('#wipe span')].map(l=>l.getBoundingClientRect());
      return document.documentElement.scrollWidth===innerWidth && Math.abs(a.width-a.height)<.02 &&
        a.width===b.width && a.height===b.height && a.right===b.left &&
        labels.every(l=>l.bottom<=a.top && l.top>=square.parentElement.getBoundingClientRect().top);
    });
    assert(ok,'Side-by-side frames and labels at '+width);
  }
  await page.click('#view [data-view="quad"]');
  await page.click('#layout');
  await page.click('#pin');
  await paused();
  assert.deepEqual(await page.evaluate(()=>[anchor,$('still').width,$('wipe').hidden,location.hash]),
    [null,1,true,'#'+pet.id+'/sleeping/quad/115']);
  console.log('Pinned frames verified in all five views');
}
async function check(){
  // A complete cast uses identical chapter times. Verify the recording
  // itself as well when the renderer's cache accompanies the portable set.
  const file=path.join(dir,release.cache);
  const cache=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(path.join(dir,'watch.html')).href);
    const ready=()=>page.waitForFunction(()=>!waiting&&!video.seeking&&video.readyState>=2,null,{timeout:8000});
    await ready();
    const {pets,size,fps,groups}=await page.evaluate(()=>JSON.parse(document.querySelector('#bank').textContent));
    assert.equal(fps,24);
    const actions=Object.values(groups).join(' ').split(' ');
    assert.equal(actions.length,41);assert.equal(new Set(actions).size,41);
    assert([512,704,896].includes(size));
    assert(pets.length&&new Set(pets.map(p=>p.id)).size===pets.length);
    if(values.all)assert.equal(pets.length,19);
    let count=0,pairs=0;
    for(const [index,p]of pets.entries()){
      if(values.all){
        assert.equal(p.number,String(index+1).padStart(2,'0'));
        assert.deepEqual(p.shots.map(s=>s.action),actions,p.id+' action sequence');
      }
      assert(p.name&&p.shots.length);
      assert.match(p.id,/^[a-zA-Z0-9]+$/);
      assert.equal(p.movie,release.movie(p.number,p.id));
      if(cache){
        const hash=createHash('sha256');
        for await(const chunk of fs.createReadStream(path.join(dir,p.movie)))hash.update(chunk);
        assert.equal(hash.digest('hex'),cache[p.id]?.hash,p.movie+' differs from the recorded film');
      }
      assert.equal(new Set(p.shots.map(s=>s.action)).size,p.shots.length);
      let start=0;
      for(const [j,s]of p.shots.entries()){
        assert(actions.includes(s.action)&&s.label&&[s.start,s.lead,s.release,s.count].every(Number.isInteger));
        assert.equal(s.start,start);start+=s.count;
        assert(s.lead>0&&s.release>s.lead&&s.count>s.release);
        await page.evaluate(hash=>{location.hash=hash;},p.id+'/'+s.action+'/quad/'+(s.lead+1));
        await page.waitForFunction(([id,key,lead])=>pet.id===id&&shot.action===key&&video.paused&&frame===lead&&
          !waiting&&!video.seeking&&video.readyState>=2,[p.id,s.action,s.lead],{timeout:8000});
        const info=await page.evaluate(()=>[video.videoWidth,video.videoHeight,Math.floor(video.currentTime*fps),
          frame,video.paused,video.getAttribute('src'),Math.round(video.duration*fps)]);
        assert.deepEqual(info,[size*2,size*2,s.start+s.lead,s.lead,true,p.movie,p.frames],p.id+' '+s.action);
        if(j===0){
          for(const view of ['desk','left','right','back','quad']){
            await page.click('#view button[data-view="'+view+'"]');
            const rect=await page.evaluate(()=>{
              const a=square.getBoundingClientRect(),v=video.getBoundingClientRect();
              return [a.width,a.height,v.width/a.width,v.height/a.height,(a.x-v.x)/a.width,(a.y-v.y)/a.height];
            });
            assert.equal(rect[0],rect[1]);assert.equal(rect[2],view==='quad'?1:2);assert.equal(rect[2],rect[3]);
            assert.equal(rect[4],['left','back'].includes(view)?1:0);assert.equal(rect[5],['right','back'].includes(view)?1:0);
          }
          if(p.shots.length>1)pairs+=await checkPoses(page,p);
        }
        count++;
      }
      assert.equal(start,p.frames);
    }
    // Reopen a bookmarked frame from disk. Exercise the user's controls
    // as well as the hash router and the offline media decoder.
    await page.click('#view [data-view="right"]');
    const saved=await page.evaluate(()=>[pet.id,shot.action,frame,view]);
    await page.reload();await ready();
    assert.deepEqual(await page.evaluate(()=>[pet.id,shot.action,frame,view]),saved);
    assert(await page.evaluate(()=>video.paused));
    await page.click('#video');
    assert.equal(await page.evaluate(()=>view),'quad');
    await page.keyboard.press('ArrowRight');await ready();
    assert.equal(await page.evaluate(()=>frame),saved[2]+1);
    await page.keyboard.press('ArrowLeft');await ready();
    assert.equal(await page.evaluate(()=>frame),saved[2]);
    await page.click('#next');await ready();
    const idx=await page.evaluate(()=>frame);
    await page.click('#prev');await ready();
    assert.equal(await page.evaluate(()=>frame),idx-1);
    if(pets.length>1&&pets[0].shots.some(s=>s.action===pets.at(-1).shots.at(-1).action)){
      await page.selectOption('#pets',pets[0].id);await ready();
      assert.deepEqual(await page.evaluate(()=>[video.paused,frame,shot.action]),[true,idx-1,pets.at(-1).shots.at(-1).action]);
    }
    await page.click('[data-rate="0.25"]');assert.equal(await page.evaluate(()=>video.playbackRate),.25);
    await page.click('[data-rate="0.5"]');assert.equal(await page.evaluate(()=>video.playbackRate),.5);
    await page.click('[data-rate="1"]');
    await page.evaluate(()=>jump(shot.count-4));
    await ready();await page.click('#toggle');
    await page.waitForFunction(()=>video.paused&&frame===shot.count-1,null,{timeout:2400});
    await page.click('#restart');
    await page.waitForFunction(()=>!video.paused&&frame>0&&frame<shot.count-1,null,{timeout:2400});
    await page.keyboard.press('Space');await ready();
    assert(await page.evaluate(()=>video.paused));
    for(const [width,height]of [[1440,900],[1280,720],[821,768],[820,740],[390,844],[320,620]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>square.offsetWidth===Math.min(square.parentElement.clientWidth,square.parentElement.clientHeight));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      if(width>820)assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight),height,
        'The chapter list must scroll independently of the film and controls');
    }
    await page.locator('#actions button').last().click();
    await page.waitForFunction(()=>document.querySelector('article').getBoundingClientRect().top<=1);
    assert.equal(await page.evaluate(()=>shot.action),await page.locator('#actions button').last().getAttribute('data-action'));
    const example=pets.find(p=>['sitting','sleeping'].every(k=>p.shots.some(s=>s.action===k)));
    if(example)await checkPinned(page,example,size);
    console.log('Pose comparisons verified:',pairs);
    assert.deepEqual(errors,[]);
    console.log('Offline playback passed:',pets.length,'characters,',count,'chapters,',size+' px per camera');
  }finally{await browser.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
