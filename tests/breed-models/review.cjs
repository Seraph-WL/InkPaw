// Capture the production skinned meshes and actual desk action controllers.
// node tests/breed-models/review.cjs <output-directory> [breed ...]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('../chromium-file-scene.cjs');
const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../../companion/web');
const [folder,...requested] = process.argv.slice(2);
if(!folder)throw Error('Pass an output directory for the PNGs');
const breeds = requested.length ? requested :
  'black white orange tuxedo grey calico ragdoll maine siamese devon golden shaded silver lihua linuBrown linuGold'.split(' ');
const views = {
  front:[0,1.38],threeQuarter:[40,1.42,19.6],side:[90,1.26,20.1],back:[180,1.42,18.1],otherSide:[-90,1.32,20.1],
  close:[0,.12,7.4],portrait:[0,0,7.4],profile:[63,-.31,7.4],crown:[-51,3,7.8],ui:null
};
const frames = {
  idle:[.52,Object.keys(views)],
  slowBlink:[.73,['close','profile']],
  inkpawLook:[1.31,['front','close']],
  inkpawLift:[1.05,['front','side']],
  resting:[2.54,['front','side']],
  sleeping:[3.46,['front','threeQuarter']],
  sidelying:[3.35,['threeQuarter','side']],
  turnaround:[3.72,['front','side','back']],
  groom:[.8,['close','threeQuarter']],
  key:[.22,['front','side']],
  space:[.22,['front','side']],
  outfit:[.46,['front','side','back']]
};
const only = process.env.BREED_FRAMES && process.env.BREED_FRAMES.split(',');
const targetViews = process.env.BREED_VIEWS && process.env.BREED_VIEWS.split(',');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:process.env.USE_SWIFTSHADER ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] :
      ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const errors=[];
  try {
    const size=Number(process.env.BREED_SIZE || 528);
    const p=await browser.newPage({viewport:{width:size,height:size},locale:'zh-CN'});
    p.on('pageerror',error=>{errors.push(String(error));console.error(error)});
    p.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,300));});
    await p.addInitScript(()=>{let r=159;Math.random=()=>(r=r*48271%2147483647)/2147483647});
    await p.goto(pathToFileURL(path.resolve(web,'index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await p.evaluate(()=>{
      cat.freeze();
      window.realRender=K.renderer.render.bind(K.renderer);
      K.renderer.render=()=>{};
      K.renderer.setClearColor('#ede7de',1);
    });
    for(const breed of breeds){
      const dir=path.resolve(folder,breed);
      fs.mkdirSync(dir,{recursive:true});
      await p.evaluate(coat=>cat.options({language:'zh',coat,festival:false,wardrobe:'none',
        privacy:true,collar:'none',inputMode:'exact',cup:false,persist:false,sleepAfter:300,
        tune:{nightOn:false}}),breed);
      await p.waitForFunction(id=>K.cat.art.mesh?.getObjectByName('InkPawRig')?.userData.breed===id,breed,
                              {timeout:10000});
      for(const [action,[time,list]] of Object.entries(frames)){
        if(only && !only.includes(action))continue;
        const angles=targetViews || list;
        const pics=await p.evaluate(({action,time,angles,views})=>{
          cat.options({collar:action==='outfit'?'red':'none'});
          cat.reset();
          cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
          cat.step(.76);
          if(action==='key'||action==='space')cat.key(action==='key'?'KeyK':'Space',true);
          else if(!['idle','outfit'].includes(action))cat.test(action);
          cat.step(time);
          const camera=K.camera.clone();
          const model=K.cat.art.mesh;
          const result=angles.map(name=>{
            const [angle,height,fov=16.25]=views[name]||[0,0];
            const pivot=fov<10 ? model.getObjectByName('Mark.Eyes').getWorldPosition(K.V()) : K.V(.20,1.23,-.37);
            const theta=angle*Math.PI/180;
            camera.clearViewOffset();
            camera.fov=fov;
            camera.aspect=1;
            camera.position.copy(pivot).add(K.V(11.7*Math.sin(theta),height,11.7*Math.cos(theta)));
            if(name==='portrait'){
              const head=model.getObjectByName('Mount.Head');
              const forward=K.V(0,0,1).transformDirection(head.matrixWorld);
              camera.position.copy(pivot).addScaledVector(forward,11.7);
              camera.up=K.V(0,1,0).transformDirection(head.matrixWorld);
            }
            camera.lookAt(pivot);
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            K.renderer.render=window.realRender;
            window.realRender(K.scene,name==='ui'?K.camera:camera);
            K.renderer.render=()=>{};
            return K.renderer.domElement.toDataURL('image/png').split(',')[1];
          });
          if(action==='key'||action==='space')cat.key(action==='key'?'KeyK':'Space',false);
          return result;
        },{action,time,angles,views});
        pics.forEach((image,j)=>fs.writeFileSync(path.join(dir,action+'-'+angles[j]+'.png'),Buffer.from(image,'base64')));
      }
      console.log(breed);
    }
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
