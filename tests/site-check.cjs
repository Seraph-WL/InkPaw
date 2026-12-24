'use strict';
const fs = require('node:fs');
const path = require('node:path');
const server = require('./site-server.cjs');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const {read,validate} = require('../tools/validate-plaza.cjs');
const root = path.resolve(__dirname,'../build/site');
const output = process.argv[2];
if (output) fs.mkdirSync(output,{recursive:true});
const InkDesk = require('../companion/web/inkdesk.js');
const release = structuredClone(require('../site/release.js'));
// Check the same links in both the public build and the local installer preview.
const localPackages = fs.existsSync(path.join(root,'downloads/SHA256SUMS'));
if (localPackages) {
  const v=require('../companion/win/package.json').version;
  release.mac.filename=`InkPaw-${v}.dmg`;
  release.mac.archiveName=`InkPaw-${v}-mac.zip`;
  release.win.filename=`InkPaw-Setup-${v}-x64.exe`;
  release.win.archiveName=`InkPaw-Portable-${v}-x64.zip`;
  for (const [pkg,zip] of [[release.mac,'archive'],[release.win,'portable']]) {
    pkg.url='downloads/'+pkg.filename;
    pkg[zip]='downloads/'+pkg.archiveName;
  }
  release.checksums='downloads/SHA256SUMS';
}
const works = read(path.join(root,'plaza/index.json'));
const {desk:sample} = works.find(i=>i.kind==='desk');
for (const desk of [null,{...sample,kit:'../../x'},{...sample,ornament:'invalid'},
  {...sample,colors:{...sample.colors,top:'#fff'}},{...sample,colors:{...sample.colors,cup:'#abcdef00'}}]) {
  assert.throws(()=>validate([{...works[0],desk},...works.slice(1)]));
}
assert.throws(()=>validate([...works,works[0]]));
for (const image of ['../../x.png','https://example.org/a.png','x.svg']) {
  assert.throws(()=>validate([{...works[0],image},...works.slice(1)]));
}
assert.throws(()=>validate([{...works[0],kind:'skin'},...works.slice(1)]));
assert.equal(works.length,5);
const liveSource=fs.readFileSync(path.join(root,'companion/web/keyboard.js'),'utf8');
assert(!/drawCable|cable\.mesh/.test(liveSource));
assert.deepEqual(fs.readFileSync(path.join(root,'companion/web/pet-art/inkpaw-full.glb')),
  fs.readFileSync(path.join(__dirname,'../companion/web/pet-art/inkpaw-full.glb')));
for(const file of fs.readdirSync(root,{recursive:true}).filter(f=>/\.(js|html|json|txt|css)$/i.test(f))){
  assert.doesNotMatch(fs.readFileSync(path.join(root,file),'utf8'),/deepseek|\.inkskin|社区集市|涂装概念稿/i,file);
}
async function checkPlatformChoices(browser,base) {
  for(const [platform,hints,touch] of [
    ['MacIntel',null,5], ['Win32',{platform:'Windows',mobile:true},1],
    ['iPhone',{platform:'iOS'},5], ['Linux x86_64',{platform:'Linux'},0], ['Darwin',null,0]
  ]) {
    const page = await browser.newPage({locale:'en',viewport:{width:390,height:844}});
    await page.addInitScript(({platform,hints,touch})=>{
      HTMLCanvasElement.prototype.getContext = ()=>null;
      Object.defineProperties(navigator,{
        platform:{value:platform},userAgentData:{value:hints},maxTouchPoints:{value:touch}
      });
    },{platform,hints,touch});
    await page.goto(base);
    assert(!await page.isVisible('.os-badge'),platform);
    assert.equal(await page.locator('.hero [download]').count(),0,platform);
    assert.equal(await page.getAttribute('#hero-download','href'),'#install');
    await page.click('#hero-other');
    assert.equal(await page.getAttribute('#install .dl-primary','href'),release.win.url);
    assert.equal(await page.getAttribute('.os-picker [aria-pressed=true]','data-os'),'win');
    assert(!await page.isVisible('.os-badge'));
    if (platform==='Linux x86_64') {
      // Use a small, harmless local fixture for a relative preview URL.
      await page.evaluate(()=>Object.assign(RELEASE.mac,{
        url:'LICENSE',archive:'missing.zip',mirror:'LICENSE?mirror',command:'sample command'
      }));
      await page.click('[data-os=mac]');
      await page.click('[data-t=cliBtn]');
      assert.equal(await page.textContent('#hero-cli-cmd'),'sample command');
      const [file] = await Promise.all([page.waitForEvent('download'),page.click('#install .dl-primary')]);
      assert.equal(file.suggestedFilename(),release.mac.filename);
      assert.deepEqual(fs.readFileSync(await file.path()),fs.readFileSync(path.join(root,'LICENSE')));
      await page.click('.archive-link');
      await page.waitForSelector('[data-t=noPackage]:visible');
      const [mirror] = await Promise.all([page.waitForEvent('download'),page.click('[data-t=dlMirror]')]);
      assert.equal(mirror.suggestedFilename(),release.mac.filename);
      assert(!await page.isVisible('[data-t=noPackage]'));
      assert.equal(await page.textContent('.package-name'),release.mac.filename);
      await page.click('[data-os=win]');
      for(const selector of ['[data-t=dlMirror]','[data-t=cliBtn]','#cli-drawer']) {
        assert(!await page.isVisible(selector));
      }
    }
    assert.equal(page.url(),base+'#install');
    await page.close();
  }
}

