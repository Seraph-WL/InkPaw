// Run after tools/build-site.cjs. Visits local pages only, no downloads.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const server=require('./site-server.cjs');
const out=path.resolve(process.argv[2]||'build/site-review');
fs.mkdirSync(out,{recursive:true});
async function capture(browser,base,width,theme){
  const errors=[],desktop=width>700,height=desktop?880:844;
  const p=await browser.newPage({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1});
  const tag=width+'-'+theme;
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.route('**/*',route=>{
    const url=route.request().url();
    if(/^https?:/.test(url)&&!url.startsWith(base)){errors.push(url);return route.abort();}
    return route.continue();
  });
  await p.addInitScript(({desktop,theme})=>{
    Object.defineProperty(navigator,'platform',{value:desktop?'MacIntel':'iPhone'});
    Object.defineProperty(navigator,'userAgentData',{value:{platform:desktop?'macOS':'iOS'}});
    if(window===window.top)localStorage.setItem('inkpaw.theme',theme);
  },{desktop,theme});
  await p.goto(base);
  await p.addStyleTag({content:'html{scroll-behavior:auto!important}'});
  await p.waitForSelector('#play-card.webgl-live');
  await p.waitForSelector('.p-work');
  await p.evaluate(()=>document.fonts.ready);
  let count=0;
  async function align(selector){
    const element=p.locator(selector);
    const h=Math.ceil((await element.boundingBox()).height);
    await p.setViewportSize({width,height:Math.max(height,150+h)});
    await element.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await p.mouse.move(1,3);
    await p.waitForTimeout(200);
    await element.evaluate(async el=>{
      await Promise.all([...el.querySelectorAll('img[src]')].filter(i=>i.offsetWidth).map(i=>i.decode()));
    });
  }
  async function shot(key,selector){
    const file=path.join(out,tag+'-'+key+'.png');
    await p.mouse.move(1,3);
    const el=p.locator(selector);
    await p.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    });
    // Do not hide problems with a fixed sleep or by disabling animations.
    // The tallest mobile sections are photographed at their full height.
    if (!selector.startsWith('dialog')) {
      await p.waitForFunction(sel=>[...document.querySelector(sel).querySelectorAll('[data-reveal]')].every(node=>
        !node.getClientRects().length || (node.classList.contains('is-shown') && getComputedStyle(node).opacity==='1')
      ), selector, {timeout:5000});
    }
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tag+' horizontal scroll');
    if(key==='hero') {
      const position=await el.boundingBox();
      await p.screenshot({path:file,clip:{x:0,y:0,width,height:Math.ceil(position.y+position.height)}});
    }else if(selector.startsWith('dialog'))await p.screenshot({path:file});
    else await el.screenshot({path:file});
    assert.equal(fs.readFileSync(file).readUInt32BE(16),width);
    console.log(tag,key);count++;
  }
  await align('.hero');await p.evaluate(()=>scrollTo(0,0));
  await p.waitForTimeout(420);await shot('hero','.hero');
  await align('#cast');await p.waitForTimeout(400);await shot('cast','#cast');
  await p.setViewportSize({width,height});
  await p.click('#cast-board button:last-child');
  await p.click('[data-view=space]');
  await p.locator('#portrait-img').evaluate(i=>i.decode());
  await shot('portrait','dialog#portrait');
  await p.keyboard.press('Escape');
  await align('#journal');
  await p.waitForSelector('#press canvas:visible');
  await shot('journal','#journal');
  await p.click('[data-post=weekly]');
  await p.locator('#post-image').evaluate(i=>i.decode());
  await shot('letter','#journal');
  await align('#theater');
  await p.waitForSelector('#theater-bg.webgl-live');
  const theater=await (await p.locator('#story-frame').elementHandle()).contentFrame();
  await p.click('[data-story=music]');
  await theater.waitForFunction(()=>K.scene.getObjectByName('musicHeadphones')?.visible && document.querySelector('#music-plate.visible'));
  await p.waitForTimeout(1190);
  await shot('music','#theater');
  for(const [cue,key] of [['waiting','ai'],['done','ready'],['raincoat','clothes']]){
    await p.click('[data-cue='+cue+']');
    await theater.waitForFunction(c=>c==='raincoat'?K.cat.outfit.slots.torso?.id===c:
      c==='done'?K.scene.getObjectByName('agentConfetti')?.visible:K.scene.getObjectByName('readingGlasses')?.visible,cue);
    await p.waitForTimeout(({waiting:1070,done:485,raincoat:790})[cue]);
    await shot(key,'#theater');
  }
  await align('#desktop');
  for(const [action,key] of [['peek','peek'],['private','privacy']]){
    await p.click('[data-state='+action+']');
    await p.locator('#dio-pet-img').evaluate(i=>i.decode());await p.waitForTimeout(420);await shot(key,'#desktop');
    if(action==='peek'){
      await p.click('.edge-return');
      assert(await p.locator('[data-state=work].on').count());
    }
  }
  await align('#desks');await p.waitForSelector('#desk-preview.webgl-live');
  await p.click('[data-dkit='+(theme==='dark'?'moon':'lantern')+']');
  await p.waitForTimeout(460);await shot('desks','#desks');
  await p.click('[data-series=classic]');
  await align('#desks');
  await p.waitForTimeout(450);
  await shot('classic','#desks');
  if(theme==='light')fs.copyFileSync(path.join(out,tag+'-classic.png'),path.join(out,width+'-desks.png'));
  await align('#studio');await shot('studio','#studio');
  await p.setViewportSize({width,height});
  await p.locator('.p-work [data-t=tryDesk]').first().click();
  await p.waitForSelector('#work-stage.webgl-live');await p.waitForTimeout(430);
  await shot('workshop','dialog#workshop');await p.keyboard.press('Escape');
  // Preview the guides on both platforms without fetching any release files.
  if (!desktop) await p.click('[data-os=win]');
  await align('#install');await shot('install','#install');
  assert.deepEqual(errors,[]);assert.equal(count,16);
  await p.close();
}
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/InkPaw/';
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const width of [1360,390])for(const theme of ['light','dark'])await capture(b,base,width,theme);
    fs.copyFileSync(path.join(__dirname,'site-review.html'),path.join(out,'index.html'));
  }finally{await b.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
