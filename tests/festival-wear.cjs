const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    const errors=[];
    let shop;
    for(const preview of [false,true]){
      const page=await browser.newPage({viewport:preview?{width:1080,height:720}:{width:324,height:332},locale:'zh-CN'});
      page.on('pageerror',e=>errors.push(e.message));
      await page.clock.setFixedTime(new Date(2026,11,18,14));
      await page.goto(pathToFileURL(path.join(web,preview?'settings.html':'index.html')).href+(preview?'':'?dev&nopointer'));
      if(preview){
        await page.evaluate(()=>{
          initCare({wardrobe:'auto',coat:'inkpaw',language:'zh',tune:{}});
          inkPreview.setOpen(true);
        });
        await page.locator('[data-tab="衣柜"]').click();
        await page.evaluate(state=>showWardrobe(state),shop);
        await page.locator('[data-product="sprout"]').scrollIntoViewIfNeeded();
      }
      const scene=preview?await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame():page;
      await scene.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh);
      const change=async options=>{
        if(preview)await page.evaluate(values=>applyPrefs(values),options);
        else await page.evaluate(values=>cat.options(values),options);
      };
      await change({wardrobe:'auto'});
      if(!preview)shop=await page.evaluate(()=>{
        cat.freeze();
        cat.memory({v:1,days:{},lastSeen:Date.now(),wardrobe:{totalKeys:21300,owned:[]}});
        cat.step(.5);
        return K.life.shop();
      });
      await scene.waitForFunction(()=>K.renderer.info.render.frame>0);
      assert.equal(await scene.evaluate(()=>K.life.festival()),'xmas');
      assert.equal(await scene.evaluate(()=>K.cat.hatVisible),false);
      if(process.env.FESTIVAL_SHOTS)await page.screenshot({animations:'disabled',path:path.join(process.env.FESTIVAL_SHOTS,preview?'preview.png':'desktop.png')});
      for(const [prefs,hat] of [[{festival:true},'xmas'],[{festival:false},null],[{wardrobe:'xmas'},'xmas'],[{wardrobe:'none',festival:true},null]]){
        await change(prefs);
        await scene.waitForFunction(kind=>K.cat.outfit.kind===kind,hat,{timeout:4000});
        assert.equal(await scene.evaluate(()=>K.cat.hatVisible),!!hat);
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Desktop and preview agree on automatic, disabled and manual holiday hats.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
