'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const {read,validate} = require('../tools/validate-plaza.cjs');
const root = path.resolve(__dirname,'../build/site');
const output = process.argv[2];
if (output) fs.mkdirSync(output,{recursive:true});
const works = read(path.join(root,'plaza/index.json'));
assert.throws(()=>validate([...works,works[0]]));
for (const image of ['../../x.png','https://example.org/a.png','x.svg']) {
  assert.throws(()=>validate([{...works[0],image}]));
}
const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json',
  '.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary'};
const server = http.createServer((req,res)=>{
  const name = req.url.split('?')[0].replace(/^\/InkPaw\//,'');
  const file = path.resolve(root,name || 'index.html');
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end(); return;
  }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

async function run() {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:'+server.address().port+'/InkPaw/';
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const errors = [];
    for (const width of [1360,390]) {
      const page = await browser.newPage({viewport:{width,height:880},locale:'zh-CN',
        permissions:['clipboard-read','clipboard-write']});
      page.setDefaultTimeout(18000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
      page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
      page.on('request',r=>{if(/^http/.test(r.url()) && !r.url().startsWith(base)) errors.push(r.url());});
      const snap = async name=>{
        if(output) await page.screenshot({path:path.join(output,width+'-'+name+'.png')});
      };
      const scroll = async selector=>{
        await page.evaluate(s=>document.querySelector(s).scrollIntoView({block:'center'}),selector);
      };
      await page.addInitScript(win=>{
        Object.defineProperty(navigator,'platform',{value:win?'Win32':'MacIntel'});
        Object.defineProperty(navigator,'userAgentData',{value:{platform:win?'Windows':'macOS'}});
      },width===390);
      await page.goto(base);
      await page.addStyleTag({content:'html{scroll-behavior:auto!important}'});
      await page.waitForSelector('#play-card.webgl-live');
      await page.waitForSelector('.p-work',{state:'attached'});
      assert.equal(await page.locator('.active-os').getAttribute('id'),width===390?'win':'mac');
      assert.match(await page.locator('.dl-primary').innerText(),width===390?/Windows/:/macOS/);
      await snap('light');
      if(width===390) {
        await page.click('#menu-btn');
        await page.waitForSelector('#nav.expanded');
        await page.keyboard.press('Escape');
        assert(!await page.isVisible('#nav'));
      }
      await page.click('#theme-btn');
      await page.waitForTimeout(400);
      assert.equal(await page.locator('#diorama').getAttribute('data-wall'),'forest');
      await snap('dark');
      await page.click('#theme-btn');
      for(const lang of ['en','ko','ja','zh-TW','zh-CN']) {
        await page.click('#lang-trigger');
        await page.click('[data-lang="'+lang+'"]');
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
        const issues = await page.evaluate(()=>{
          const missing = [...document.querySelectorAll('[data-t]')].filter(e=>!DICT[curLang][e.dataset.t]).map(e=>e.dataset.t);
          const overflow = [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2).map(e=>e.tagName+'.'+e.className);
          return [...missing,...overflow];
        });
        assert.deepEqual(issues,[],lang+' '+width+' '+issues.join(','));
        if(lang==='en') {await page.waitForTimeout(350);await snap('en');}
      }
      await scroll('#play-card');
      const live = await (await page.locator('#live-frame').elementHandle()).contentFrame();
      assert.equal(await live.evaluate(()=>K.cat.art.mesh.name),'InkPawFullFigure');
      await page.keyboard.down('a');
      await live.waitForFunction(()=>K.keyboard.resolve('KeyA').down);
      await snap('key');
      await page.keyboard.up('a');
      await live.waitForFunction(()=>!K.keyboard.resolve('KeyA').down);
      await live.evaluate(()=>{
        const purr = K.sound.purr.bind(K.sound);
        K.sound.purr = (strength,breath)=>{
          if(K.sound.enabled && strength > .01) window.didPurr=true;
          purr(strength,breath);
        };
      });
      await page.locator('#play-card').click();
      await live.waitForFunction(()=>window.didPurr);
      await snap('pet');
      await page.waitForSelector('[data-act=pet].on');
      for(const name of ['typing','curious','turn','idle']) await page.click('[data-act='+name+']');
      for(const dot of await page.locator('.wdot').all()) await dot.click();
      await page.click('[data-t=dioHide]');
      assert(await page.isVisible('#dio-pet.hidden-pet'));
      await page.click('[data-t=dioWork]');
      await scroll('#diorama');
      await snap('desktop');
      if(width===390) await page.click('#menu-btn');
      await page.click('#nav a[href="#theater"]');
      await page.waitForSelector('#theater-bg.webgl-live');
      for(const story of await page.locator('.story-item').all()) await story.click();
      const storyFrame = await (await page.locator('#story-frame').elementHandle()).contentFrame();
      await storyFrame.waitForFunction(()=>{
        const mouth=K.cat.art.mesh.getObjectByName('Mouth');
        return mouth.morphTargetInfluences[mouth.morphTargetDictionary.Open]>.68;
      });
      assert((await page.locator('#theater-bg').boundingBox()).y>=75,'theater hidden by sticky navigation');
      await snap('story');
      await scroll('#desk-preview');
      await page.waitForSelector('#desk-preview.webgl-live');
      const desk = await (await page.locator('#desk-frame').elementHandle()).contentFrame();
      await desk.evaluate(()=>{
        const set = K.keyboard.setKit;
        K.keyboard.setKit = kit=>{window.lastKit=kit.keyboard;set(kit);};
      });
      for (const kit of ['vinyl','sleeper','soda','rover','radio','reef']) {
        const card = page.locator('[data-dkit='+kit+']');
        await card.scrollIntoViewIfNeeded();
        const before = await page.evaluate(()=>scrollY);
        await card.click();
        await desk.waitForFunction(k=>window.lastKit===k,kit);
        assert.equal(await page.evaluate(()=>scrollY),before,'layout shifted on '+kit);
        assert.equal(await page.locator('#dio-pet-img').getAttribute('src'),'assets/pose-'+kit+'.png');
      }
      await scroll('.desk-stage-card');
      await page.waitForTimeout(450);
      await snap('desks');
      for (const kind of ['desk','skin','all']) {
        await page.click('[data-cf='+kind+']');
        assert.equal(await page.locator('.p-work:visible').count(),works.filter(i=>kind==='all'||i.kind===kind).length);
      }
      await page.locator('.code-copy').first().click();
      await page.waitForFunction(async code=>await navigator.clipboard.readText()===code,works[0].code);
      await page.click('[data-t=aiPeek]');
      await page.click('[data-t=aiCopy]');
      await page.waitForFunction(async()=>await navigator.clipboard.readText()===document.getElementById('prompt-drawer').textContent);
      await scroll('.plaza-grid');
      await page.waitForTimeout(2200);
      await snap('market');
      await scroll('.install-grid');
      await snap('install');
      for (const link of await page.locator('#nav a[href^="#"]').all()) {
        if (!await link.isVisible()) await page.click('#menu-btn');
        const anchor=await link.getAttribute('href');
        await link.click();
        const {top,header,bottom}=await page.evaluate(selector=>({
          top:document.querySelector(selector).getBoundingClientRect().top,
          header:document.querySelector('header').getBoundingClientRect().bottom,
          bottom:document.documentElement.scrollHeight-scrollY-innerHeight
        }),anchor);
        assert(top>=header && (Math.abs(top-76)<1 || bottom<1),anchor+' landed at '+top);
      }
      console.log(width,'passed');
      await page.close();
    }
    const fallback = await browser.newPage({locale:'zh-HK'});
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext = ()=>null;});
    await fallback.goto(base);
    assert.equal(await fallback.locator('html').getAttribute('lang'),'zh-TW');
    assert.equal(await fallback.locator('#live-frame').getAttribute('src'),null);
    await fallback.click('[data-act=turn]');
    assert.match(await fallback.locator('#hero-pet-img').getAttribute('src'),/pose-turn/);
    await fallback.locator('.story-item').last().click();
    assert.equal(await fallback.locator('#theater-img').getAttribute('src'),'assets/pose-yawn.png');
    await fallback.close();
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
