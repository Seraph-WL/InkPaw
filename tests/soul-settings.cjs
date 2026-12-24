// Both sides of the settings bridge, with a private in-process wallet.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const root=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const url=file=>pathToFileURL(path.join(root,file)).href,out=process.env.SOUL_SHOTS;
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.newContext({viewport:{width:1140,height:825},locale:'zh-CN'});
    const host=await ctx.newPage(),settings=await ctx.newPage(),errors=[];
    for(const page of [host,settings]){
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(8000);
    }
    await host.goto(url('index.html')+'?dev&nopointer');
    await host.waitForFunction(()=>window.cat && K.cat.art.mesh);
    const shop=await host.evaluate(()=>{
      cat.freeze();cat.options({persist:true,language:'zh',cup:true,festival:false});
      cat.memory({v:1,days:{},wardrobe:{totalKeys:299,collectedGlyphs:[...'清欢锦灯乐初爪猫云暖春茶雪风'].filter(ch=>PetRewards.glyphs.some(g=>g.ch===ch))}});
      window.webkit={messageHandlers:{cat:{postMessage:msg=>{if(msg.shopState)window.shop=msg.shopState;}}}};
      return K.life.shop();
    });
    await settings.addInitScript(()=>{
      window.messages=[];
      window.webkit={messageHandlers:{settings:{postMessage:m=>window.messages.push(m)}}};
    });
    await settings.goto(url('settings.html'));
    await settings.evaluate(shop=>{
      initCare({coat:'inkpaw',language:'zh',board:'cream',tune:{},cup:true,keySound:'off',keyVolume:.45,agentEnabled:false});
      inkPreview.setOpen(true);showWardrobe(shop);
    },shop);
    const relay=async expected=>{
      const action=await settings.evaluate(()=>messages.filter(m=>m.shop).at(-1)?.shop);
      assert.equal(action,'types:'+expected);
      const next=await host.evaluate(action=>{cat.wardrobe(action);cat.step(.21);return shop;},action);
      assert.equal(next.deskGlyphs.join(''),expected);
      await settings.evaluate(shop=>showWardrobe(shop),next);
    };
    const shot=async name=>{if(out)await settings.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});};
    await settings.click('[data-tab="衣柜"]');
    await settings.click('.shop-atlas summary strong');
    const select=async ch=>settings.locator('.glyph-tray button').filter({hasText:ch}).click();
    const put=settings.locator('.type-mount');
    await settings.locator('.glyph-tray .locked').first().click();
    assert(await put.isDisabled());
    for(const [ch,word] of [['清','清'],['欢','清欢'],['锦','清欢锦']]){
      await select(ch);await put.click();await relay(word);
    }
    await select('茶');
    assert(await put.isDisabled());
    assert.match(await settings.innerText('.type-line'),/清 · 欢 · 锦/);
    const scene=await (await settings.waitForSelector('#scene-mount iframe')).contentFrame();
    await scene.waitForFunction(()=>K.shopItems?.press?.getObjectByName('movable-type').children.length===3);
    await shot('types-settings');
    await select('欢');await put.click();await relay('清锦');
    await settings.click('.type-clear');await relay('');
    await scene.waitForFunction(()=>!K.shopItems.press);
    await select('灯');await put.click();await relay('灯');
    await host.evaluate(()=>{cat.options({language:'zh-TW'});cat.step(.2);});
    const press=await host.evaluate(()=>{
      const o=K.shopItems.press,block=o.getObjectByName('movable-type'),metal=o.getObjectByName('brass-corners');
      const p=block.getWorldPosition(K.V()).project(K.camera);
      const hit=cat.hitTest((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2,true);
      const home=block.position.toArray();cat.tap(hit);cat.step(.067);
      const down=block.position.toArray(),pose=cat.state.act?.kind;
      cat.step(.13);
      const up=block.position.toArray();
      K.life.add('keys',1);cat.step(.24);
      const peak=metal.material.color.r;
      cat.step(.27);
      return {hit,home,down,up,pose,peak,end:metal.material.color.r,face:o.getObjectByName('type-face').material.map.name};
    });
    assert.equal(press.hit,'press');assert.equal(press.pose,'tilt');
    assert(press.down[1]<press.home[1] && press.down[2]<press.home[2]);assert.deepEqual(press.home,press.up);
    assert(press.peak>1.9 && Math.abs(press.end-1)<1e-6);assert.equal(press.face,'燈');
    await settings.click('[data-tab="桌面"]');
    await settings.click('[data-segment="window"]');
    const peek=settings.locator('[data-field=fullscreenPeek] input'),hide=settings.locator('[data-field=hideFullscreen] input');
    await hide.check();await peek.check();assert(!await hide.isChecked());
    await hide.check();assert(!await peek.isChecked());
    await settings.click('[data-tab="系统"]');await settings.click('[data-segment="ai"]');
    await settings.evaluate(()=>{messages.length=0;});
    for(const [state,node] of [['thinking','readingGlasses'],['waiting','readingGlasses'],['error','agentSweat'],['done','agentConfetti']]){
      await settings.click('[data-agent-preview='+state+']');
      await scene.waitForFunction(name=>K.scene.getObjectByName(name)?.visible,node);
      if(state==='waiting'){
        await scene.waitForFunction(()=>{
          const hand=K.V();
          K.cat.art.playPad('L',hand);
          return Math.abs(hand.x-K.cup.group.position.x)<K.cup.radius+.067;
        });
        await shot('ai-settings');
      }
    }
    assert.equal(await scene.evaluate(()=>K.scene.getObjectByName('agentConfetti').children.length),10);
    assert.equal(await scene.evaluate(()=>typeof window.cat),'undefined');
    assert.equal(await settings.evaluate(()=>messages.some(m=>m.agent || m.prefs || m.shop || m.test)),false);
    assert.equal(await settings.isChecked('#agentEnabled'),false);
    await settings.evaluate(()=>applyPrefs({cup:false}));
    await settings.click('[data-agent-preview="waiting"]');
    await scene.waitForFunction(()=>K.scene.getObjectByName('agentFlag')?.visible);
    for(const language of ['en','ja','ko','zh-TW','zh']){
      await settings.evaluate(language=>applyPrefs({language}),language);
      const labels=await settings.locator('[data-agent-preview]').allInnerTexts();
      assert.equal(new Set(labels).size,4);
      if(language!=='zh')assert(!labels.includes('思考戴眼镜'));
      assert(await settings.locator('.agent-stage').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    assert.deepEqual(errors,[]);
    console.log('Lit tiles, 180 ms press and brass pulse, localized AI previews, privacy and fullscreen preferences passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
