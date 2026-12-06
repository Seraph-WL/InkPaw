// Exercise ordinary desktop input at the animation clock's 60 Hz frame boundary.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const p = await browser.newPage({viewport:{width:360,height:368}});
    await p.goto(pathToFileURL(path.join(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art?.mesh);
    const report = await p.evaluate(async () => {
      cat.freeze();cat.reset();
      cat.options({coat:'inkpaw',deskKit:{layout:'108'},persist:false,tune:{nightOn:false}});
      await K.cat.art.pending;
      cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;cat.step(.7);
      function press(code) {
        cat.key(code,true);
        const cap=K.keyboard.resolve(code);
        const atInput=cap.down;
        let frames=0;
        while(frames<12 && !cap.down){cat.step(1/60);frames++;}
        const paws=cat.inspect().paws;
        const side=paws.L.key===code?'L':paws.R.key===code?'R':null;
        cat.key(code,false);cat.step(.55);
        return {code,atInput,frames,side};
      }
      const strokes=['KeyG','F1','Numpad1'].map(press);
      cat.mouseMove(-500,12);cat.step(.12);strokes.push(press('KeyK'),press('KeyJ'));
      cat.mouseMove(-45,3);cat.step(.12);
      const grabbed=cat.inspect().paws.L.onMouse;cat.step(.45);
      const released=!cat.inspect().paws.L.onMouse;
      cat.mouseButton(true,0);cat.step(.7);const held=cat.inspect().paws.L.onMouse;cat.mouseButton(false,0);
      return {strokes,grabbed,released,held};
    });
    for(const s of report.strokes)assert(!s.atInput && s.frames>=1 && s.frames<=3,JSON.stringify(s));
    assert.deepEqual(report.strokes.slice(-2).map(s=>s.side),['R','R']);
    assert(report.grabbed && report.released && report.held,JSON.stringify(report));
    console.log(report);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
