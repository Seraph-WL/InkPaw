// Compare the rendered GLB at the same stages of two descents, including
// its silhouette, colour, eye tint and skinned contacts with the desk.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||process.env.PET_WEB||path.resolve(__dirname,'../companion/web');

async function checkRest({id,next}){
  const check=(ok,message)=>{if(!ok)throw Error(id+' '+message);};
  cat.reset();
  cat.options({coat:id,eye:'auto',wardrobe:'none',festival:false,collar:'none',
    persist:false,cup:false,sleepAfter:300,tune:{nightOn:false}});
  const art=K.cat.art;
  await art.pending;
  const figure=art.mesh;
  check(!art.error && art.id===id && figure?.name==='InkPawFullFigure','missing GLB');
  const node=name=>figure.getObjectByName(name);
  const blue=id==='deepseekChan',feline=K.cat.species==='cat';
  const head=node(blue?'Face':'Head Mesh'),eyes=node('Mark.Eyes');
  const sides=['L','R'];
  const irises=sides.map(side=>node('Iris.'+side));
  check(head?.isSkinnedMesh && art.hitMeshes.includes(head),'head skin');
  const draw=K.renderer.render;
  K.renderer.render=()=>{};

  function photograph(parts=art.hitMeshes){
    const previous=K.camera.layers.mask,visible=parts.filter(mesh=>mesh.visible);
    const masks=visible.map(mesh=>mesh.layers.mask);
    try{
      for(const mesh of visible)mesh.layers.enable(6);
      K.camera.layers.set(6);
      draw.call(K.renderer,K.scene,K.camera);
      const gl=K.renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }finally{
      K.camera.layers.mask=previous;
      visible.forEach((mesh,i)=>{mesh.layers.mask=masks[i];});
    }
  }
  function compare(a,b){
    let both=0,union=0,error=0;
    for(let i=0;i<a.length;i+=4){
      const one=a[i+3]>127,two=b[i+3]>127;
      if(one||two)union++;
      if(one&&two){
        both++;
        for(let c=0;c<3;c++)error+=Math.abs(a[i+c]-b[i+c]);
      }
    }
    return {overlap:both/union,error:error/(3*both),pixels:both};
  }
  const screen=v=>{
    v.project(K.camera);
    return new THREE.Vector2(v.x*innerWidth*.5,v.y*innerHeight*.5);
  };
  const transitionFrames=100,settle=.4;
  function track(descend){
    const heights=new Set();
    let middle=null;
    for(let i=0;i<transitionFrames;i++){
      cat.step(1/60);
      heights.add(Math.round(screen(eyes.getWorldPosition(K.V())).y*2));
      check(art.mesh===figure && head.visible,'lost the skin during transition');
      if(descend && !middle && K.cat.lying.amount>=.48){
        check(K.cat.lying.amount<.57,'skipped half crouch');
        middle=photograph();
      }
    }
    return {steps:heights.size,middle};
  }
  function descent(){
    cat.test('resting');
    const movement=track(true);
    cat.step(settle);
    check(movement.middle && K.cat.lying.amount>.98 && !cat.state.asleep,'settle while alert');
    check(art.hitRegion({object:head})==='pet','unreachable head');
    return {...movement,image:photograph()};
  }
  function pad(side){
    const skin=node(blue?'Hand.'+side+' Mesh':'Foreleg.'+side);
    check(skin?.isSkinnedMesh && skin.visible,'missing contact mesh '+side);
    const toe=node('ToeContact.'+side).getWorldPosition(K.V());
    const finish=screen(toe.clone()),point=K.V();
    let distance=Infinity,lowest=Infinity;
    for(let i=0;i<skin.geometry.attributes.position.count;i++){
      skin.boneTransform(i,point).applyMatrix4(skin.matrixWorld);
      lowest=Math.min(lowest,point.y-K.keyboard.surfaceAt(point.x,point.z));
      distance=Math.min(distance,screen(point).distanceTo(finish));
    }
    check(eyes.getWorldPosition(point).y>toe.y,'head below hands');
    return {distance,lowest,gap:toe.y-K.keyboard.surfaceAt(toe.x,toe.z)};
  }
  try{
    // Compare the same alert expression. Blinks and idle actions have their
    // own timing and may otherwise land on either capture.
    cat.state.nextBlink=cat.state.nextAct=cat.state.nextTwitch=Infinity;
    cat.step(.7);
    const tailPhase=cat.state.tailPhase;
    const first=descent();
    const contacts=sides.map(pad);
    // The whale girl rests one hand on the other. Only the lower one
    // reaches the table, while cats and the spaniel plant both paws.
    const support=blue?Math.min(...contacts.map(p=>Math.abs(p.gap))):Math.max(...contacts.map(p=>Math.abs(p.gap)));
    check(support<.09 && contacts.every(p=>p.distance<6),'pad placement '+JSON.stringify(contacts));
    check(contacts.every(p=>p.lowest>-.06) && contacts.some(p=>p.lowest<.06),'desk clearance '+JSON.stringify(contacts));
    if(blue)check(Math.abs(contacts[0].gap-contacts[1].gap)<.14,'stack hands');
    const whiskers=()=>sides.map(side=>node('Whiskers.'+side));
    if(feline)check(whiskers().every(part=>part?.visible),'missing whiskers');
    cat.options({eye:'blue'});
    await art.pending;
    if(feline)check(whiskers().every(part=>part.visible),'iris tint hid whiskers');
    const blueEyes=photograph(irises);
    cat.options({eye:'gold'});
    await art.pending;
    const tint=compare(blueEyes,photograph(irises));
    check(tint.pixels>10 && tint.error>3,'tint resting eyes '+JSON.stringify(tint));
    if(feline)check(whiskers().every(part=>part.visible),'whiskers lost during eye recolor');
    cat.options({eye:'auto'});await art.pending;
    cat.key('KeyA',true);cat.key('KeyA',false);
    const wake=track(false);
    check(K.cat.lying.amount<.01,'wake did not raise the rig');
    // Synchronise the two samples to the same breath and tail phase.
    // The continuous tail motion is measured separately in sleeping-tail.
    const period=2*Math.PI/(2.1*Math.sqrt(K.cat.coat.brush?.rate||1));
    cat.step(2*period-2*transitionFrames/60-settle);
    cat.state.tailPhase=tailPhase;
    const second=descent();
    const half=compare(first.middle,second.middle),rest=compare(first.image,second.image);
    check(Math.min(first.steps,wake.steps,second.steps)>=8,'continuous rest and wake');
    check(rest.overlap>.96 && rest.error<6 && rest.pixels>2000,'rest render '+JSON.stringify(rest));
    check(half.overlap>.90 && half.error<17 && half.pixels>2000,'half crouch '+JSON.stringify(half));
    // Interrupt another descent, then change coats while the body rises.
    cat.test('sitting');cat.step(2.3);
    cat.test('board');cat.step(.94);
    check(K.cat.lying.amount>.01 && K.cat.lying.amount<.95,'missing interrupted crouch');
    cat.key('Space',true);cat.key('Space',false);cat.step(.08);
    cat.options({coat:next});await art.pending;cat.step(.2);
    check(!art.error && art.id===next && art.mesh!==figure && !figure.parent &&
      !K.scene.getObjectById(figure.id),'stale rig after switching to '+next);
    return {overlap:+rest.overlap.toFixed(3),color:+rest.error.toFixed(2),half:+half.error.toFixed(2),
      pixels:rest.pixels,paw:+Math.max(...contacts.map(p=>p.distance)).toFixed(2),down:first.steps,wake:wake.steps};
  }finally{K.renderer.render=draw;}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:328,height:334}}),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const ids=await page.evaluate(()=>{cat.freeze();return Object.keys(CatProfiles.names);});
    assert.equal(ids.length,19);
    assert(ids.includes('spaniel') && ids.includes('deepseekChan'));
    for(const [index,id] of ids.entries()){
      const next=ids[(index+1)%ids.length];
      console.log(id,JSON.stringify(await page.evaluate(checkRest,{id,next})));
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