async function checkReadingMotion(browser,base) {
  const page=await browser.newPage({viewport:{width:1360,height:770},reducedMotion:'no-preference'});
  // Isolate scroll geometry from GPU warm-up. The full tour below exercises WebGL.
  await page.addInitScript(()=>{ HTMLCanvasElement.prototype.getContext=()=>null; });
  await page.goto(base);
  await page.waitForSelector('.p-work',{state:'attached'});
  const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const scroll=async selector=>{
    await page.evaluate(s=>document.querySelector(s).scrollIntoView({block:'start',behavior:'instant'}),selector);
    await frame();
  };
  const shown=selector=>page.locator(selector).evaluate(el=>[...el.querySelectorAll('[data-reveal]')].every(n=>
    !n.getClientRects().length || (getComputedStyle(n).opacity==='1' && !n.classList.contains('is-landing'))));
  const depth=()=>page.evaluate(()=>{
    const dy=(sel,pseudo)=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector(sel),pseudo).transform).m42;
    return [dy('.press-drawer'),dy('.print-daily'),dy('.mood-inset'),dy('#studio','::before')];
  });
  const progress=()=>page.evaluate(()=>{
    const el=document.querySelector('header .reading-progress'), style=getComputedStyle(el);
    return [el.getBoundingClientRect().height,new DOMMatrixReadOnly(style.transform).m11,style.backgroundColor];
  });
  assert.deepEqual(await progress(),[2,0,'rgb(247, 202, 69)']);
  assert.equal(await page.locator('.hero[data-reveal], .hero [data-reveal]').count(),0);
  assert.equal(await page.locator('.hero').evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.deepEqual(await page.locator('#journal .sec-head').evaluate(el=>{
    const s=getComputedStyle(el);return [s.opacity,new DOMMatrixReadOnly(s.transform).m42];
  }),['0',16]);
  for (const [id,count] of [['#cast-board',19],['#editions',8],['#classic',6],['.palette-grid',5],['.install-steps',3]]) {
    const delays=await page.locator(id+' > [data-reveal]').evaluateAll(nodes=>nodes.map(el=>el.style.getPropertyValue('--stagger')));
    assert.deepEqual(delays,Array.from({length:count},(_,i)=>Math.min(45*i,240)+'ms'),id);
  }
  await scroll('#journal');
  const journal=page.locator('#journal .sec-head');
  await page.waitForFunction(()=>document.querySelector('#journal .sec-head').classList.contains('is-shown'));
  await page.waitForFunction(()=>[...document.querySelectorAll('#journal [data-reveal]')].every(n=>
    n.classList.contains('is-shown') && !n.classList.contains('is-landing') && getComputedStyle(n).opacity==='1'));
  assert.equal(await journal.evaluate(el=>getComputedStyle(el).transform),'none');
  const [press,paper,inset,lamp]=await depth();
  assert(press!==0 && press===-paper && Math.abs(press)<=12);
  assert(inset!==0 && Math.abs(inset)<=10 && lamp!==0 && Math.abs(lamp)<=16);
  await scroll('.hero');
  await scroll('#journal');
  assert(await shown('#journal'),'returning to a section must not replay the entry');
  await page.evaluate(()=>window.scrollBy({top:380,behavior:'instant'}));
  await frame();
  assert((await depth())[0]>press);
  const fraction=await page.evaluate(()=>scrollY/(document.documentElement.scrollHeight-innerHeight));
  assert(Math.abs((await progress())[1]-fraction)<.0001);
  await scroll('.hero');
  // Test immediate reveal before the browser starts its smooth scroll.
  for(const selector of ['#desks','#studio','#install']) {
    const visible=await page.evaluate(id=>{
      document.querySelector('header a[href="'+id+'"]').click();
      return [...document.querySelectorAll(id+' [data-reveal]')].every(n=>getComputedStyle(n).opacity==='1');
    },selector);
    assert(visible,selector);
    if(selector==='#desks'){
      for(const id of ['#cast','#journal','#theater','#desktop'])assert(await shown(id),id+' faded during anchor travel');
      assert(!await shown('#install'),'unvisited sections should still reveal normally');
    }
  }
  await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  await frame();
  assert.equal((await progress())[1],1);
  await page.click('#theme-btn');
  assert.equal((await progress())[2],'rgb(244, 192, 82)');
  await page.setViewportSize({width:960,height:770});
  await frame();
  assert.deepEqual(await depth(),[0,0,0,0]);
  await page.setViewportSize({width:961,height:770});
  await frame();
  assert((await depth())[0]!==0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await frame();
  assert.deepEqual(await depth(),[0,0,0,0]);
  assert(await shown('body'));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'?landing#studio');
  await page.waitForSelector('.p-work',{state:'attached'});
  assert(await shown('#studio'),'late palette cards on a deep link');
  await page.close();
  const plain=await browser.newPage({javaScriptEnabled:false});
  await plain.goto(base);
  assert(await plain.locator('[data-reveal]').evaluateAll(nodes=>nodes.every(n=>
    getComputedStyle(n).opacity==='1' && getComputedStyle(n).transform==='none')));
  await plain.close();
  console.log('PASS reading progress, reveal, stagger, anchors, depth, reduced motion and no JS');
}

