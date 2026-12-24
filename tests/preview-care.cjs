// Real settings page and wallet, with deliberate delays in the native relay.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const url=file=>pathToFileURL(path.resolve(__dirname,'../companion/web',file)).href;
const output=process.argv[2];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1100,height:850}});
    const desk=await context.newPage(),page=await context.newPage(),errors=[];
    for(const p of [desk,page])p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await desk.addInitScript(()=>{window.webkit={messageHandlers:{cat:{postMessage(m){if(m.shopState)window.wallet=m.shopState;}}}};});
    await desk.goto(url('index.html')+'?dev&nopointer');
    await desk.evaluate(()=>{
      cat.freeze();cat.options({coat:'inkpaw',wardrobe:'none',persist:true,festival:false});
      cat.memory({v:1,days:{},lastSeen:Date.now(),wardrobe:{totalKeys:10500,owned:[]}});
      cat.step(.15);
    });
    await page.addInitScript(()=>{
      window.sent=[];
      window.webkit={messageHandlers:{settings:{postMessage(m){if(m.prefs || m.shop && m.shop!=='refresh')sent.push(m);}}}};
    });
    await page.goto(url('settings.html'));
    await page.evaluate(()=>initCare({language:'zh',coat:'inkpaw',wardrobe:'none',festival:false,board:'cream',tune:{}}));
    const shot=name=>output && page.screenshot({path:path.join(output,name+'.png')});
    const drain=()=>page.evaluate(()=>sent.splice(0));
    const relay=async({shop,prefs})=>{
      const wallet=await desk.evaluate(({shop,prefs})=>{
        if(prefs)cat.options(prefs);
        cat.wardrobe(shop||'refresh');return window.wallet;
      },{shop,prefs});
      await page.evaluate(s=>showWardrobe(s),wallet);
      return wallet;
    };
    await page.locator('[data-tab="衣柜"]').click();
    assert.equal((await relay({})).balance,35);
    const trial=id=>page.locator('[data-product="'+id+'"] .shop-trial').click();
    const redeem=page.locator('#redeem-fitting'),cancel=page.locator('#finish-fitting');
    const child=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await child.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure');
    await trial('lamp');assert(await redeem.isHidden());
    await trial('sailor');assert.match(await redeem.innerText(),/换取并穿戴.*20 枚活字/);
    await child.waitForFunction(()=>K.cat.outfit.kind==='sailor');
    await shot('preview-try');
    assert.deepEqual(await drain(),[]);
    await redeem.click();
    await redeem.evaluate(el=>el.click());
    assert(await redeem.isDisabled());
    assert.equal(await redeem.innerText(),'换取中…');
    assert.deepEqual(await drain(),[{shop:'buy:sailor'}]);
    const bought=await relay({shop:'buy:sailor'});
    assert.equal(bought.balance,15);assert(await redeem.isHidden());
    const wear={prefs:{wardrobe:'sailor'}};
    assert.deepEqual(await drain(),[wear]);
    await page.evaluate(s=>showWardrobe(s),bought);
    assert.deepEqual(await drain(),[]);
    assert.match(await page.locator('.shop-notice').innerText(),/已穿戴/);
    assert.equal((await relay(wear)).selected,'sailor');
    await trial('saturn');assert.match(await redeem.innerText(),/还差 9 枚活字/);assert(await redeem.isDisabled());
    await trial('apron');await redeem.click();await cancel.click();await trial('apron');
    assert.deepEqual(await drain(),[{shop:'buy:apron'}]);
    const delayed=await relay({shop:'buy:apron'});
    assert.equal(delayed.balance,0);assert.deepEqual(await drain(),[],'a new trial must not inherit a pending equip');
    assert.equal(await redeem.innerText(),'穿戴');await redeem.click();
    const equip={prefs:{wardrobe:'apron'}};
    assert.deepEqual(await drain(),[equip]);assert.equal((await relay(equip)).balance,0);
    await trial('apron');assert(await redeem.isDisabled());await cancel.click();
    await trial('sailor');await redeem.click();assert.deepEqual(await drain(),[wear]);await relay(wear);
    await child.evaluate(()=>{
      const art=K.cat.art,animate=art.animate;
      art.animate=f=>{window.sample=f;animate(f);};
    });
    await page.locator('[data-preview-action="typing"]').click();
    await child.waitForFunction(()=>window.sample && (sample.paws.L.key || sample.paws.R.key));
    const box=await page.locator('#scene-mount iframe').boundingBox();
    const eyeCenter=()=>child.evaluate(()=>{
      const p=K.V();K.cat.art.eyeCenter(p);p.project(K.camera);
      return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
    });
    await page.focus('#search');
    let [x,y]=await eyeCenter();
    await page.mouse.click(box.x+x,box.y+y);
    await child.waitForFunction(()=>!sample.state.petting && sample.state.petUntil>sample.t);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'search');
    await page.mouse.move(box.x+x,box.y+y);await page.mouse.down();
    await child.waitForFunction(()=>sample.state.petting && sample.t-sample.state.petStart>.4);
    assert(await child.evaluate(()=>!sample.paws.L.key && !sample.paws.R.key));
    await shot('preview-pet');
    await page.mouse.move(box.x-5,box.y);
    await child.waitForFunction(()=>sample.state.petX<0);
    await page.mouse.up();
    await child.waitForFunction(()=>!sample.state.petting);
    [x,y]=await eyeCenter();
    await page.mouse.move(box.x+x,box.y+y);await page.mouse.down();
    await child.waitForFunction(()=>sample.state.petting);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await child.waitForFunction(()=>!sample.state.petting);await page.mouse.up();
    await page.evaluate(()=>window.addEventListener('pointerdown',e=>window.heldPointer=e.pointerId,{once:true}));
    await page.mouse.down();await child.waitForFunction(()=>sample.state.petting);
    await page.mouse.move(box.x+x+1,box.y+y); // Dispatch gotpointercapture before forcing its loss.
    await page.locator('#scene-mount').evaluate(el=>el.releasePointerCapture(window.heldPointer));
    await page.mouse.move(box.x+x+2,box.y+y);
    await child.waitForFunction(()=>!sample.state.petting);await page.mouse.up();
    await page.mouse.move(box.x+3,box.y+3);await page.mouse.down();
    const before=await child.evaluate(()=>sample.t);
    await child.waitForFunction(t=>sample.t>t+.15,before);
    assert(!await child.evaluate(()=>sample.state.petting));await page.mouse.up();
    assert.deepEqual(await drain(),[]);
    // The glance towards the empty corner can move the face clear
    // of the old typing position. Start a new stroke on the actual pet.
    [x,y]=await eyeCenter();
    await page.mouse.move(box.x+x,box.y+y);await page.mouse.down();
    await child.waitForFunction(()=>sample.state.petting);
    await page.evaluate(()=>inkPreview.setOpen(false));await page.mouse.up();
    assert.equal(await page.locator('#scene-mount iframe').count(),0);
    await page.setViewportSize({width:375,height:680});
    await page.evaluate(()=>inkPreview.setOpen(true));
    await trial('sakura');
    const narrow=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await narrow.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh && K.cat.outfit.kind==='sakura' && K.renderer.info.render.frame>1);
    for(const language of ['en','ja','zh']){
      await page.evaluate(v=>InkLocale.set(v),language);
      assert.match(await redeem.innerText(),{en:/Need/,ja:/あと/,zh:/还差/}[language]);
      assert(await page.locator('#preview-fitting').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await shot('preview-narrow-'+language);
    }
    await cancel.click();
    assert(await page.locator('#desk-preview').isHidden());
    assert.deepEqual(errors,[]);
    console.log('试穿兑换、重复点击、余额不足、已购穿戴、延迟回执、预览点按与抚摸、失焦清理、窄窗三语通过。');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
