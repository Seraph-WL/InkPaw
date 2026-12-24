const {chromium}=require('./chromium-file-scene.cjs');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const fs=require("node:fs"),out=process.env.INKPAW_SETTINGS_REVIEW||path.resolve(__dirname,'../build/settings-review');
const url=file=>pathToFileURL(path.join(process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web'),file)).href;
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const ctx=await browser.newContext({viewport:{width:1280,height:860},locale:'zh-CN',deviceScaleFactor:1.5});
 await ctx.setOffline(true);fs.mkdirSync(out,{recursive:true});
 const scene=await ctx.newPage();
 await scene.goto(url('index.html')+'?dev&nopointer');
 await scene.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
 const shop=await scene.evaluate(()=>{
   cat.freeze();cat.options({coat:'inkpaw',persist:true,inputMode:'rhythm'});
   cat.memory({v:1,days:{},lastSeen:Date.now(),wardrobe:{totalKeys:47*300,owned:[]}});
   return K.life.shop();
 });
 await scene.close();
 const p=await ctx.newPage(),errors=[];
 p.on('request',r=>{if(r.url().startsWith('http'))errors.push('unexpected network request')});
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url('settings.html'));
 await p.evaluate(s=>{
   initCare({appVersion:s.version,language:'zh',coat:'inkpaw',catCount:1,coat2:'orange',scale:1,opacity:1,hoverOpacity:.45,keySound:'off',keyVolume:.35,cup:true,sound:true,through:true,board:'cream',sleepAfter:60,wardrobe:'auto',eye:'auto',collar:'none',isMac:true,keyboardAccess:true,tune:{},login:{on:true},festival:true,inputMode:'rhythm',musicEnabled:true,musicPhones:true,musicDisplay:'title'});
   inkPreview.setOpen(true);showWardrobe(s);
 },{...shop,version:require('../companion/win/package.json').version});
 const f=await (await p.locator('#scene-mount iframe').elementHandle()).contentFrame();
 await f.waitForFunction(()=>typeof K!=='undefined'&&K?.cat?.art?.mesh?.name==='InkPawFullFigure');
 const width=1280,minHeight=856;
 for(const mode of ['light','dark']){
  await p.emulateMedia({colorScheme:mode});
  const shot=async name=>{
   await p.mouse.move(2,2);
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.src&&i.getClientRects().length).map(i=>i.decode()))});
   await p.setViewportSize({width,height:minHeight});
   const overflow=()=>p.locator('#settings-main').evaluate(m=>m.scrollHeight-m.clientHeight);
   await p.waitForTimeout(180);
   let dy=await overflow();
   for(let pass=0;dy>0&&pass<3;pass++){
    await p.setViewportSize({width,height:p.viewportSize().height+dy+4});await p.waitForTimeout(140);
    dy=await overflow();
   }
   await p.locator('#settings-main').evaluate(m=>m.scrollTop=0);
   assert.equal(dy,0,name+' requires scrolling');
   assert.equal(await p.locator('#settings-main').evaluate(m=>m.scrollWidth<=m.clientWidth),true);
   await p.evaluate(()=>{
     const preview=document.querySelector('#scene-mount iframe');
     preview.contentWindow.postMessage({channel:'inkpaw.desk-preview.v1',kind:'reset-demo'},'*');
   });
   await p.waitForTimeout(440);
   console.log(mode,name,p.viewportSize().height);
   await p.screenshot({path:path.join(out,mode+'-'+name+'.png'),animations:'disabled',fullPage:true});
  };
  async function tab(name){await p.locator('[data-tab="'+name+'"]').click();}
  async function segment(name){await p.locator('[data-panel]:visible').first().waitFor();await p.locator('[data-segment="'+name+'"]').click();}
  await tab('猫咪');
  await p.evaluate(()=>applyPrefs({inputMode:'rhythm',sound:true,through:true,wardrobe:'auto',musicEnabled:true,musicDisplay:'title',catCount:1}));
  await shot('pets');
  await tab('桌面');await segment('theme');
  await p.locator('#desk-mix').evaluate(group=>group.open=false);
  await shot('desk');
  await p.locator('#desk-mix summary').click();
  await shot('desk-mix');
  await segment('objects');await shot('desk-objects');
  await segment('window');await shot('desk-window');
  await segment('sound');await shot('desk-sound');
  await p.locator('[data-field=sound] input').uncheck();
  assert(await p.locator('#habit-purrVolume').isDisabled());await shot('desk-quiet');
  await tab('习性');
  assert.deepEqual(await p.locator('#presets button').allTextContents(),['随和','高冷','粘人','急性子','机灵']);
  assert.equal(await p.locator('#presets [aria-pressed=true]').textContent(),'随和');
  await shot('focus');
  for(const [i,name] of ['aloof','affectionate','quick','curious'].entries()){
    const button=p.locator('#presets button').nth(i+1);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    await shot(name);
    await p.locator('#undo-preset').click();
    assert.equal(await p.locator('#presets [aria-pressed=true]').textContent(),'随和');
  }
  await p.locator('#musicEnabled').uncheck();await shot('focus-off');
  await tab('系统');await segment('general');
  await p.evaluate(()=>inkUpdateResult({status:'idle'}));
  assert(await p.locator('#auto-update').isChecked());
  await shot('system-rhythm');await p.locator('[data-input-mode=exact]').click();
  await p.locator('[data-field=privacy]').waitFor();await shot('system');
  // Staged UI states, no network, no installer launch.
  for(const status of ['downloading','ready','current','offline','unpublished']){
    await p.evaluate(status=>inkUpdateResult({status,version:'1.0.0',progress:64}),status);
    assert.equal(await p.locator('#download-installer').isVisible(),status==='ready');
    await shot('update-'+status);
  }
  await p.evaluate(()=>inkUpdateResult({status:'idle'}));
  await tab('相册');await shot('photos');
  await tab('桌面');await segment('theme');
  await p.locator('[data-design=moon]').click();await p.locator('#desk-editions').click();
  await p.waitForSelector('#shop-editions[data-edition=moon]:visible');await shot('matching');
  await p.evaluate(()=>applyPrefs({board:'cream',deskKit:{}}));
 }
 fs.copyFileSync(path.join(__dirname,'settings-review.html'),path.join(out,'index.html'));
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
