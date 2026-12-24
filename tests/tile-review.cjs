// Optional output directory receives the real settings window and exported postcards.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const url=name=>pathToFileURL(path.resolve(__dirname,'../companion/web',name)).href;
const out=process.argv[2];
if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1180,height:940}});
    const scene=await ctx.newPage(),settings=await ctx.newPage(),journal=await ctx.newPage(),errors=[];
    for(const p of [scene,settings,journal])p.on('pageerror',e=>errors.push(e.message));
    await scene.goto(url('index.html')+'?dev&nopointer');
    const {shop,memory}=await scene.evaluate(()=>{
      cat.freeze();cat.options({coat:'orange',persist:true,inputMode:'rhythm'});
      const days={},today=new Date();
      [370,820,2517,0,3100,702,1029].forEach((keys,i)=>{
        const date=new Date(today);date.setDate(date.getDate()+i-6);
        days[K.life.dayKey(date)]={keys,pets:6,napSec:1320,pushes:1,breaks:2,focus:2,blinks:3,tileFlags:7};
      });
      days[K.life.dayKey()].glyphs=[...'书灯茶闲锦月静'].map((ch,i)=>({ch,source:['keys','keys','focus','breaks','focus','keys','blinks'][i]}));
      const collectedGlyphs=PetRewards.glyphs.filter((_,i)=>i%3===1||i%7===0).map(g=>g.ch);
      cat.memory({v:1,days,bond:63,firstMet:Object.keys(days)[0],wardrobe:{totalKeys:36164,activityTiles:28,collectedGlyphs}});
      return {shop:K.life.shop(),memory:K.life.mem};
    });
    await settings.goto(url('settings.html'));
    await settings.evaluate(shop=>{
      initCare({language:'zh',coat:'orange',board:'cream',tune:{}});
      inkPreview.setOpen(true);showWardrobe(shop);
    },shop);
    await settings.locator('[data-tab="衣柜"]').click();
    await settings.waitForFunction(()=>[...document.querySelectorAll('.shop-art img')].every(i=>i.complete&&i.naturalWidth));
    const atlas=settings.locator('.shop-atlas'),toggle=atlas.locator('summary');
    const cells=atlas.locator('.glyph-tray .glyph-tile'),caption=atlas.locator('.glyph-caption');
    assert.equal(await settings.locator('.shop-today').count(),0);
    assert.equal(await toggle.locator('.shop-drops').count(),1);
    assert.match(await toggle.locator('.atlas-count').innerText(),/图鉴 62 \/ 136/);
    assert.equal(await atlas.evaluate(d=>d.open),false);
    const rewards=settings.locator('.shop-rewards:not(.shop-atlas)');
    assert.equal(await rewards.locator('.shop-reward-count').innerText(),'3 / 3');
    const headers=await settings.locator('.shop-rewards summary').evaluateAll(nodes=>nodes.map(node=>{
      const count=node.lastElementChild,arrow=getComputedStyle(count,'::after');
      return [node.firstElementChild.getBoundingClientRect().left,count.getBoundingClientRect().right,
        getComputedStyle(node).listStyleType,arrow.borderLeftWidth,arrow.transform];
    }));
    assert.deepEqual(headers[0],headers[1]);
    assert.deepEqual(headers[0].slice(2),['none','6px','none']);
    await rewards.locator('summary').click();
    await settings.waitForFunction(()=>getComputedStyle(document.querySelector('.shop-reward-count'),'::after').transform==='matrix(0, 1, -1, 0, 0, 0)');
    await rewards.locator('summary').click();
    assert.equal(await settings.locator('.shop-drops .glyph-tile').first().evaluate(e=>getComputedStyle(e).cursor),'pointer');
    const diamond=()=>caption.evaluate(node=>getComputedStyle(node,'::before').backgroundColor);
    assert.equal(await settings.locator('.shop-drops').innerText().then(s=>s.replace(/\s/g,'')),'书灯茶闲锦月静');
    await journal.goto(url('stats.html'));
    await journal.evaluate(memory=>initStats(memory,'zh','zh'),memory);
    const portrait=fs.readFileSync(path.resolve(__dirname,'../companion/web/portraits/orange.png'));
    await journal.evaluate(async url=>{
      showPortrait(url);
      await document.getElementById('portrait').decode();
    },'data:image/png;base64,'+portrait.toString('base64'));
    assert.equal(await journal.evaluate(()=>summary({},new Date(2026,11,17,12)).date),'12月17日 · 星期四');
    const stub=journal.locator('#chart li').nth(3);
    assert.equal(await stub.locator('i').evaluate(e=>e.getBoundingClientRect().height),3);
    assert.match(await stub.getAttribute('aria-label'),/ · 0 下$/);
    const stamp=journal.locator('#today-stamp');
    assert.equal(await stamp.innerText(),'锦');
    const faces=journal.locator('#tiles .glyph-tile');
    assert.deepEqual(await faces.allTextContents(),[...'灯茶闲锦月静']);
    assert.equal(await journal.locator('#tiles .rare').innerText(),'锦');
    assert.equal(await journal.locator('#tiles .tile-more').innerText(),'+1');
    const theme=async scheme=>{
      await settings.emulateMedia({colorScheme:scheme});
      await settings.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        await Promise.allSettled(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished));
      });
    };
    for(const scheme of ['light','dark']){
      await theme(scheme);
      await journal.emulateMedia({colorScheme:scheme});
      for(const open of [false,true]){
        if(await atlas.evaluate(d=>d.open)!==open)await toggle.locator('strong').click();
        await settings.mouse.move(1,1);
        if(open){
          await settings.waitForFunction(()=>document.querySelectorAll('.glyph-tray .glyph-tile').length===136);
          assert.equal(await atlas.locator('.glyph-tray .rare').count(),16);
          assert.equal(await atlas.locator('.glyph-tray .glyph-tile:not(.locked)').count(),shop.collectedGlyphs.length);
          assert.equal(await atlas.locator('.locked').first().innerText(),'');
          assert.equal(await atlas.locator('.locked').first().getAttribute('title'),'尚未收进');
          await atlas.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)));
          assert.equal(await caption.innerText(),'静 · 松弛日常 · 今日收进（成功对眨眼）');
          const commonColor=await diamond();
          assert(await caption.evaluate(e=>e.classList.contains('is-common')));
          const locked=atlas.locator('.locked').first();
          await locked.hover();
          assert.match(await caption.innerText(),/^尚未收进 · 敲键或日常陪伴时偶遇$/);
          const lockedColor=await diamond();
          assert.notEqual(lockedColor,commonColor);
          await locked.click();
          assert.equal(await locked.getAttribute('aria-pressed'),'true');
          const book=cells.filter({hasText:'书'}),brocade=cells.filter({hasText:'锦'});
          await book.focus();assert.equal(await caption.innerText(),'书 · 书房光阴 · 今日收进（敲满 300 键落字）');
          await book.press('ArrowRight');assert.match(await caption.innerText(),/^灯 · 书房光阴/);
          await brocade.click();await settings.mouse.move(1,1);
          assert.equal(await brocade.getAttribute('aria-pressed'),'true');
          assert.equal(await locked.getAttribute('aria-pressed'),'false');
          assert.equal(await caption.innerText(),'锦 · 朱红稀印字 · 今日收进（完成番茄专注）');
          assert(await caption.evaluate(e=>e.classList.contains('is-rare')));
          assert.equal(new Set([commonColor,lockedColor,await diamond()]).size,3);
        }else if(scheme==='dark'){
          const action=settings.locator('[data-product=kibble] .shop-action');
          assert.equal(await action.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(38, 41, 51)');
        }
        if(out)await settings.screenshot({path:path.join(out,scheme+(open?'-atlas':'-shop')+'.png')});
      }
      const png=await journal.evaluate(()=>drawCard().toDataURL());
      if(out)fs.writeFileSync(path.join(out,scheme+'-journal.png'),Buffer.from(png.split(',')[1],'base64'));
    }
    for(const [lang,food,face,price] of [['en','Treats','书','148 Tiles'],['ja','おやつ','书','活字 148個'],['zh-TW','零食','書','148 枚活字'],['ko','간식','书','활자 148개'],['zh','零食','书','148 枚活字']]){
      await settings.evaluate(lang=>InkLocale.set(lang),lang);
      assert.equal(await settings.locator('.shop-balance').innerText(),price);
      assert(await settings.locator('.shop-filters').getByRole('button',{name:food}).isVisible());
      assert.equal(await settings.locator('.shop-drops span').first().innerText(),face);
      if(lang==='en')assert.match(await settings.locator('.shop-drops span').first().getAttribute('title'),/书 · Book · 300 keystrokes/);
      await journal.evaluate(lang=>initStats(data,lang,lang),lang);
      assert.equal(await stamp.innerText(),lang==='zh-TW'?'錦':'锦');
      assert.equal(await faces.nth(3).innerText(),lang==='zh-TW'?'錦':'锦');
      assert.equal(await settings.locator('.shop-filters button').nth(4).innerText(),
        {en:'Focus timer',ja:'ポモドーロ','zh-TW':'番茄鐘',ko:'뽀모도로',zh:'番茄钟'}[lang]);
      const description=await caption.innerText();
      assert.match(description,lang==='zh-TW'?/^錦/:/^锦/);
      assert.equal(description.includes('Brocade'),lang==='en');
      if(lang==='zh-TW')assert.equal(description,'錦 · 朱紅稀印字 · 今日收進（完成番茄專注）');
      if(lang.startsWith('zh'))assert.match(await journal.locator('#date').innerText(),/日 · 星期/);
    }
    // A repeat or a new day changes the source without changing the collection.
    const book=cells.filter({hasText:'书'});
    await book.click();await settings.mouse.move(1,1);
    await settings.evaluate(s=>showWardrobe({...s,glyphs:[...s.glyphs,{ch:'书',source:'breaks'}]}),shop);
    assert.equal(await caption.innerText(),'书 · 书房光阴 · 今日收进（完成休息）');
    await settings.evaluate(s=>showWardrobe({...s,glyphs:[]}),shop);
    assert.equal(await caption.innerText(),'书 · 书房光阴 · 已点亮');
    assert.equal(await book.getAttribute('aria-label'),'书 · 书房光阴 · 已点亮');
    await settings.evaluate(s=>showWardrobe(s),shop);
    await toggle.locator('strong').click();
    await settings.evaluate(()=>applyPrefs({coat:'inkpaw'}));
    const preview=await (await settings.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await preview.waitForFunction(()=>K.cat.art.mesh?.name==='InkPawFullFigure');
    const water=await settings.locator('.shop-water').boundingBox(),mine=await settings.locator('.shop-inventory').boundingBox();
    assert.equal(water.y,mine.y);assert.equal(mine.x-water.x-water.width,6);
    for(const scheme of ['light','dark']){
      await theme(scheme);
      if(out)await settings.screenshot({path:path.join(out,scheme+'-inkpaw-shop.png')});
    }
    await toggle.locator('strong').click();
    await settings.evaluate(s=>showWardrobe({...s,glyphs:[],collectedGlyphs:[]}),shop);
    assert.match(await settings.locator('.shop-drops').innerText(),/敲键或专注/);
    await settings.waitForFunction(()=>document.querySelectorAll('.glyph-tray .locked').length===136);
    assert.equal(await caption.innerText(),'点击字块查看字义');
    await settings.setViewportSize({width:375,height:680});
    await settings.evaluate(()=>inkPreview.setOpen(false));
    assert(await settings.evaluate(()=>{
      const main=document.querySelector('#settings-main');
      return main.scrollWidth<=main.clientWidth+1;
    }));
    await journal.evaluate(()=>initStats({days:{[dayKey(new Date())]:{keys:2700}}}));
    assert.equal(await faces.count(),0);
    assert.equal(await journal.locator('#tiles .tile-more').innerText(),'+9');
    await journal.evaluate(()=>initStats({days:{[dayKey(new Date())]:{keys:600,glyphs:[{ch:'晴',source:'keys'},{ch:'山',source:'blinks'}]}}}));
    assert.equal(await stamp.innerText(),'山');
    assert.equal(await faces.count(),2);assert.equal(await journal.locator('#tiles .tile-more').count(),0);
    await journal.evaluate(()=>initStats({days:{}}));
    assert(await stamp.isHidden());assert.equal(await journal.locator('#tiles').innerText(),'');
    assert.deepEqual(await journal.locator('#chart i').evaluateAll(bars=>bars.map(bar=>bar.getBoundingClientRect().height)),Array(7).fill(3));
    assert.deepEqual(errors,[]);
    console.log('五语钱包、零食、字盘、图鉴、亮暗手账及稀印优先级通过。');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
