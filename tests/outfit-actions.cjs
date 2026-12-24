// Drive the real settings-preview clock through the complete action picker
// with a garment installed. Contact geometry has separate, higher-resolution
// checks in fitted-outfits.cjs and blue-3d/outfits.cjs.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const {clock,durations}=require('./full-figure-review/action-audit.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
async function checkWardrobe({coat,style,durations}){
  const {cat:{art},renderer,scene,camera}=K,blue=coat==='deepseekChan';
  const send=(kind,value)=>dispatchEvent(new MessageEvent('message',{
    source:parent,origin:'null',data:{channel:'inkpaw.desk-preview.v1',kind,value}}));
  const id=style+'+'+coat;
  send('reset-demo');
  send('look',{coat,wardrobe:style,wardrobeOwned:[style],musicEnabled:true,musicPhones:true,privacy:true,
    cup:true,collar:'red',festival:false,sound:false,tune:{nightOn:false}});
  await art.pending;
  for(let i=0;i<21;i++)advancePreview();
  const solid=art.mesh,garment=scene.getObjectByName(blue?'Blue '+style+' • Bodice':'InkPaw '+style);
  if(art.id!==coat || !garment?.isSkinnedMesh)throw Error('missing '+id);
  const skeleton=garment.skeleton,position=garment.geometry.attributes.position;
  const render=renderer.render;
  let sampled=0,draws=0;
  const v=K.V();
  renderer.render=function(world,lens){
    if(world!==scene)return render.call(renderer,world,lens);
    scene.updateMatrixWorld(true);
  };
  try{
    for(const [action,seconds] of Object.entries(durations)){
      send('reset-demo');
      for(let i=0;i<6;i++)advancePreview();
      const request=action==='snack'?(blue?'krill':coat==='spaniel'?'chew':'snack'):
        action==='play'?{action,id:coat==='spaniel'?'tennisBall':'yarn'}:action;
      send('demo',request);
      if(window.auditAction!==(request.action||request))throw Error('missing demo '+action);
      const frames=Math.round(seconds*24);
      for(let i=0;i<frames;i++){
        advancePreview();sampled++;
        const fail=why=>{throw Error([id,action,i,why].join(' '));};
        if(art.mesh!==solid || garment.skeleton!==skeleton || !garment.visible ||
           K.cat.outfit.slots.torso?.id!==style || !art.hitMeshes.includes(garment))fail('lost fitted garment');
        if(blue && solid.getObjectByName('Skirt').visible)fail('maid skirt underneath replacement');
        if(style==='raincoat' && K.cat.outfit.slots.neck)fail('neck conflict');
        if(i===Math.floor(frames*.56)){
          render.call(renderer,scene,camera);draws++;
          if(renderer.getContext().getError()!==0)fail('render error');
        }
        for(let j=i%5;j<position.count;j+=Math.ceil(position.count/7)){
          garment.boneTransform(j,v).applyMatrix4(garment.matrixWorld);
          if(!Number.isFinite(v.lengthSq()) || v.lengthSq()>25)fail('invalid skin position');
        }
      }
    }
  }finally{renderer.render=render;}
  return {draws,sampled};
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1200,height:854}});
    page.on('pageerror',e=>errors.push(e.stack));
    await page.addInitScript(clock);
    await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
    const frame=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh,null,{polling:50});
    const roster=process.argv.includes('--all')?await frame.evaluate(()=>Object.keys(CatProfiles.names)):
      ['inkpaw','ragdoll','maine','devon','spaniel','deepseekChan'];
    let count=0,total=0;
    for(const coat of roster)for(const style of ['sweater','raincoat']){
      const {draws,sampled}=await frame.evaluate(checkWardrobe,{coat,style,durations});
      assert.equal(draws,41);assert.deepEqual(errors,[]);
      count+=draws;total+=sampled;
      console.log(coat,style,draws,'actions',sampled,'frames');
    }
    console.log('PASS',count,'dressed actions,',total,'frames.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
