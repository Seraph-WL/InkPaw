// Exercise the actual scene, raycast targets and the same tap protocol as
// the native hosts. No real input, inventory or persistent settings needed.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:360,height:368},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const capture=async name=>{
      if(!process.env.DESK_TAP_FRAMES)return;
      fs.mkdirSync(process.env.DESK_TAP_FRAMES,{recursive:true});
      await page.screenshot({path:path.join(process.env.DESK_TAP_FRAMES,name+'.png')});
    };
    const url=pathToFileURL(path.join(__dirname,'../companion/web/index.html'));
    await page.goto(url.href+'?dev&bg=eadcc8');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const points=await page.evaluate(()=>{
      cat.freeze();
      cat.options({language:'zh',coat:'inkpaw',cup:true,through:false,shopDecor:'lamp',tune:{nightOn:false}});
      cat.reset();cat.step(.8);
      const at=p=>{p.project(K.camera);return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];};
      const item=K.shopItems.lampTarget;
      return {
        pet:at(K.cat.art.mesh.getObjectByName('Mark.Eyes').getWorldPosition(K.V())),
        drag:at(K.cat.art.mesh.getObjectByName('Chest').getWorldPosition(K.V())),
        cup:at(K.cup.group.localToWorld(K.V(0,.15,0))),
        lamp:at(item.localToWorld(K.V(-.26,.63,.08))),
        desk:at(K.keyboard.group.getWorldPosition(K.V())),
      };
    });
    for(const [id,[x,y]] of Object.entries(points)) {
      assert.equal(await page.evaluate(([x,y])=>cat.hitTest(x,y,true),[x,y]),id);
    }
    await capture('lamp-on');
    await page.mouse.click(...points.lamp);
    assert.equal(await page.evaluate(()=>{cat.step(.08);return K.shopItems.lampTarget.userData.lit;}),false);
    await capture('lamp-off');
    const [x,y]=points.drag;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+12,y);
    await page.mouse.move(x,y);await page.mouse.up();
    assert.equal(await page.evaluate(()=>cat.inspect().pose),undefined,'drag returning to origin is still a drag');
    await page.mouse.down();await page.mouse.move(x+2,y+2);await page.mouse.up();
    assert.equal(await page.evaluate(()=>{cat.step(.3);return cat.inspect().pose;}),'tilt');
    await capture('tap');
    await page.mouse.dblclick(x,y);
    assert.equal(await page.evaluate(()=>{cat.step(.5);return cat.inspect().pose;}),'slowBlink');
    await capture('double-tap');
    await page.mouse.dblclick(...points.pet);
    assert.equal(await page.evaluate(()=>cat.inspect().blink>0),true,'head double tap requests a social response');
    await page.evaluate(()=>{cat.reset();cat.step(.3);cat.options({through:true});});
    const hint=page.locator('#through-hint');
    assert.match(await hint.innerText(),/按住 (⌥|Alt)/);
    const opacity=await page.evaluate(()=>[1,.35,0,.45].map(hoverOpacity=>{
      cat.options({hoverOpacity});
      return Number(K.renderer.domElement.style.opacity);
    }));
    assert.deepEqual(opacity,[1,.35,0,.45]);
    await capture('pass-through');
    await page.evaluate(()=>{cat.tap('lamp');cat.unlock(true);});
    assert.match(await hint.innerText(),/松开 (⌥|Alt)/);
    assert.equal(await page.evaluate(()=>K.shopItems.lampTarget.userData.lit),false,'click-through suppressed lamp action');
    await capture('unlocked');
    await page.mouse.move(...points.lamp);
    await page.keyboard.down('Alt');await page.mouse.down();
    await page.keyboard.up('Alt');await page.mouse.up();
    assert.equal(await page.evaluate(()=>K.shopItems.lampTarget.userData.lit),true,'captured tap survives releasing Alt first');
    assert.equal(await hint.count(),0);
    await page.evaluate(()=>{cat.options({through:false,shopDecor:''});cat.step(.1);});
    assert.notEqual(await page.evaluate(([x,y])=>cat.hitTest(x,y),points.lamp),'lamp');
    await page.mouse.click(...points.cup);
    assert.equal(await page.evaluate(()=>{cat.step(.3);return cat.inspect().pose;}),'drink');
    await page.evaluate(()=>{cat.step(2.6);});
    await capture('cup');
    // The rear edge of each of these caps projects above the case.
    // Exercise the same public hit test and the click path used by the host.
    await page.evaluate(()=>{
      cat.options({deskKit:{layout:'108'},inputMode:'exact',privacy:false});
      cat.reset();cat.step(.8);
    });
    for(const code of ['ControlLeft','Space','NumpadDecimal']){
      const [x,y,hit]=await page.evaluate(code=>{
        const p=K.keyboard.keyTop(K.keyboard.resolve(code),K.V()).project(K.camera);
        const x=(1+p.x)*innerWidth/2,y=(1-p.y)*innerHeight/2;
        return [x,y,cat.hitTest(x,y,true)];
      },code);
      assert.equal(hit,'desk',code+' cap');
      await page.mouse.click(x,y);
      const tapped=await page.evaluate(code=>{
        const key=K.keyboard.resolve(code);
        let pressed=false;
        for(let i=0;i<35;i++){cat.step(1/60);pressed||=key.down;}
        return pressed && !key.down;
      },code);
      assert(tapped,code+' press and release');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS desktop taps, drag threshold, double tap, lamp, hold-to-unlock and drink');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
