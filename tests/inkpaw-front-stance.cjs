// Sample the production desk camera. Bone lengths alone cannot catch a wide
// stance, a sideways elbow or a pair of tucked paws sliding off the chin.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:480,height:490}});
    const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.addInitScript(()=>{let seed=420;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const result = await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',role:'both',sleepAfter:120,festival:false,tune:{nightOn:false}});
      await K.cat.art.pending;
      // Project with the production view matrix even if the renderer hasn't
      // drawn its first frame before we replace render() for sampling.
      K.camera.updateMatrixWorld();
      K.renderer.render=()=>{};
      const mesh=K.cat.art.mesh;
      const point=name=>mesh.getObjectByName(name).getWorldPosition(K.V());
      const project=v=>{
        const p=v.clone().project(K.camera);
        return {x:p.x*innerWidth/2,y:-p.y*innerHeight/2};
      };
      const poses={};
      for(const action of ['sitting','resting','sleeping','board']){
        cat.reset();
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
        cat.step(1);
        cat.test(action);
        const m=poses[action]={drift:0,splay:0,center:0,separation:Infinity,clearance:Infinity,
          setback:Infinity,peakStep:0};
        const last=[];
        for(let i=0;i<100;i++){
          cat.step(1/30);
          const pads=['R','L'].map((s,j)=>{
            const [a,e,w,t]=['ForeUpper','ForeLower','ForePaw','ToeContact'].map(n=>point(n+'.'+s));
            if(i)m.peakStep=Math.max(m.peakStep,e.distanceTo(last[j]));
            last[j]=e;
            if(i>=60){
              const [upper,elbow,wrist]=[a,e,w].map(project);
              m.drift=Math.max(m.drift,Math.abs(upper.x-wrist.x));
              m.splay=Math.max(m.splay,Math.abs(elbow.x-wrist.x));
              m.setback=Math.min(m.setback,Math.min(a.z,w.z)-e.z);
            }
            return project(t);
          });
          if(i<60)continue;
          const chin=project(point('Mark.Mouth'));
          m.center=Math.max(m.center,Math.abs((pads[0].x+pads[1].x)/2-chin.x));
          m.separation=Math.min(m.separation,pads[1].x-pads[0].x);
          m.clearance=Math.min(m.clearance,pads[0].y-chin.y,pads[1].y-chin.y);
        }
      }
      return poses;
    });
    console.log(JSON.stringify(result,null,2));
    const {sitting,...lying}=result;
    assert(sitting.drift<4 && sitting.splay<3 && sitting.setback>.08,'Align the seated wrists below the shoulders with flexion in depth');
    for(const [name,m] of Object.entries(lying)){
      assert(m.center<7 && m.separation>35 && m.clearance>30,name+' paws must flank the chin');
      // The awake sphinx pose bears weight on both elbows with the chin
      // well above them. Only the sleeping poses lower a cheek onto a paw.
      if(name==='resting')assert(m.clearance>61 && m.clearance<79,'awake chin must clear the wrists');
      else assert(m.clearance<45,name+' paws project too far beyond the chin');
      assert(m.peakStep<.20,name+' elbow jumped during lowering');
      assert(m.splay<15 && m.setback>.03,name+' elbows must fold behind the shoulders');
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
