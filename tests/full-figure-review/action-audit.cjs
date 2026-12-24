// Render each action from a fresh settings preview. Advance its own RAF driver,
// so inputs, springs and IK run in the same order as in the interactive picker.
const {chromium} = require('../chromium-file-scene.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname, '../../companion/web');
const durations = {
  pet:1.8, typing:5, curious:2.3, bubble:3.6, push:10, yawn:3.1, turnaround:8.3,
  annoy:5, smash:2, groom:3.5, stretch:6, drink:8, snack:7.5, resting:8.5,
  sidelying:10, sleeping:6, inkpawListen:3, inkpawLift:3, inkpawLook:3, inkpawTail:3,
  board:6, knead:5.8, nag:6, sitting:2, drag:2.1, wake:5.8, squint:2.2,
  slowBlink:1.5, tilt:2, look:2.4, ear:.55, tail:1.2, nudge:3, friendtyping:2,
  swat:1.2, oops:1.6, space:1.2, save:2.2, clipboard:2.5, play:4.6, music:8
};

function clock() {
  if (!location.search.includes('desk-preview')) return;
  let seed=3419, stamp=0, handle=0;
  const pending=new Map();
  Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
  performance.now=()=>stamp;
  window.requestAnimationFrame=callback=>{pending.set(++handle,callback);return handle;};
  window.cancelAnimationFrame=id=>pending.delete(id);
  window.advancePreview=(milliseconds=1000/24+.001)=>{
    stamp+=milliseconds;
    const scheduled=[...pending.values()];
    pending.clear();
    scheduled.forEach(callback=>callback(stamp));
  };
  window.addEventListener('message',e=>{
    if(e.data?.kind==='demo')window.auditAction=e.data.value.action || e.data.value;
  });
}

function record(duration) {
  const mesh=K.cat.art.mesh, sides=['L','R'];
  const node=name=>mesh.getObjectByName(name);
  const names=['Head','Neck','Chest','Pelvis','Mark.Mouth','TailContact',
    ...Array.from({length:5},(_,i)=>'Tail.0'+(i+1))];
  for(const side of sides)for(const joint of ['Ear','Scapula','ForeUpper','ForeLower','ForePaw','ToeContact','HindUpper','HindLower','HindPaw'])
    names.push(joint+'.'+side);
  const landmarks=names.map(name=>node(name));
  const v=K.V(), samples=[], count=Math.ceil(duration*24);
  const capture=new Set(Array.from({length:8},(_,i)=>Math.round((count-1)*i/7)));
  const renderer=K.renderer, render=renderer.render.bind(renderer);
  // The diagnostic camera observes the same solve. The active input camera,
  // contact projections and keyboard coordinates stay in the desktop frame.
  function observer(degrees){
    const camera=K.camera.clone(), angle=degrees*Math.PI/180;
    const pivot=K.V(.20,.94,-.98);
    camera.clearViewOffset();
    camera.fov=20;
    camera.position.copy(pivot).add(K.V(11.7*Math.sin(angle),3.5,11.7*Math.cos(angle)));
    camera.lookAt(pivot);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return camera;
  }
  const views=[K.camera,observer(78),observer(151)].map(camera=>{
    const sheet=document.createElement('canvas');
    sheet.width=1920;sheet.height=245;
    return {camera,sheet,ctx:sheet.getContext('2d')};
  });
  renderer.render=()=>{};
  const tongue=node('Wash tongue'), paw=node('Foreleg.L');
  function lickingGap(){
    if(!tongue?.visible || !window.posedVertices)return null;
    // Measure from the free end of the actual tongue to the upper
    // surface of the toes. The contact marker lies under the sole.
    const attr=tongue.geometry.attributes.position;
    let end=0;
    for(let i=1;i<attr.count;i++)if(attr.getZ(i)>attr.getZ(end))end=i;
    const tip=tongue.localToWorld(K.V().fromBufferAttribute(attr,end));
    const verts=window.posedVertices(paw.name), indices=paw.geometry.index.array;
    const triangle=new THREE.Triangle();
    let gap=Infinity;
    for(let i=0;i<indices.length;i+=3){
      triangle.set(verts[indices[i]],verts[indices[i+1]],verts[indices[i+2]]);
      gap=Math.min(gap,triangle.closestPointToPoint(tip,v).distanceToSquared(tip));
    }
    return Math.sqrt(gap);
  }
  let cell=0;
  try {
    for(let i=0;i<count;i++){
      window.advancePreview();
      const points=landmarks.map(bone=>bone.getWorldPosition(v).toArray().map(n=>+n.toFixed(5)));
      const rotations=['Head','Neck','Chest','Ear.L','Ear.R','ForePaw.L','ForePaw.R','HindPaw.L','HindPaw.R'].map(name=>node(name).quaternion.toArray());
      const eye=node('Eye.L'), blink=eye.morphTargetInfluences[eye.morphTargetDictionary.Blink];
      const prop=K.scene.getObjectByName('mealProp');
      const bowl=prop?.visible?prop.getWorldPosition(v).toArray():null;
      const key=K.keyboard.resolve('Space');
      const space=key?.down?K.keyboard.keyTop(key,v).toArray():null;
      const contacts=window.probeContacts?.();
      if(contacts)contacts.push(...window.probeTailContacts());
      samples.push({points,rotations,blink,bowl,space,contacts,lickGap:lickingGap()});
      if(!capture.has(i))continue;
      // The outline uses nested renders. Keep those enabled for the captured draw.
      renderer.render=render;
      for(const {camera,ctx} of views){
        render(K.scene,camera);
        ctx.fillStyle='#eee9e0';ctx.fillRect(cell*240,0,240,245);
        ctx.drawImage(renderer.domElement,cell*240,0,240,245);
        ctx.fillStyle='#333';ctx.font='13px monospace';
        ctx.fillText(((i+1)/24).toFixed(2)+' s',cell*240+6,18);
      }
      renderer.render=()=>{};
      cell++;
    }
  }finally{renderer.render=render;}
  return {names,samples,images:views.map(({sheet})=>sheet.toDataURL('image/png').split(',')[1])};
}

async function main(){
  const output=path.resolve(process.argv[2]), requested=process.argv.slice(3);
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:1200,height:854}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(clock);
    const url=pathToFileURL(path.join(web,'settings.html')).href;
    const picker=page.locator('#preview-motion');
    await page.goto(url);
    const options=await picker.evaluate(s=>Array.from(s.options).filter(o=>!o.hidden).map(o=>[o.value,o.label]));
    if(!options.length)throw Error('Empty motion picker');
    for(const [order,[id,label]] of options.entries()){
      if(requested.length&&!requested.includes(id))continue;
      if(!durations[id])throw Error('Set observation time for '+id);
      await page.goto(url);
      const frame=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
      await frame.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure',null,{polling:50});
      await frame.evaluate(()=>{for(let i=0;i<8;i++)advancePreview();});
      if(id==='groom'||process.env.INKPAW_CONTACTS==='1')await frame.evaluate(require('./contact-probe.cjs'));
      // The settings picker disables listening while the local preference is
      // off. Use the same switch in this isolated preview before recording.
      if(id==='music')await page.evaluate(()=>applyPrefs({musicEnabled:true,musicPhones:true}));
      await page.locator('#more-actions').click();
      await picker.selectOption(id);
      await frame.waitForFunction(id=>window.auditAction===id,id,{polling:10});
      const {images,...series}=await frame.evaluate(record,durations[id]);
      fs.writeFileSync(path.join(output,id+'.png'),Buffer.from(images[0],'base64'));
      fs.writeFileSync(path.join(output,id+'-side.png'),Buffer.from(images[1],'base64'));
      fs.writeFileSync(path.join(output,id+'-rear.png'),Buffer.from(images[2],'base64'));
      fs.writeFileSync(path.join(output,id+'.json'),JSON.stringify({id,label,order,hz:24,...series}));
      if(errors.length)throw Error(id+': '+errors.join(', '));
      console.log(id,label,series.samples.length);
    }
  }finally{await browser.close();}
}
exports.clock=clock;
exports.durations=durations;
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
