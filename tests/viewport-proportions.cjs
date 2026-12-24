const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

// The end of the brush can be inside the camera while its paper border
// is cut off. Read the rendered edge, including the ink and paper passes.
async function checkBrush({id, density}) {
  const {renderer, camera, scene} = K;
  renderer.setPixelRatio(density);
  K.resize();
  cat.releaseInputs();
  cat.options({coat:id, inputMode:'exact', deskKit:{layout:'104'}, privacy:true, persist:false});
  await K.cat.art.pending;
  const original = camera.projectionMatrix.clone();
  const definition = K.cat.currentDefinition(id);
  definition.shape = {...definition.shape, tail:1.5, girth:1.18};
  cat.options({coat:'custom', custom:{definition}, persist:false});
  await K.cat.art.pending;
  if (K.cat.art.error || K.cat.art.id!==id) throw Error('Missing '+id);
  const fixed = camera.projectionMatrix.clone();
  const gl = renderer.getContext();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const rgba = new Uint8Array(w*h*4);
  const pixel = (x,y) => rgba[4*(x+y*w)+3];
  function reset() {
    cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
  }
  function check(label) {
    if (!camera.projectionMatrix.equals(fixed)) throw Error(id+' changed framing during '+label);
    renderer.render(scene,camera);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    let right=0, top=0, visible=0;
    for (let y=Math.floor(.15*h); y<h; y++) {
      right=Math.max(right,pixel(w-1,y));
      for (let x=0; x<w; x+=8) if (pixel(x,y)===255) visible++;
    }
    for (let x=0; x<w; x++) top=Math.max(top,pixel(x,h-1));
    if (visible<500 || right || top)
      throw Error([id,innerWidth,density,label,'solid',visible,'right',right,'top',top].join(' '));
  }
  reset();
  cat.step(.7);
  cat.test('turnaround');
  for (let i=1; i<=390; i++) {
    cat.step(1/60,60);
    if ([77,79,385,387,389].includes(i)) check('turn '+i);
  }
  if (id!=='maine' && id!=='ragdoll') return;
  // Same input and idle phase as the 360 × 368 chapter of the tail reel.
  reset();
  const period=2*Math.PI/(1.7*K.catCoatArt.profiles[id].rate);
  const phase=id==='maine' ? .15 : .18;
  const delay=(period*phase-cat.state.lastInput-.7)%period;
  cat.step((delay+period)%period,30);
  reset();
  cat.step(.7);
  cat.test('inkpawTail');
  cat.step(id==='maine'?179/120:1.46,120);
  cat.key('Space',true);
  cat.key('MetaLeft',true);
  for (let i=0; i<=58; i++) {
    if (i===16) cat.key('Space',false);
    cat.step(1/120,120);
    if (i<=16 || i>=48) check('chord '+i);
  }
  cat.releaseInputs();
  cat.options({coat:id,persist:false});
  await K.cat.art.pending;
  if (!camera.projectionMatrix.equals(original)) throw Error(id+' retained a custom camera offset');
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage();
    const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname, '../companion/web');
    await page.goto(pathToFileURL(path.join(web, 'index.html')).href + '?dev&nopointer');
    await page.waitForFunction(() => window.cat?.freeze && K.cat.art.mesh?.visible);
    for (const [width, height] of [[360,368],[270,276],[540,552],[660,360],[300,520]]) {
      await page.setViewportSize({width,height});
      const ratio = await page.evaluate(() => {
        K.resize(); K.camera.updateMatrixWorld();
        // Project a square parallel to the camera sensor into actual CSS pixels.
        const center = K.V(0,1,0), origin = center.clone().project(K.camera);
        const extents = [K.V(1,0,0), K.V(0,1,0)].map(axis => {
          const p = center.clone().add(axis.applyQuaternion(K.camera.quaternion)).project(K.camera);
          return Math.hypot((p.x-origin.x)*innerWidth/2,(p.y-origin.y)*innerHeight/2);
        });
        return extents[0] / extents[1];
      });
      assert.ok(Math.abs(ratio-1)<0.001, `${width}×${height} distorted the scene by ${ratio}`);
    }
    // A pinhole along a dark ear is hard to see against the standard
    // preview paper. Read the alpha channel of the transparent desktop.
    await page.setViewportSize({width:360,height:368});
    const samples=await page.evaluate(()=>{
      cat.freeze();cat.options({cup:false,wardrobe:'none',festival:false,persist:false});
      cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;cat.step(.85);
      const {renderer,camera,scene}=K,gl=renderer.getContext();
      const orbit=camera.clone(),target=K.V(.2,1.15,-.37);
      orbit.clearViewOffset();orbit.fov=15;orbit.aspect=innerWidth/innerHeight;
      orbit.updateProjectionMatrix();
      const views=[];
      for(const density of [1,1.5]){
        renderer.setPixelRatio(density);K.resize();
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,rgba=new Uint8Array(w*h*4);
        const pixel=(x,y)=>rgba[4*(x+y*w)+3];
        for(const degrees of [null,43,80,135,180]){
          const rad=degrees*Math.PI/180;
          orbit.position.set(11.7*Math.sin(rad),.75,11.7*Math.cos(rad)).add(target);
          orbit.lookAt(target);
          renderer.render(scene,degrees===null?camera:orbit);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          let gaps=0,covered=0,stray=0;
          const byRow=new Uint16Array(h),byCol=new Uint16Array(w);
          for(let y=Math.floor(.52*h);y<h-1;y++)for(let x=1;x<w-1;x++){
            const a=pixel(x,y),l=pixel(x-1,y),r=pixel(x+1,y),t=pixel(x,y+1),b=pixel(x,y-1);
            if(a===255)covered++;
            if(l===255 && r===255 || t===255 && b===255)gaps+=1-a/255;
            if(a>0 && !l && !r)stray=Math.max(stray,++byCol[x]);
            if(a>0 && !t && !b)stray=Math.max(stray,++byRow[y]);
          }
          views.push({density,degrees,gaps:gaps/density,stray,covered});
        }
      }
      return views;
    });
    for(const view of samples){
      assert(view.covered>8000,'Missing silhouette '+JSON.stringify(view));
      assert(view.stray<16,'Stray line at render target edge '+JSON.stringify(view));
    }
    // Gaps sum lost coverage in CSS pixels. Small eyelash and whisker
    // edges vary by GPU. A broken matte costs over 50 pixels on average.
    const average=samples.reduce((n,v)=>n+v.gaps,0)/samples.length;
    assert(average<32,'Transparent seams in the outline '+average);
    for (const [width,height,density] of [[360,368,2],[328,335,1],[270,276,1.5]]) {
      await page.setViewportSize({width,height});
      for (const id of ['maine','ragdoll','grey','golden','linuBrown'])
        await page.evaluate(checkBrush,{id,density});
    }
    console.log('五种桌宠与预览窗口尺寸均按原始宽高比显示。');
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
