// Stress short transitions between the 24 Hz samples of the settings preview.
// No rendering or collision work is added to the production update loop.
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');
const installContactProbe = require('./full-figure-review/contact-probe.cjs');

async function main(){
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:480,height:490}});
    const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.addInitScript(()=>{Math.random=()=>.42;});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat?.art?.mesh?.name==='InkPawFullFigure');
    await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',role:'both',sleepAfter:120,collar:'red',persist:false,
        festival:false,tune:{nightOn:false}});
      await K.cat.art.pending;
      K.renderer.render=()=>{};
    });
    await page.evaluate(installContactProbe);
    const durations={yawn:3.1,groom:3.5,swat:1.4,drag:.8,turnaround:8.3,resting:8,
      sidelying:9,stretch:5,drink:7,snack:7,board:5,sleeping:23};
    let frames=0;
    for(const [action,seconds] of Object.entries(durations)){
      frames+=await page.evaluate(([action,seconds])=>{
        let count=0;
        for(const hz of [32,60]){
          cat.releaseInputs();
          cat.reset();
          cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
          cat.step(.65);
          if(action==='drag'){
            cat.mouseMove(-55,12);
            cat.mouseButton(true,0);
          }else cat.test(action);
          for(let i=0;i<Math.ceil(hz*seconds);i++){
            cat.step(1/hz);
            const hits=window.probeContacts();
            if(hits.length)throw Error(`${action} at ${hz} Hz, frame ${i+1}: ${hits.join(', ')}`);
            count++;
          }
        }
        return count;
      },[action,seconds]);
    }
    console.log(Object.keys(durations).length,'actions at 32 and 60 Hz,',frames,'samples without paw intersections');
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
