const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:460,height:470},deviceScaleFactor:2});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network request');});
    await p.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await p.evaluate(async()=>{
      Math.random=()=>.42;
      cat.freeze();cat.options({musicEnabled:true,coat:'inkpaw',inputMode:'rhythm',tune:{nightOn:false}});
      await K.cat.art.pending;
      cat.reset();cat.step(.65);
      window.plate=document.querySelector('#music-plate');
      window.read=()=>plate.classList.contains('visible')&&!plate.hidden?document.querySelector('#music-line').textContent:'';
      window.song={playing:true,title:'月光小调',artist:'墨爪',lines:[{t:0,text:'风把月光吹进窗'},{t:2.3,text:'纸上开出一朵云'},{t:4.6,text:'小爪轻轻和着拍'}]};
    });
    assert.deepEqual(await p.evaluate(()=>{
      cat.setMusic(song);cat.step(.2);const first=read();
      cat.setMusic(song);cat.step(2.6);const late=read();
      cat.options({musicDisplay:'notes'});cat.setMusic(song);cat.step(.1);
      return [first,late,read()];
    }),['月光小调','','']);
    assert.equal(await p.evaluate(()=>{
      cat.options({musicDisplay:'lyrics'});cat.setMusic(song);cat.step(2.5);return read();
    }),'纸上开出一朵云');
    for(const mode of ['light','dark']){
      await p.emulateMedia({colorScheme:mode});
      await p.evaluate(d=>document.body.style.background=d?'#242632':'#f0e8da',mode==='dark');
      await p.waitForTimeout(300);
      const box=await p.locator('#music-plate').boundingBox();
      assert(box.y+box.height+2<=470-9 && box.x>=0 && box.x+box.width<=460);
      if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],mode+'-lyrics.png')});
    }
    assert.deepEqual(await p.evaluate(()=>{
      const log=[];
      cat.setMusic({...song,updatedAt:Date.now()-2000,position:3});cat.step(.1);log.push(read());
      cat.setMusic({playing:false});cat.step(.04);log.push(read());
      cat.step(.3);log.push(read());
      cat.setMusic({...song,title:'小夜曲',lines:[]});cat.step(.1);log.push(read());
      cat.step(2.6);log.push(read());
      cat.setMusic(song);cat.step(.1);log.push(read());
      cat.setSecureInput(true);log.push(read());cat.step(.3);log.push(read());
      cat.setSecureInput(false);cat.step(1);log.push(read());
      cat.options({obsEnabled:true});log.push(read());cat.step(.1);log.push(read());
      cat.options({obsEnabled:false});cat.step(.1);log.push(read());
      cat.captureOBS();log.push(read());cat.state.obsUntil=0;
      cat.step(.1);cat.photo('sitting');log.push(read());
      cat.step(2);cat.sleepNow();log.push(read());
      cat.reset();cat.setMusic(song);cat.step(.2);cat.record(1);log.push(read());
      cat.options({musicEnabled:false});log.push(plate.textContent);
      return log;
    }),['小爪轻轻和着拍','','','小夜曲','','风把月光吹进窗','','','风把月光吹进窗','','','风把月光吹进窗','','','','','']);
    assert.deepEqual(errors,[]);
    console.log('PASS local timeline, modes, seek, pause, fallback, privacy and capture');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
