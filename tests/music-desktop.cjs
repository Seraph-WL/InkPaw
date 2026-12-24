// Exercise the desktop scene, including playback arriving before the bundled model.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:400,height:410}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    let release, reads=0;
    const gate=new Promise(resolve=>release=resolve);
    await page.route('**/inkpaw-full.glb',async route=>{
      await gate;
      if(++reads===1)return route.abort();
      return route.fallback();
    });
    await page.addInitScript(()=>{window.inkPawWaitForCoat=true;});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer',
      {waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.cat?.step);
    const waiting=await page.evaluate(()=>{
      cat.freeze();
      // Both native hosts can paint before they send the selected coat.
      cat.step(.15);
      if(!cat.inspect().paws.L.position.every(Number.isFinite))throw Error('Invalid paw before host options');
      cat.options({coat:'inkpaw',musicEnabled:true,musicPhones:true,collar:'red',inputMode:'rhythm',tune:{nightOn:false}});
      cat.setMusic({playing:true,title:'Test'});
      cat.step(.7);
      return [cat.inspect().links.playing,!!K.cat.art.mesh,!!K.scene.getObjectByName('musicHeadphones')?.visible,
        K.scene.children.some(o=>o.name.startsWith('musicNote.')&&o.visible), K.cat.body.visible,
        document.getElementById('music-plate').hidden];
    });
    release();
    assert.deepEqual(waiting,[true,false,false,false,false,true],'keep playback, hold accessories until the model attaches');
    await page.waitForFunction(()=>!!K.cat.art.mesh);
    assert.equal(reads,2);
    const result=await page.evaluate(()=>{
      cat.step(3);
      const root=K.cat.art.mesh, eye=root.getObjectByName('Mark.Eyes');
      const phones=K.scene.getObjectByName('musicHeadphones');
      let count=0;
      const probe=()=>{
        cat.step(.05);
        if(!cat.inspect().links.playing || !phones?.visible || phones.userData.alpha!==1 ||
          !root.visible || !K.cat.body.visible || !(phones.position.distanceTo(eye.getWorldPosition(K.V()))<.3))
          throw Error('Lost model or headphones at sample '+count);
        count++;
      };
      for(let i=0;i<100;i++){
        const x=Math.cos(i*.2),y=Math.sin(i*.2);
        cat.cursor(200+x*340,205+y*230);
        cat.mouseMove(x*350,y*250);
        if(i===12 || i===70)cat.mouseButton(true);
        if(i===36 || i===90)cat.mouseButton(false);
        if(i%10===2)cat.key('KeyD',true);
        if(i%10===5)cat.key('KeyD',false);
        if(i%8===0)cat.wheel(1);
        probe();
      }
      cat.step(3);
      probe();
      return [count,cat.inspect().links.sway];
    });
    assert.deepEqual(result,[101,1]);
    assert.deepEqual(errors,[]);
    console.log('Desktop playback survives delayed model, retry, mouse, drag and typing.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