async function run() {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:'+server.address().port+'/InkPaw/';
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const errors = [];
    await checkReadingMotion(browser,base);
    await checkPlatformChoices(browser,base);
    for (const width of [1360,390]) {
      const page = await browser.newPage({viewport:{width,height:880},locale:'zh-CN',
        permissions:['clipboard-read','clipboard-write']});
      page.setDefaultTimeout(18000);
      page.on('pageerror',e=>{console.warn(e.message);errors.push(e.message);});
      page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
      page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
      page.on('request',r=>{if(/^http/.test(r.url()) && !r.url().startsWith(base) && ![release.mac.url,release.mac.archive,release.win.url,release.win.portable,release.checksums].includes(r.url())) errors.push(r.url());});
      const snap = async name=>{
        if (!output) return;
        await page.waitForFunction(()=>[...document.querySelectorAll('[data-reveal]')].every(n=>{
          const r=n.getBoundingClientRect();
          const seen=Math.min(innerHeight,r.bottom)-Math.max(0,r.top);
          return !r.height || seen<r.height*.12 || getComputedStyle(n).opacity==='1';
        }));
        await page.screenshot({path:path.join(output,width+'-'+name+'.png')});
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
      // Placeholder and real canvas must occupy the same camera gate.
      for (const [frameId,posterId] of [['live-frame','hero-pet-img'],['story-frame','theater-img'],['desk-frame','desk-3d-img']]) {
        const match = await page.evaluate(([frameId,posterId])=>{
          const frame=document.getElementById(frameId), image=document.getElementById(posterId);
          return Math.abs(frame.clientWidth-image.clientWidth)<2 && Math.abs(frame.clientHeight-image.clientHeight)<2;
        },[frameId,posterId]);
        assert(match,frameId+' poster size mismatch');
      }
      const detected = width===390 ? 'win' : 'mac';
      assert.equal(await page.getAttribute('.os-picker [aria-pressed=true]','data-os'),detected);
      assert.equal(await page.getAttribute('.os-picker button:has(.os-badge)','data-os'),detected);
      const heroLink=page.locator('#hero-download');
      const secondary=page.locator('#hero-other');
      const opposite=detected==='mac'?'win':'mac';
      assert.equal(await heroLink.getAttribute('href'),release[detected].url);
      assert.match(await heroLink.innerText(),detected==='win'?/Windows/:/macOS/);
      assert.equal(await secondary.innerText(),opposite==='mac'?'也有 macOS 版':'也有 Windows 版');
      assert.deepEqual(await page.locator('#nav a').evaluateAll(links=>links.map(a=>[a.hash,a.textContent])),[
        ['#cast','伙伴'],['#journal','手账'],['#theater','放映厅'],['#desktop','桌面'],['#desks','小书桌'],['#studio','配色工坊']]);
      assert.equal(await page.locator('#nav a.on').count(),0);
      const jump=page.locator('.head-tools a[href="#install"]');
      assert(await jump.isVisible());
      assert.equal(await jump.innerText(),'免费下载');
      assert.equal(await page.locator('.hero :is(.os-picker,.archive-link,#install-guide,#install,.package-links)').count(),0);
      assert.equal(await page.locator('.hero .cta-row a').count(),2);
      assert.equal(await page.innerText('.hero [data-t=f1d]'),'17 只猫、可卡与大肥鱼');
      assert.equal(await page.locator('body > section#install.section + footer').count(),1);
      assert.equal(await page.locator('#studio ~ section#install').count(),1);
      assert.equal(await page.locator('#install .install-steps li:visible svg').count(),3);
      assert.equal(await page.locator('#install details').count(),0);
      assert(await page.locator('#install').evaluate(el=>{
        const a=el.querySelector('.installer-files').getBoundingClientRect();
        const b=el.querySelector('#install-guide').getBoundingClientRect();
        return innerWidth>960 ? a.right<b.left : a.bottom<b.top;
      }),'download and instruction columns');
      assert.equal(await page.locator('#install .package-links a:visible').count(),3);
      assert.equal(await page.getAttribute('#install [data-t=history]','href'),release.releasesPage);
      assert(await page.isVisible('#install-tip'));
      const initial=await page.locator('.hero').boundingBox();
      await snap('light');
      if(!localPackages) await page.route(release[detected].url,route=>route.fulfill({body:'fixture',headers:{
        'Content-Disposition':'attachment; filename="'+release[detected].filename+'"','Content-Type':'application/octet-stream'}}));
      const [mainFile]=await Promise.all([page.waitForEvent('download'),heroLink.click()]);
      assert.equal(mainFile.suggestedFilename(),release[detected].filename);
      assert.equal(await page.evaluate(()=>scrollY),0);
      assert.deepEqual(await page.locator('.hero').boundingBox(),initial,'downloading changed the hero');
      const guideJump=page.locator('#download-notice a[href="#install"]');
      assert(await guideJump.isVisible());
      assert.match(await guideJump.innerText(),/查看 3 步安装引导/);
      await snap('download');
      const atInstall=async()=>{
        await page.waitForFunction(()=>location.hash==='#install' && document.querySelector('#install-title').getBoundingClientRect().top<innerHeight);
        assert(await page.locator('#download-notice').isHidden());
      };
      await guideJump.click();await atInstall();
      assert.equal(await page.getAttribute('.os-picker [aria-pressed=true]','data-os'),detected);
      await page.click('.brand');
      await secondary.click();await atInstall();
      assert.equal(await page.getAttribute('.os-picker [aria-pressed=true]','data-os'),opposite);
      assert.equal(await heroLink.getAttribute('href'),release[detected].url);
      await page.click('.brand');
      await jump.click();await atInstall();
      assert.equal(await page.getAttribute('.os-picker [aria-pressed=true]','data-os'),detected);
      for (const platform of [detected,detected==='mac'?'win':'mac']) {
        const mac = platform==='mac';
        const config = release[platform];
        if (platform!==detected) await page.click('[data-os='+platform+']');
        assert.equal(await page.getAttribute('.os-picker [aria-pressed=true]','data-os'),platform);
        assert.equal(await page.getAttribute('.os-picker button:has(.os-badge)','data-os'),detected);
        assert.match(config.url,mac?/\.dmg$/:localPackages?/Setup-.*-x64\.exe$/:/-setup\.exe$/);
        assert.equal(await page.getAttribute('#checksums','href'),release.checksums);
        for(const [selector,url,filename,steps] of [
          ['.dl-primary',config.url,config.filename,mac?['macHint','macS2','macS3']:['winHint','winS2','winS3']],
          ['.archive-link',mac?config.archive:config.portable,config.archiveName,
            mac?['unpackZip','macS2','macS3']:['unpackZip','runPortable','winTray']]
        ]) {
          const link = page.locator('#install '+selector);
          assert.equal(await link.getAttribute('href'),url);
          assert.equal(await link.getAttribute('download'),filename);
          if(!localPackages) await page.route(url,route=>route.fulfill({body:'fixture',headers:{
            'Content-Disposition':'attachment; filename="'+filename+'"','Content-Type':'application/octet-stream'
          }}));
          const [file] = await Promise.all([page.waitForEvent('download'),link.click()]);
          assert.equal(file.suggestedFilename(),filename);
          const expected=localPackages ? fs.readFileSync(path.join(root,url)) : Buffer.from('fixture');
          assert(fs.readFileSync(await file.path()).equals(expected),filename);
          assert.equal(page.url(),base+'#install');
          assert(await page.isVisible('#install-guide'));
          assert(await page.isHidden('#download-notice'));
          assert.equal(await page.textContent('.package-name'),filename);
          assert.deepEqual(await page.locator('.install-steps span').evaluateAll(items=>items.map(s=>s.dataset.t)),steps);
          assert.equal(await page.isVisible('[data-t=macAccess]'),mac);
          assert.match(await page.locator('#install-tip').innerText(),mac?/隐私与安全性/:/SmartScreen/);
          assert(!await page.isVisible('#install [data-t=noPackage]'));
          if(platform===detected && selector==='.dl-primary')await snap('install');
        }
      }
      await page.click('[data-os='+detected+']');
      await page.click('.brand');
      await page.waitForFunction(()=>scrollY===0);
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
        const fishName=await page.locator('#cast-board button').last().locator('span').innerText();
        assert(fishName && (await page.locator('.hero [data-t=f1d]').innerText()).includes(fishName.replace(/^(蓝色|藍色)/,'')),lang+' inconsistent hero nickname');
        assert((await page.locator('[data-t=castNote]').innerText()).includes(fishName),lang+' inconsistent cast nickname');
        const issues = await page.evaluate(()=>{
          const missing = [...document.querySelectorAll('[data-t]')].filter(e=>!DICT[curLang][e.dataset.t]).map(e=>e.dataset.t);
          const overflow = [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2).map(e=>e.tagName+'.'+e.className);
          const keys = Object.keys(DICT['zh-CN']);
          return [...missing,...overflow,...keys.filter(k=>!DICT[curLang][k])];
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
      assert.deepEqual(await page.locator('[data-act]').evaluateAll(btns=>btns.map(b=>b.dataset.act)),
        ['idle','typing','music','thinking','pet']);
      await page.click('[data-act=typing]');
      await live.waitForFunction(()=>K.keyboard.resolve('KeyF').down||K.keyboard.resolve('KeyD').down);
      await page.click('[data-act=music]');
      await live.waitForFunction(()=>K.scene.getObjectByName('musicHeadphones')?.visible);
      await page.click('[data-act=thinking]');
      await live.waitForFunction(()=>K.scene.getObjectByName('readingGlasses')?.visible);
      await page.click('[data-act=idle]');
      await live.waitForFunction(()=>!K.scene.getObjectByName('readingGlasses')?.visible);
      await scroll('#cast');
      assert.equal(await page.locator('#cast-board button').count(),19);
      for(let i=0;i<19;i++){
        await page.locator('#cast-board button').nth(i).click();
        for(const angle of ['front','side','space','rest']){
          await page.click('[data-view='+angle+']');
          const photo=await page.locator('#portrait-img').evaluate(async img=>{await img.decode();return img.src.split('/').pop();});
          assert.equal(photo,String(i+1).padStart(2,'0')+'-'+angle+'.webp');
        }
        await page.keyboard.press('Escape');
      }
      await scroll('#journal');
      assert.equal(await page.locator('#type-list button').count(),136);
      assert.equal(await page.locator('#type-list button.rare').count(),16);
      await page.waitForSelector('#press canvas:visible');
      await snap('reading');
      await page.click('#type-clear');
      for(const text of ['云','窗','墨'])await page.locator('#type-list').getByText(text,{exact:true}).first().click();
      assert.equal(await page.locator('#type-count').textContent(),'3/3');
      await page.click('#press');
      await page.click('[data-post=weekly]');
      assert.match(await page.getAttribute('#post-image','src'),/zh-CN-weekly/);
      await page.click('[data-post=today]');
      await scroll('#desktop');
      for(const state of ['peek','private']){
        await page.click('[data-state='+state+']');
        assert.equal(await page.getAttribute('#dio-pet-img','src'),'assets/pose-'+state+'.png');
      }
      for(const dot of await page.locator('.wdot').all()) await dot.click();
      await page.click('[data-t=dioHide]');
      assert(await page.isVisible('#dio-pet.hidden-pet'));
      await page.click('[data-t=dioWork]');
      await scroll('#diorama');
      await snap('desktop');
      if(width===390) await page.click('#menu-btn');
      await page.click('#nav a[href="#theater"]');
      await page.waitForSelector('#theater-bg.webgl-live');

      const storyFrame = await (await page.locator('#story-frame').elementHandle()).contentFrame();
      assert.equal(await page.locator('#phone-pick option').count(),12);
      await page.click('[data-story=music]');
      await storyFrame.waitForFunction(()=>document.querySelector('#music-plate')?.classList.contains('visible'));
      for(const style of ['phonesBloom','lantern','lagoon']){
        await page.selectOption('#phone-pick',style);
        await storyFrame.waitForFunction(name=>K.scene.getObjectByName('musicHeadphones')?.userData.style===name,style);
      }
      for(const [cue,mesh] of [['thinking','readingGlasses'],['waiting','readingGlasses'],['error','agentSweat'],['done','agentConfetti']]){
        await page.click('[data-cue='+cue+']');
        await storyFrame.waitForFunction(name=>K.scene.getObjectByName(name)?.visible,mesh);
      }
      for(const cue of ['sweater','raincoat']){
        await page.click('[data-cue='+cue+']');
        await storyFrame.waitForFunction(c=>K.cat.outfit.slots.torso?.id===c,cue);
      }
      await page.click('.more-scenes summary');
      await page.click('[data-cue=yawn]');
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
      const readKits=async(id,count)=>{
        await page.mouse.move(1,3);
        const root=page.locator('#'+id+'.kit-picker');
        assert.equal(await root.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
        const cards=await root.locator('.kit-btn').evaluateAll(nodes=>nodes.map(n=>{
          const box=n.getBoundingClientRect(),thumb=n.querySelector(':scope > .thumb'),meta=n.querySelector(':scope > .meta');
          const badge=thumb.querySelector(':scope > .on-dot'),r=thumb.getBoundingClientRect(),b=badge.getBoundingClientRect();
          return {width:box.width,height:box.height,ratio:r.width/r.height,
            subtitle:meta.querySelector(':scope > small').innerText,title:meta.querySelector(':scope > strong').innerText,
            parts:[...n.children].map(x=>x.className),label:badge.textContent,
            selected:b.width>0,top:b.top-r.top,right:r.right-b.right};
        }));
        assert.equal(cards.length,count);
        assert.equal(cards.filter(c=>c.selected).length,1);
        for(const c of cards){
          assert.deepEqual(c.parts,['thumb','meta']);
          assert(c.title && c.subtitle.includes('·') && c.label==='试搭中');
          assert(Math.abs(c.ratio-2)<.02,'thumbnail ratio '+id);
          if(c.selected)assert(c.right>=0 && c.right<=10 && c.top>=0 && c.top<=10,id+' selection badge is not top right');
        }
        return cards;
      };
      const illustrated=await readKits('editions',8);
      assert.equal(illustrated[0].subtitle,'靛蓝 · 金桂与满月');
      for (const kit of ['lantern','blossom','postal','fizz','harvest','roast','lagoon','moon','vinyl','sleeper','soda','rover','radio','reef']) {
        if(kit==='vinyl')await page.click('[data-series=classic]');
        const card = page.locator('[data-dkit='+kit+']');
        await card.scrollIntoViewIfNeeded();
        // Measure from the final card position, not a moving hit box.
        await page.waitForFunction(id=>{
          const node=document.querySelector('[data-dkit='+id+']');
          return node.classList.contains('is-shown') && !node.classList.contains('is-landing');
        },kit);
        await card.scrollIntoViewIfNeeded();
        const before = await page.evaluate(()=>scrollY);
        await card.click();
        await desk.waitForFunction(k=>window.lastKit===k,kit);
        assert(await card.evaluate(node=>{
          const thumb=node.querySelector('.thumb').getBoundingClientRect();
          const badge=node.querySelector('.on-dot').getBoundingClientRect();
          return badge.width>0 && badge.top>=thumb.top && badge.top-thumb.top<=10 &&
            badge.right<=thumb.right && thumb.right-badge.right<=10;
        }),kit+' selection badge');
        assert.equal(await page.evaluate(()=>scrollY),before,'layout shifted on '+kit);
        assert.equal(await page.locator('#dio-pet-img').getAttribute('src'),'assets/pose-'+kit+'.png');
      }
      const classic=await readKits('classic',6);
      for(const a of illustrated)for(const b of classic){
        assert(Math.abs(a.width-b.width)<=2 && Math.abs(a.height-b.height)<=2,'kit size mismatch '+JSON.stringify([a,b]));
      }
      console.log(width,'desk cards',illustrated[0].width,illustrated[0].height,classic[0].width,classic[0].height);
      await scroll('.desk-stage-card');
      await page.waitForTimeout(450);
      await snap('desks');
      assert.equal(await page.locator('.p-work:visible').count(),works.length);
      assert.equal(await page.locator('#desks [download]').count(),0);
      await scroll('.palette-grid');
      await page.waitForFunction(()=>[...document.querySelectorAll('.palette-grid .p-work')].every(node=>
        node.classList.contains('is-shown') && !node.classList.contains('is-landing')));
      const levels=await page.locator('.palette-grid .p-work').evaluateAll(cards=>cards.map(card=>{
        const body=card.querySelector('.p-body');
        return {top:card.getBoundingClientRect().top, column:[card,body].every(el=>
          getComputedStyle(el).display==='flex' && getComputedStyle(el).flexDirection==='column'),
          buttons:['tryDesk','deskFile','copyCode'].map(key=>card.querySelector('[data-t='+key+']').getBoundingClientRect().top)};
      }));
      assert.equal(levels.length,5);
      assert(levels.every(c=>c.column));
      if(width===1360)assert.equal(new Set(levels.map(c=>c.buttons[0])).size,1,'five 3D trial buttons must have exactly equal top');
      for(const a of levels)for(const b of levels)if(a.top===b.top)assert.deepEqual(a.buttons,b.buttons,'palette actions are not level');
      console.log(width,'3D button tops',levels.map(c=>c.buttons[0]));
      const first = works.find(i=>i.kind==='desk');
      const code = InkDesk.encode(InkDesk.work(first.title['zh-CN'],first.desk));
      await page.locator('.p-work[data-kind=desk] .code-copy').first().click();
      await page.waitForFunction(async code=>await navigator.clipboard.readText()===code,code);
      assert.deepEqual(InkDesk.parse(code).desk,first.desk);
      const file = async (button,suffix)=>{
        const [download] = await Promise.all([page.waitForEvent('download'),button.click()]);
        assert(download.suggestedFilename().endsWith(suffix));
        return fs.readFileSync(await download.path());
      };
      assert.deepEqual(InkDesk.parse(String(await file(page.locator('[data-t=deskFile]').first(),'.inkdesk.json'))).desk,first.desk);
      await page.locator('[data-t=tryDesk]').first().click();
      await page.waitForSelector('#work-stage.webgl-live');
      const preview = await (await page.locator('#work-frame').elementHandle()).contentFrame();
      await preview.waitForFunction(kit=>K.cup.model.name==='drink-'+kit,first.desk.kit);
      await page.fill('#work-name','雨夜 · 茶室');
      await page.fill('#work-author','墨友');
      await page.selectOption('#work-kit','reef');
      await page.selectOption('#work-ornament','pinwheel');
      const colors = {top:'#faeaca',modifier:'#8db7a4',accent:'#fb6556',case:'#10473f',mouse:'#ff3344',cup:'#ffaa00'};
      await page.fill('#work-json','{"top":"red"}');
      await page.click('#work-apply');
      assert.equal(await page.inputValue('[name=top]'),first.desk.colors.top);
      await page.fill('#work-json',JSON.stringify(colors));
      await page.click('#work-apply');
      await preview.waitForFunction(c=>K.keyboard.resolve('KeyA').base.getHexString()===c.top.slice(1) &&
        K.mouseProp.hitMeshes[0].material.color.getHexString()===c.mouse.slice(1) &&
        K.cup.model.name==='drink-reef' && K.cup.group.userData.glaze.body.color.getHexString()===c.cup.slice(1),colors);
      await page.evaluate(()=>document.querySelector('#workshop').scrollTop=0);
      await snap('workshop');
      const data = await file(page.locator('#work-file'),'.inkdesk.json');
      const work = InkDesk.parse(String(data));
      assert.deepEqual(work.desk,{colors,kit:'reef',ornament:'pinwheel'});
      assert.equal(work.name,'雨夜 · 茶室');
      assert.equal(work.author,'墨友');
      const png = await file(page.locator('#work-poster'),'.png');
      assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16),1200);
      if(output) {
        fs.writeFileSync(path.join(output,width+'-poster.png'),png);
        fs.writeFileSync(path.join(output,width+'.inkdesk.json'),data);
      }
      await page.click('#work-copy-json');
      await page.waitForFunction(async text=>await navigator.clipboard.readText()===text,String(data));
      await page.keyboard.press('Escape');
      await page.click('.mix-open');
      await page.waitForSelector('#workshop[open]');
      await page.click('#work-close');
      await page.click('[data-t=aiOpen]');
      await page.waitForSelector('#workshop[open]');
      await page.click('#work-close');
      await page.click('[data-t=aiPeek]');
      await page.click('[data-t=aiCopy]');
      await page.waitForFunction(async()=>await navigator.clipboard.readText()===document.getElementById('prompt-drawer').textContent);
      await scroll('.palette-grid');
      await page.waitForTimeout(2200);
      await snap('studio');
      for (const link of await page.locator('#nav a[href^="#"]').all()) {
        if (!await link.isVisible()) await page.click('#menu-btn');
        const anchor=await link.getAttribute('href');
        await link.click();
        await page.waitForFunction(hash=>document.querySelector('#nav a.on')?.hash===hash,anchor);
        assert.equal(await page.locator('#nav a.on').count(),1);
        assert.equal((await page.locator('header').boundingBox()).y,0);
        const {top,header,bottom}=await page.evaluate(selector=>({
          top:document.querySelector(selector).getBoundingClientRect().top,
          header:document.querySelector('header').getBoundingClientRect().bottom,
          bottom:document.documentElement.scrollHeight-scrollY-innerHeight
        }),anchor);
        assert(top>=header && (Math.abs(top-84)<1 || bottom<1),anchor+' landed at '+top);
      }
      await scroll('#theater');
      await page.waitForFunction(()=>document.querySelector('#nav .on')?.hash==='#theater');
      await page.click('.brand');
      await page.waitForFunction(()=>scrollY===0 && !document.querySelector('#nav .on'));
      console.log(width,'passed');
      await page.close();
    }
    const fallback = await browser.newPage({locale:'zh-HK'});
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext = ()=>null;});
    await fallback.addInitScript(()=>Object.defineProperty(navigator,'userAgentData',{value:{platform:'macOS'}}));
    await fallback.goto(base);
    assert.equal(await fallback.locator('html').getAttribute('lang'),'zh-TW');
    assert.equal(await fallback.locator('#live-frame').getAttribute('src'),null);
    await fallback.click('[data-act=thinking]');
    assert.match(await fallback.locator('#hero-pet-img').getAttribute('src'),/pose-thinking/);
    await fallback.click('.more-scenes summary');
    await fallback.click('[data-cue=yawn]');
    assert.equal(await fallback.locator('#theater-img').getAttribute('src'),'assets/pose-yawn.png');
    await fallback.route(new URL(release.mac.url,base).href,route=>route.fulfill({status:404,body:'Missing attachment'}));
    await fallback.click('[data-os=mac]');
    await fallback.click('.hero .dl-primary');
    await fallback.waitForSelector('#install [data-t=noPackage]:visible');
    assert(await fallback.isVisible('#download-notice a'));
    assert.equal(await fallback.getAttribute('#install [data-t=history]','href'),release.releasesPage);
    await fallback.click('[data-os=win]');
    assert(!await fallback.isVisible('[data-t=noPackage]'));
    assert.equal(new URL(fallback.url()).pathname,'/InkPaw/');
    await fallback.click('.mix-open');
    assert(await fallback.locator('#work-static').isVisible());
    assert(await fallback.locator('#work-file').isEnabled());
    await fallback.keyboard.press('Escape');
    await fallback.locator('#journal').scrollIntoViewIfNeeded();
    assert(await fallback.locator('#press-fallback').isVisible());
    await fallback.close();
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
