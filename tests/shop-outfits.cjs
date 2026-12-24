// Exercise the real shelves, the isolated preview and the primary wallet.
// A fitting cannot spend money, even when the character changes underneath.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const out=process.env.SOUL_SHOTS;
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1190,height:900}});
    const desk=await ctx.newPage(),settings=await ctx.newPage(),errors=[];
    for(const page of [settings,desk]){
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.stack));
    }
    await desk.addInitScript(()=>{window.webkit={messageHandlers:{cat:{postMessage(m){if(m.shopState)window.receipt=m.shopState;}}}};});
    await desk.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await desk.waitForFunction(()=>window.cat?.freeze && K.cat.art.mesh);
    const prefs={coat:'inkpaw',collar:'red',language:'zh',festival:false,cup:true,wardrobe:'topOffice',tune:{nightOn:false}};
    const initial=await desk.evaluate(prefs=>{
      cat.freeze();cat.options(prefs);
      cat.memory({v:1,days:{},wardrobe:{totalKeys:38*300+199}});
      cat.step(.5);cat.wardrobe('refresh');return receipt;
    },prefs);
    assert.equal(initial.balance,38);
    const sync=async m=>{
      if(!m.shop&&!m.prefs)return;
      const next=await desk.evaluate(async m=>{
        if(m.prefs)cat.options(m.prefs);
        await K.cat.art.pending;cat.wardrobe(m.shop||'refresh');cat.step(.68,30);
        return receipt;
      },m);
      await settings.evaluate(next=>showWardrobe(next),next);
    };
    let ready=false;
    await settings.exposeFunction('relay',m=>ready?sync(m):undefined);
    await settings.addInitScript(()=>{window.webkit={messageHandlers:{settings:{postMessage:m=>relay(m)}}};});
    await settings.goto(pathToFileURL(path.join(web,'settings.html')).href);
    await settings.evaluate(({prefs,initial})=>{initCare(prefs);inkPreview.setOpen(true);showWardrobe(initial);},{prefs,initial});
    ready=true;
    await settings.click('[data-tab=衣柜]');
    await settings.getByRole('button',{name:'衣服头饰'}).click();
    const frame=await (await settings.waitForSelector('#scene-mount iframe')).contentFrame();
    const shop=id=>settings.locator('[data-product='+id+']');
    const trial=id=>shop(id).locator('.shop-trial').click();
    const buy=()=>settings.locator('#redeem-fitting').click();
    const live=()=>desk.evaluate(()=>[K.cat.outfit.slots.torso?.id||null,K.cat.outfit.slots.neck,K.cat.outfit.slots.crown,receipt.balance]);
    const shot=async name=>{
      if(!out)return;
      // The preference arrives before the first fitted draw. Let the
      // preview's own simulation clock finish the drop onto the shoulders.
      await frame.waitForFunction(name=>name==='blue' ?
        K.cat.art.id==='deepseekChan' && !K.cat.art.mesh.getObjectByName('Skirt').visible :
        K.shopItems.outfitAnchor.getObjectByName('InkPaw '+name)?.visible,name);
      await settings.waitForTimeout(660);
      await settings.screenshot({path:path.join(out,'shop-'+name+'.png'),animations:'disabled'});
    };
    for(const [id,cost] of [['sweater',18],['raincoat',20]]){
      assert(await shop(id).isVisible());
      assert.match(await shop(id).innerText(),new RegExp(String(cost)));
      assert.equal(await shop(id).locator('.shop-trial').textContent(),'试穿');
      const size=await shop(id).locator('img').evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight];});
      assert.deepEqual(size,[460,340]);
    }
    await trial('sweater');
    await frame.waitForFunction(()=>K.cat.outfit.slots.torso?.id==='sweater' && K.cat.outfit.fit===1);
    assert.deepEqual(await live(),[null,'office','top',38]);
    await shot('sweater');
    await buy();
    await desk.waitForFunction(()=>receipt.balance===20 && K.cat.outfit.slots.torso?.id==='sweater');
    assert.deepEqual(await live(),['sweater','office','top',20]);
    await sync({shop:'buy:sweater'});
    assert.equal((await live()).at(-1),20);
    await trial('raincoat');
    await frame.waitForFunction(()=>K.cat.outfit.slots.torso?.id==='raincoat' && !K.cat.outfit.slots.neck);
    assert.deepEqual(await live(),['sweater','office','top',20]);
    await settings.emulateMedia({colorScheme:'dark'});
    await shot('raincoat');
    await buy();
    await desk.waitForFunction(()=>receipt.balance===0 && K.cat.outfit.slots.torso?.id==='raincoat');
    assert.deepEqual(await live(),['raincoat',null,'top',0]);
    await settings.evaluate(()=>applyPrefs({coat:'deepseekChan'}));
    await frame.waitForFunction(()=>K.cat.art.id==='deepseekChan' && K.cat.outfit.slots.torso?.id==='raincoat');
    await desk.waitForFunction(()=>K.cat.art.id==='deepseekChan' && !K.cat.art.mesh.getObjectByName('Skirt').visible);
    await shot('blue');
    await settings.locator('.shop-basics button').filter({hasText:'原装'}).click();
    await desk.waitForFunction(()=>K.cat.art.mesh.getObjectByName('Skirt').visible);
    assert.deepEqual(await live(),[null,'collar',null,0]);
    assert(!await desk.evaluate(()=>K.scene.getObjectByName('petCollar').visible));
    await shop('sweater').locator('.shop-action').click();
    await desk.waitForFunction(()=>K.cat.outfit.slots.torso?.id==='sweater');
    await settings.locator('.shop-basics button').getByText('工牌',{exact:true}).click();
    await desk.waitForFunction(()=>K.cat.outfit.slots.neck==='office');
    assert.deepEqual(await live(),['sweater','office',null,0]);
    await shop('sweater').locator('.shop-action').click();
    await desk.waitForFunction(()=>!K.cat.outfit.slots.torso);
    assert.deepEqual(await live(),[null,'office',null,0]);
    const reloaded=await desk.evaluate(()=>{
      cat.memory(JSON.parse(JSON.stringify(K.life.mem)));
      cat.options({wardrobe:'sweater+sakura+office'});cat.step(.7);
      return [K.cat.outfit.slots.torso.id,K.cat.outfit.slots.sideClip,K.cat.outfit.slots.neck,K.life.shop().balance];
    });
    assert.deepEqual(reloaded,['sweater',null,'office',0],'validate each paid slot after restart');
    for(const language of ['zh','en','ja','zh-TW','ko']){
      await settings.evaluate(language=>applyPrefs({language}),language);
      for(const id of ['sweater','raincoat']){
        assert(await shop(id).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        if(language==='en')assert.match(await shop(id).innerText(),/sweater|raincoat/i);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('38 tiles, layered previews, single charges, release, five languages and Blue original outfit passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
