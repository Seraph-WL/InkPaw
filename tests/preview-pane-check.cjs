// Local file (WK-style bridge) and Tauri/WebView2 origin. No global input or external sites.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,serveFigures}=require('./chromium-file-scene.cjs');
const root=path.resolve(__dirname,'../companion/web');
const fixture=`<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'self' file:; script-src 'self'; style-src 'unsafe-inline'">
<style>#scene-mount,iframe{width:300px;height:307px;border:0}</style>
<input id=focus-test><button id=preview-toggle><i></i><span class=toggle-label></span></button><div id=desk-preview><div id=scene-mount></div>
<select id=preview-motion></select><button id=replay-motion>Replay</button><button data-preview-action=typing>typing</button><button data-preview-action=pet>pet</button><button data-preview-action=curious>curious</button><button data-preview-action=push>push</button><button data-preview-action=yawn>yawn</button><button data-preview-action=turnaround>turn</button></div>
<script src="cat-profiles.js"></script><script src="preview-pane.js"></script>`;

async function check(browser,dir,windows) {
  const context=await browser.newContext({viewport:{width:1040,height:850}});
  if(!windows)await serveFigures(context,dir);
  const external=[],errors=[];
  await context.addInitScript(windows=>{
    window.__hostCalls=[];window.__audioStarts=0;
    const Ctx=window.AudioContext;
    window.AudioContext=class extends Ctx {constructor(){super();++window.__audioStarts;}};
    if(windows)window.__TAURI_INTERNALS__={invoke:(...args)=>{window.__hostCalls.push(args);return Promise.resolve();}};
    const handler=channel=>({postMessage:value=>windows
      ? window.__TAURI_INTERNALS__.invoke('host_message',{channel,message:value})
      : window.__hostCalls.push([channel,value])});
    window.webkit={messageHandlers:{cat:handler('cat'),stats:handler('stats'),settings:handler('settings')}};
  },windows);
  await context.route(/^https?:/,async route=>{
    const u=new URL(route.request().url());
    if(!windows||u.origin!=='http://tauri.localhost'){external.push(u.href);await route.abort();return;}
    const asset=path.resolve(dir,'.'+decodeURIComponent(u.pathname));
    if(!asset.startsWith(dir+path.sep)||!fs.existsSync(asset)){
      errors.push('Missing fixture resource: '+u.pathname);
      await route.fulfill({status:404});return;
    }
    await route.fulfill({path:asset});
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  const scene=async()=>{
    const element=await page.waitForSelector('#scene-mount iframe');
    const child=await element.contentFrame();
    await child.waitForFunction(()=>typeof K!=='undefined' && K.cat && K.renderer.info.render.frame>0);
    return child;
  };
  await page.goto(windows?'http://tauri.localhost/preview-check.html':pathToFileURL(path.join(dir,'preview-check.html')).href);
  let child=await scene();
  await page.focus('#focus-test');
  await page.evaluate(()=>inkPreview.sync({coat:'calico',board:'fish',wardrobe:'saturn',wardrobeOwned:[],cup:true,festival:false,
    sound:true,keySound:'blue',persist:true,role:'mouse',catShelf:[{name:'private'}]}));
  await child.waitForFunction(()=>K.cat.look.coat==='calico'&&K.cat.look.board==='fish');
  await child.waitForFunction(()=>K.cat.art.id==='calico'&&K.cat.art.mesh?.visible&&!!globalThis.InkPawCatalog);
  assert.equal(await child.evaluate(()=>K.cat.outfit.kind),null);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'focus-test');
  const box=await page.locator('#scene-mount').boundingBox();
  await page.mouse.move(box.x+25,box.y+20);
  await page.waitForTimeout(80);
  const start=await child.evaluate(()=>K.mouseProp.group.position.toArray());
  await page.mouse.move(box.x+250,box.y+140,{steps:14});
  await child.waitForFunction(([x,,z])=>K.mouseProp.group.position.x>x+.045 && K.mouseProp.group.position.z>z+.035,start);
  await page.mouse.move(box.x+65,box.y+42,{steps:10});
  await child.waitForFunction(([x,,z])=>K.mouseProp.group.position.x<x+.03 && K.mouseProp.group.position.z<z+.025,start);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'focus-test');
  await page.evaluate(()=>inkPreview.setOwned(['saturn']));
  await child.waitForFunction(()=>K.cat.outfit.kind==='saturn');
  // The pointer sweep above also dilates the pupils. Sample the neutral
  // baseline before measuring the independent curious demo.
  await child.waitForFunction(()=>K.cat.eyes[0].pupil.scale.x<.05);
  await child.evaluate(()=>{
    window.__frames=0; window.__gaze=0; window.__keys=false; window.__squint=false;
    const render=K.renderer.render.bind(K.renderer),baseline=K.cat.eyes[0].pupil.scale.x;
    window.valueAt=(name,key)=>{
      const part=K.cat.art.mesh.getObjectByName(name);
      return part.morphTargetInfluences[part.morphTargetDictionary[key]];
    };
    window.facing=()=>{
      const world=K.cat.art.mesh.matrixWorld;
      // Standing pets lean forward. Measure yaw on the desk plane and
      // reject a reclining or rolled pose before projecting its heading.
      if(K.V(0,1,0).transformDirection(world).y<.8)return 0;
      const forward=K.V(0,0,1).transformDirection(world);
      forward.y=0;
      return forward.normalize().z;
    };
    K.renderer.render=(...args)=>{
      // Several offscreen silhouette passes belong to one presentation.
      if(args[0]===K.scene && args[1]===K.camera)window.__frames++;
      window.__keys ||= ['KeyF','KeyJ','Space'].some(code=>K.keyboard.resolve(code).down);
      window.__squint ||= ['Eye.L','Eye.R'].every(name=>valueAt(name,'Blink')>.85);
      window.__gaze=Math.max(window.__gaze,K.cat.eyes[0].pupil.scale.x-baseline);
      return render(...args);
    };
    window.postMessage({channel:'inkpaw.desk-preview.v1',kind:'look',value:{coat:'orange'}},'*');
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF'}));
  });
  await page.waitForTimeout(100);
  assert.deepEqual(await child.evaluate(()=>[K.cat.look.coat,window.__keys,typeof window.cat]),['calico',false,'undefined']);
  for(const [action,predicate] of [['typing',()=>window.__keys],['pet',()=>window.__squint],['curious',()=>window.__gaze>.05]]) {
    await page.locator('[data-preview-action='+action+']').click();
    await child.waitForFunction(predicate);
  }
  assert.deepEqual(await child.evaluate(()=>[K.life.mem.days,K.life.mem.bond,K.life.mem.wardrobe.totalKeys,window.__audioStarts,window.__hostCalls]),[{},0,0,0,[]]);
  await page.locator('#preview-motion').selectOption('drink');
  await child.waitForFunction(()=>K.scene.getObjectByName('mealProp')?.visible && K.scene.getObjectByName('mealProp').userData.kind==='water');
  await page.locator('[data-preview-action=push]').click();
  await page.mouse.move(box.x+15,box.y+20,{steps:4});
  await child.waitForFunction(()=>K.cup.group.position.x < K.cup.home.x-.10,undefined,{timeout:25000});
  await child.waitForFunction(()=>!K.cup.group.visible);
  await page.locator('[data-preview-action=yawn]').click();
  await child.waitForFunction(()=>valueAt('Mouth','Open')>.75);
  await child.waitForFunction(()=>valueAt('Mouth','Open')<.015);
  await page.locator('[data-preview-action=turnaround]').click();
  await child.waitForFunction(()=>facing()<-.95);
  await child.waitForFunction(()=>facing()>.999);
  // After the demo expires a visible preview should still breathe and sway at
  // a low frame rate. Reduced motion returns it to a still frame.
  await page.waitForTimeout(2900);
  const from=await child.evaluate(()=>window.__frames);
  await page.waitForTimeout(1200);
  const count=await child.evaluate(()=>window.__frames)-from;
  assert.ok(count>=2&&count<=15,'可见预览的待机绘制次数 '+count);
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(600);
  const paused=await child.evaluate(()=>window.__frames);await page.waitForTimeout(420);
  assert.equal(await child.evaluate(()=>window.__frames),paused,'减少动态时停止待机重绘');
  await page.locator('#preview-toggle').click();
  await page.waitForFunction(()=>!document.querySelector('#scene-mount iframe'));
  assert.equal(await page.locator('#preview-toggle i').count(),1);
  assert.equal(await page.locator('#preview-toggle').getAttribute('aria-expanded'),'false');
  await page.setViewportSize({width:710,height:800});
  assert.equal(await page.locator('#preview-toggle').getAttribute('aria-expanded'),'false');
  await page.locator('#preview-toggle').click();child=await scene();
  await child.waitForFunction(()=>K.cat.look.board==='fish'&&K.cat.outfit.kind==='saturn');
  await page.setViewportSize({width:1000,height:850});
  await page.waitForFunction(()=>!document.querySelector('#scene-mount iframe'));
  await page.locator('#preview-toggle').click();await scene();
  await page.evaluate(()=>inkPreview.setOpen(false));
  await page.waitForFunction(()=>!document.querySelector('#scene-mount iframe'));
  await page.evaluate(()=>inkPreview.setOpen(true));child=await scene();
  assert.equal(await child.evaluate(()=>K.cat.look.coat),'calico');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  assert.deepEqual(await page.evaluate(()=>window.__hostCalls),[]);
  console.log((windows?'Tauri/WebView2 协议':'本地文件 WK 协议')+' 主题、装扮、互动、静止、断点与宿主隔离通过');
  await context.close();
}
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-pane-'));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try {
    fs.cpSync(root,dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'preview-check.html'),fixture);
    await check(browser,dir,false);await check(browser,dir,true);
  } finally {await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
