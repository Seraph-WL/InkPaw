// Exercise the real settings UI, isolated live preview and permanent collection ledger.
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
      cat.memory({v:1,days:{},lastSeen:Date.now(),wardrobe:{totalKeys:47*300,owned:[]}});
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
    page.setDefaultTimeout(8500);
    await page.locator('[data-tab="衣柜"]').click();
    const wallet=await relay({});
    assert.equal(wallet.balance,47);
    assert.equal(wallet.editions.length,8);
    const child=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await child.waitForFunction(()=>typeof K!=='undefined'&&K.cat?.art?.mesh?.name==='InkPawFullFigure');
    const toggle=page.locator('.edition-toggle');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    const background=()=>toggle.evaluate(e=>getComputedStyle(e).backgroundColor);
    const surface=selector=>page.locator(selector).first().evaluate(e=>getComputedStyle(e).backgroundColor);
    assert.equal(await background(),await surface('.shop-rewards'));
    const active=await surface('.shop-filters button[aria-pressed=true]');
    assert.notEqual(await background(),active);
    await toggle.click();await page.mouse.move(10,10);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await page.waitForFunction(expected=>getComputedStyle(document.querySelector('.edition-toggle')).backgroundColor===expected,active);
    const piece=key=>page.locator('[data-piece="'+key+'"]');
    const actions=page.locator('.edition-footer button'),buttons=page.locator('.edition-index button');
    const clickLamp=async()=>{
      const bounds=await page.locator('#scene-mount iframe').boundingBox();
      // The new model exists before fitWear positions it on the next frame.
      // Wait for its rendered hit area before projecting the switch.
      const point=await child.waitForFunction(()=>{
        const target=K.shopItems.lampTarget;
        const v=target.children.find(o=>o.name.startsWith('enamel-')).getWorldPosition(K.V()).project(K.camera);
        const ray=new THREE.Raycaster();
        ray.setFromCamera(v,K.camera);
        if(!ray.intersectObject(target,true).length)return false;
        return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
      },null,{timeout:3000});
      const [x,y]=await point.jsonValue();
      await point.dispose();
      await page.mouse.click(bounds.x+x,bounds.y+y);
    };
    const tab=async id=>{
      await buttons.nth(wallet.editions.findIndex(d=>d.id===id)).click();
      await page.evaluate(()=>Promise.all([...document.querySelectorAll('.edition-panel img')].map(i=>i.decode())));
      await child.waitForFunction(id=>K.cat.outfit.kind===id&&K.cup.model.name==='drink-'+id&&
        K.shopItems.lampTarget?.name==='shop-'+id&&K.keyboard.group.getObjectByName('enamel-'+id)&&
        K.mouseProp.group.getObjectByName('enamel-'+id),id,{timeout:5500});
      await page.locator('.shop-head').evaluate(e=>e.scrollIntoView({block:'start'}));
    };
    for(const {id,cost} of wallet.editions){
      assert.equal(cost,36);
      await tab(id);
      await page.mouse.move(10,10);
      if(id==='moon'){
        const before=await child.evaluate(()=>K.shopItems.lampTarget.userData.lit);
        await clickLamp();
        await child.waitForFunction(before=>K.shopItems.lampTarget.userData.lit!==before,before,{timeout:3000});
        if(before)await clickLamp();
      }
      if(output)await shot(id);
      await piece('phones').click();
      await child.waitForFunction(id=>K.scene.getObjectByName('musicHeadphones')?.userData.style===id,id,{timeout:5000});
      if(output&&id==='blossom')await shot('headphones');
    }
    assert.deepEqual(await drain(),[]);
    await page.emulateMedia({colorScheme:'dark'});
    await tab('lantern');await shot('dark-lantern');
    await piece('cupStyle').click();await actions.nth(1).click();
    const [cup]=await drain();
    assert.deepEqual(cup.prefs,{deskKit:{cupStyle:'lantern'},cup:true});
    assert.equal((await relay(cup)).balance,47);
    assert.match(await actions.last().innerText(),/36 枚活字/);
    await actions.last().click();
    const [buy]=await drain();assert.equal(buy.shop,'buy:lantern');
    assert.equal((await relay(buy)).balance,11);
    assert.equal((await relay(buy)).balance,11);
    await actions.first().click();await actions.nth(1).click();
    const [wear,place]=await drain();
    assert.deepEqual(wear.prefs,{board:'lantern',deskKit:{keyboard:'lantern',mouse:'lantern',cupStyle:'lantern'},cup:true,wardrobe:'lantern',musicHeadphones:'lantern'});
    assert.equal(place.shop,'place:lantern');
    await relay(wear);assert.equal((await relay(place)).decor,'lantern');
    await desk.evaluate(()=>cat.step(.2));
    assert(await desk.evaluate(()=>K.cat.outfit.kind==='lantern'&&K.life.resolveHeadphones('lantern')==='lantern'));
    assert(await desk.evaluate(()=>{
      const lamp=K.shopItems.lampTarget;
      if(!lamp.userData.lit)return false;
      K.shopItems.toggleLamp();return !lamp.userData.lit;
    }));
    await page.locator('.edition-tabs button').last().click();
    assert.equal(await page.locator('.edition-index button:visible').count(),1);
    await piece('decor').click();await actions.nth(1).click();
    const [clear]=await drain();assert.equal(clear.shop,'clear:lantern');
    assert.equal((await relay(clear)).decor,'');
    await page.locator('.edition-tabs button').last().click();
    await tab('postal');
    assert(await actions.last().isDisabled());
    assert(await child.evaluate(()=>{
      const brooch=K.shopItems.outfitAnchor.children[0];
      return brooch?.name==='shop-postalBrooch'&&brooch.children[0].visible&&brooch.children.length===1;
    }));
    await clickLamp();
    await child.waitForFunction(()=>Math.abs(K.shopItems.lampTarget.getObjectByName('enamel-postal').rotation.z)>.01,null,{timeout:2500});
    for(const language of ['en','ja','ko','zh-TW','zh']){
      await page.evaluate(language=>applyPrefs({language}),language);
      const text=await page.locator('.edition-panel').innerText();
      if(['en','ko'].includes(language))assert(!/[一-鿿]/.test(text),text);
      if(language==='en')await shot('english');
    }
    await page.setViewportSize({width:760,height:840});
    assert(await page.locator('.edition-panel').evaluate(panel=>panel.scrollWidth<=panel.clientWidth+1));
    await page.locator('.edition-toggle').click();
    assert(await page.locator('.shop-filters').isVisible());
    await drain();
    // From a free desk design, open the matching collection without charging
    // or starting a trial. A second visit must leave the panel open.
    for(const id of ['blossom','moon','radio']){
      await page.locator('[data-tab=桌面]').click();
      await page.locator('[data-design="'+id+'"]').click();
      await page.locator('#desk-editions').click();
      assert.equal(await page.locator('[data-tab=衣柜]').getAttribute('aria-pressed'),'true');
      assert.equal(await toggle.getAttribute('aria-expanded'),'true');
      const expected=id==='radio'?await page.evaluate(()=>Editions.featured()):id;
      assert.equal(await page.locator('#shop-editions').getAttribute('data-edition'),expected);
      assert(await page.locator('#shop-editions').isVisible());
      assert(await toggle.evaluate(b=>document.activeElement===b));
      const changes=await drain();
      assert.equal(changes.length,1);assert.equal(changes[0].prefs.board,id);
    }
    assert.deepEqual(errors,[]);
    console.log('8 collections · live fitting, 48 models, free mixing, single charge, wearing and placing, five languages passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
