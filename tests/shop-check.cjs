// Drive the actual shop in Chromium, forwarding only the messages the native host forwards.
const assert=require('node:assert/strict'), path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const url=name=>pathToFileURL(path.resolve(__dirname,'../companion/web',name)).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1100,height:820}});
    const scene=await ctx.newPage(),settings=await ctx.newPage(),errors=[];
    for(const page of [scene,settings])page.on('pageerror',e=>errors.push(e.message));
    await scene.addInitScript(()=>{window.webkit={messageHandlers:{cat:{postMessage(m){if(m.shopState)window.lastShop=m.shopState;}}}};});
    await scene.goto(url('index.html')+'?dev&nopointer');
    await scene.evaluate(()=>{
      cat.freeze();cat.options({wardrobe:'sprout',festival:false,privacy:true,persist:true,tune:{nightOn:false},coat:'orange'});
      cat.memory({v:1,days:{},lastSeen:Date.now(),wardrobe:{totalKeys:9000,activityFish:2,owned:['sprout','clock-brass']}});
      cat.step(.15);cat.wardrobe('refresh');
    });
    const relay=async message=>{
      if(message.shop||message.prefs){
        const state=await scene.evaluate(m=>{if(m.prefs)cat.options(m.prefs);cat.wardrobe(m.shop||'refresh');return lastShop;},message);
        await settings.evaluate(s=>window.showWardrobe?.(s),state);
      }
    };
    const actions=[];let ready=false;
    await settings.exposeFunction('hostShop',m=>{if(m.shop||m.prefs)actions.push(m);if(ready)return relay(m);});
    await settings.addInitScript(()=>{window.webkit={messageHandlers:{settings:{postMessage:m=>window.hostShop(m)}}};window.demos=[];
      document.addEventListener('inkpaw-shop-demo',e=>demos.push(e.detail));});
    await settings.goto(url('settings.html'));
    await settings.evaluate(()=>{initCare({wardrobe:'sprout',language:'zh',coat:'orange',board:'cream',tune:{}});inkPreview.setOpen(true);});
    ready=true;await settings.locator('[data-tab="衣柜"]').click();
    await settings.waitForFunction(()=>document.querySelector('.shop-balance').textContent==='29');
    const cards=settings.locator('.shop-card'),get=id=>settings.locator('[data-product="'+id+'"]');
    const primary=id=>get(id).locator('.shop-action'), ledger=()=>scene.evaluate(()=>K.life.shop());
    assert.equal(await cards.count(),18);
    assert.equal(await settings.locator('.shop-card:visible').count(),16);
    await settings.waitForFunction(()=>[...document.querySelectorAll('.shop-art img')].every(i=>i.complete&&i.naturalWidth>0));
    assert.equal(await settings.locator('.shop-art canvas').count(),3);
    const preview=settings.frames().find(f=>f.url().includes('desk-preview'));
    assert(preview,'live settings preview is mounted');
    await preview.waitForFunction(()=>!!K.shopItems);
    if(process.env.SHOP_SCREENSHOT)await settings.screenshot({path:process.env.SHOP_SCREENSHOT});
    await settings.evaluate(()=>{window.trial=null;document.addEventListener('inkpaw-shop-try',e=>trial=e.detail);});
    const chargesBefore=actions.filter(m=>m.prefs||m.shop!=='refresh').length;
    await get('lamp').locator('.shop-trial').click();
    assert.deepEqual(await settings.evaluate(()=>trial),{id:'lamp',category:'decor'});
    assert.equal(actions.filter(m=>m.prefs||m.shop!=='refresh').length,chargesBefore);
    assert.equal((await ledger()).balance,29);
    await preview.waitForFunction(()=>!!K.scene.getObjectByName('shop-lamp')?.parent.visible);
    await settings.locator('#finish-fitting').click();
    await preview.waitForFunction(()=>!K.scene.getObjectByName('shop-lamp'));
    await settings.locator('#preview-toggle').click();
    await settings.locator('[data-product=lamp] .shop-trial').click();
    assert(await settings.locator('#desk-preview').isVisible(),'trial opens even from the collapsed shop');
    await settings.locator('#finish-fitting').click();
    assert(await settings.locator('#desk-preview').isHidden(),'trial restores the collapsed layout');
    await settings.locator('#preview-toggle').click();
    await primary('kibble').click();await settings.waitForFunction(()=>document.querySelector('[data-product=kibble] .shop-meta').textContent==='余 1 份');
    await relay({shop:'buy:kibble:0'});assert.equal((await ledger()).balance,28);
    await primary('kibble').click();await settings.waitForFunction(()=>demos.length===1);
    assert.deepEqual(await settings.evaluate(()=>demos[0]),{action:'feed',id:'kibble'});
    await relay({shop:'use:kibble:0'});let st=await ledger();
    assert.equal(st.supplies.find(v=>v.id==='kibble').quantity,0);assert.equal(st.balance,28);
    const meal=await scene.evaluate(async()=>{
      await K.cat.art.prepareRest();cat.step(2.4);
      const prop=K.scene.getObjectByName('mealProp');return [cat.state.scene?.kind,prop?.visible,prop?.userData.kind];
    });
    assert.deepEqual(meal,['snack',true,'fishBowl']);
    for(const [id,next] of [['teaser','逗玩'],['moss','摆上'],['apron','穿戴'],['sailor','穿戴']]){
      await primary(id).click();await settings.waitForFunction(([id,next])=>document.querySelector('[data-product='+id+'] .shop-action').textContent===next,[id,next]);
    }
    await primary('teaser').click();await settings.waitForFunction(()=>demos.length===2);
    assert.deepEqual(await settings.evaluate(()=>demos[1]),{action:'play',id:'teaser'});
    assert(await scene.evaluate(()=>!!K.scene.getObjectByName('shop-teaser')?.parent.visible));
    await primary('moss').click();await settings.waitForFunction(()=>document.querySelector('[data-product=moss] .shop-action').textContent==='收起');
    assert(await scene.evaluate(()=>!!K.scene.getObjectByName('shop-moss')?.parent.visible));
    await primary('apron').click();await scene.waitForFunction(()=>K.cat.outfit.kind==='apron');
    const image=()=>scene.evaluate(()=>{
      cat.step(1/60);K.renderer.render(K.scene,K.camera);
      return K.renderer.domElement.toDataURL();
    });
    const apron=await image();
    // Compare a real render with only the equipped mesh switched off on the exact same frame.
    const visiblePixels=async(name)=>{
      const result=await scene.evaluate(name=>{
        const m=K.scene.getObjectByName(name);
        if(!m||!m.parent.visible)return false;
        K.renderer.render(K.scene,K.camera);const before=K.renderer.domElement.toDataURL();
        m.visible=false;K.renderer.render(K.scene,K.camera);const after=K.renderer.domElement.toDataURL();
        m.visible=true;K.renderer.render(K.scene,K.camera);return before!==after;
      },name);
      assert(result,name+' must alter the rendered pixels');
    };
    await visiblePixels('shop-apron');await visiblePixels('shop-moss');
    if(process.env.SHOP_SCENE_SCREENSHOT)await scene.screenshot({path:process.env.SHOP_SCENE_SCREENSHOT});
    await primary('sailor').click();await scene.waitForFunction(()=>K.cat.outfit.kind==='sailor');assert.notEqual(await image(),apron);await visiblePixels('shop-sailor');
    assert(await scene.evaluate(()=>!K.scene.getObjectByName('shop-apron')));
    await settings.locator('.shop-inventory').click();assert(!await get('kibble').isVisible());assert(await get('sprout').isVisible());
    await settings.locator('.shop-filters').getByRole('button',{name:'猫粮'}).click();assert(!await get('teaser').isVisible());
    await settings.locator('#search').fill('羽穗');await settings.locator('#search-results button').first().click();
    assert(await get('teaser').isVisible());
    for(const language of ['en','ja','zh']){
      await settings.evaluate(v=>InkLocale.set(v),language);
      assert.equal(await get('kibble').locator('.shop-name').innerText(),{en:'Fish-shaped kibble',ja:'おさかなカリカリ',zh:'小鱼脆粮'}[language]);
    }
    for(const width of [420,375]){
      await settings.setViewportSize({width,height:680});await settings.evaluate(()=>inkPreview.setOpen(false));
      assert(await settings.evaluate(()=>{
        const card=document.querySelector('.shop-card'),art=card.querySelector('.shop-art');
        return card.clientWidth>90&&Math.abs(art.clientWidth-card.clientWidth)<=1&&document.querySelector('#settings-main').scrollWidth<=document.querySelector('#settings-main').clientWidth+1;
      }),'card art fills the narrow row at '+width);
    }
    st=await ledger();const saved=await scene.evaluate(()=>JSON.parse(JSON.stringify(K.life.mem)));
    assert.equal(st.balance,16);assert.equal(saved.wardrobe.decor,'moss');
    const reloaded=await scene.evaluate(saved=>{
      cat.memory(saved);cat.mergeMemory(saved);cat.mergeMemory(saved);cat.wardrobe('buy:kibble:0');cat.wardrobe('use:kibble:0');
      return lastShop;
    },saved);
    assert.equal(reloaded.balance,st.balance);assert.equal(reloaded.decor,'moss');assert.equal(reloaded.supplies.find(v=>v.id==='kibble').quantity,0);
    await relay({shop:'clear:moss'});assert.equal((await ledger()).decor,'');
    await scene.evaluate(saved=>cat.mergeMemory(saved),saved);assert.equal((await ledger()).decor,'');
    // Switch species with an existing wallet, buy and replay, then recover the same inventory on another pet.
    await settings.setViewportSize({width:1100,height:820});
    await settings.evaluate(()=>applyPrefs({coat:'spaniel',language:'zh'}));
    const inventory=settings.locator('.shop-inventory');
    if(await inventory.getAttribute('aria-pressed')==='true')await inventory.click();
    await settings.locator('.shop-filters').getByRole('button',{name:'全部'}).click();
    const wallet=settings.locator('.shop-wallet-main > span');
    assert.equal(await wallet.innerText(),'骨头饼干');
    assert.equal(await settings.locator('.shop-balance').innerText(),'16');
    assert(await settings.locator('.shop-filters').getByRole('button',{name:'狗粮'}).isVisible());
    assert(!await get('teaser').isVisible());assert(!await get('kibble').isVisible());
    assert.match(await primary('chickenKibble').innerText(),/1 块骨头饼干/);
    assert.match(await primary('tennisBall').innerText(),/2 块骨头饼干/);
    await primary('chickenKibble').click();
    await settings.waitForFunction(()=>document.querySelector('[data-product=chickenKibble] .shop-meta').textContent==='余 1 份');
    await relay({shop:'buy:chickenKibble:0'});assert.equal((await ledger()).balance,15);
    await primary('tennisBall').click();
    await settings.waitForFunction(()=>document.querySelector('[data-product=tennisBall] .shop-action').dataset.verb==='use');
    await primary('tennisBall').click();
    await scene.waitForFunction(()=>K.scene.getObjectByName('shop-tennisBall')?.parent.visible);
    assert.equal((await ledger()).balance,13);
    const dogSave=await scene.evaluate(()=>JSON.parse(JSON.stringify(K.life.mem)));
    await scene.evaluate(v=>{cat.memory(v);cat.mergeMemory(v);},dogSave);
    await settings.evaluate(()=>applyPrefs({coat:'inkpaw'}));
    assert.equal(await wallet.innerText(),'小鱼干');assert.equal((await ledger()).balance,13);
    assert(!await get('chickenKibble').isVisible());await inventory.click();
    assert(await get('tennisBall').isVisible());assert(await get('chickenKibble').isVisible());
    await primary('chickenKibble').click();
    await scene.waitForFunction(()=>cat.state.scene?.food==='chickenKibble');
    assert(await scene.evaluate(async()=>{await K.cat.art.pending;await K.cat.art.prepareRest();cat.step(2.4);
      const meal=K.scene.getObjectByName('mealProp');return meal?.visible&&meal.userData.kind==='grain';}));
    await visiblePixels('mealProp');
    assert.equal((await ledger()).supplies.find(it=>it.id==='chickenKibble').quantity,0);
    assert.equal((await ledger()).balance,13);
    // Forward the unsolicited first-bite notification as App.swift does.
    const bitten=await scene.evaluate(()=>lastShop);
    assert(!bitten.serving && bitten.supplies.find(item=>item.id==='chickenKibble').quantity===0);
    await settings.evaluate(s=>showWardrobe(s),bitten);
    await scene.evaluate(()=>cat.step(5));
    await settings.locator('.shop-water').click();
    await scene.waitForFunction(()=>cat.state.scene?.kind==='drink' && cat.state.scene.served);
    assert(await scene.evaluate(()=>{
      cat.step(2.2);
      const meal=K.scene.getObjectByName('mealProp');
      return meal?.visible && meal.userData.kind==='water';
    }));
    assert.equal((await ledger()).balance,13);
    await inventory.click();
    await settings.evaluate(()=>applyPrefs({coat:'deepseekChan'}));
    assert.equal(await wallet.innerText(),'贝壳');
    assert.equal(await settings.evaluate(()=>PetRewards.forPet({coat:'custom',custom:{definition:{silhouette:'spaniel'}}}).name),'骨头饼干');
    await settings.evaluate(()=>applyPrefs({coat:'inkpaw'}));
    const guarded=await scene.evaluate(()=>{
      cat.memory({v:1,days:{},wardrobe:{totalKeys:0,owned:[]}});cat.wardrobe('buy:mousse:0');cat.wardrobe('place:lamp');cat.wardrobe('use:teaser');
      const wallet=JSON.stringify(K.life.mem.wardrobe);
      cat.options({persist:false});const silent=K.life.shop('buy:kibble:0')===null;
      return {silent,balance:lastShop.balance,unchanged:JSON.stringify(K.life.mem.wardrobe)===wallet,owned:lastShop.supplies.some(s=>s.owned)};
    });
    assert.deepEqual(guarded,{silent:true,balance:0,unchanged:true,owned:false});
    await settings.evaluate(s=>showWardrobe(s),await scene.evaluate(()=>lastShop));
    assert(await primary('lamp').isDisabled());assert(await get('lamp').locator('.shop-trial').isEnabled());
    const zeroCharges=actions.filter(m=>m.prefs||m.shop!=='refresh').length;
    await get('lamp').locator('.shop-trial').click();
    assert.equal(actions.filter(m=>m.prefs||m.shop!=='refresh').length,zeroCharges);
    assert.deepEqual(errors,[]);
    console.log('真实商城通过：迁移余额、购买/重复扣款防护、消耗、防重放、玩具反馈、实物渲染、摆设、衣服穿戴、跨备份恢复、库存筛选、搜索、三语及窄窗。');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
