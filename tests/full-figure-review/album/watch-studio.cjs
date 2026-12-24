// Capture the real settings player's poses. Its clock, picker and input
// scheduler drive the model once. A second simulation never drives the sides.
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('../../chromium-file-scene.cjs');
const {clock,durations}=require('../action-audit.cjs');
const fps=24;
const order='inkpaw black white orange tuxedo grey calico golden shaded silver lihua linuBrown linuGold ragdoll maine siamese devon spaniel deepseekChan'.split(' ');
const groups={
  '休息与进食':'resting sleeping sidelying wake board stretch drink snack',
  '敲键与用鼠标':'typing space drag curious friendtyping nudge save clipboard oops smash',
  '神态与动作':'sitting turnaround inkpawListen inkpawLift inkpawLook inkpawTail ear tail look tilt yawn groom slowBlink squint',
  '陪伴与互动':'pet knead swat play push music bubble annoy nag'
};
const actions=Object.values(groups).join(' ').split(' ');
assert.deepEqual(actions.slice().sort(),Object.keys(durations).sort());
const highlights={
  inkpaw:actions.join(' '),ragdoll:'sleeping stretch space groom drink sidelying typing music',
  maine:'resting board stretch turnaround space typing wake groom music',devon:'stretch groom space',
  spaniel:'play snack groom space',deepseekChan:'drink typing music space',
  black:'inkpawListen',white:'groom',orange:'snack',tuxedo:'drag',grey:'yawn',calico:'play',
  golden:'wake',shaded:'sidelying',silver:'board',lihua:'stretch',linuBrown:'inkpawLook',
  linuGold:'inkpawLift',siamese:'music'
};

// Keep the whole action on screen, including the push recovery and music
// fade. Request the return before preview-pane.js hands off to its idle timer.
const seconds={...durations,typing:5.375,push:12.875,drag:2.08,annoy:6.875,friendtyping:1.5,pet:1.75,
  knead:5.75,smash:1.92,play:4.5,ear:.625,tail:1.25,turnaround:8.25,space:1.17,wake:5.75,
  yawn:3,save:2.375,clipboard:2.375,music:7.92};
function plan(id,labels,featured){
  let frames=0;
  const keys=featured?highlights[id].split(' '):actions;
  assert.equal(new Set(keys).size,keys.length,'Duplicate action in '+id);
  const shots=keys.map(action=>{
    assert(labels[action]&&seconds[action]>0,'Missing label or duration for '+id+'/'+action);
    const lead=8,start=frames,release=lead+Math.round(seconds[action]*fps);
    const settle=['sleeping','board','resting','sidelying','nag'].includes(action)?48:
      ['smash','turnaround','music','annoy','push'].includes(action)?34:22;
    const count=release+settle;
    frames+=count;
    return {action,label:labels[action],lead,release,start,count};
  });
  return {frames,shots};
}

async function catalog(page,web){
  await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
  const labels={};
  for(const coat of ['inkpaw','spaniel','deepseekChan']){
    labels[coat]=await page.evaluate(coat=>{
      applyPrefs({coat,language:'zh',musicEnabled:true});
      const options=Array.from(document.querySelector('#preview-motion').options).filter(o=>!o.hidden);
      return Object.fromEntries(options.map(o=>[['chew','krill'].includes(o.value)?'snack':o.value,o.label]));
    },coat);
    assert.deepEqual(Object.keys(labels[coat]).sort(),actions.slice().sort(),coat+' action picker changed');
  }
  const names=await page.evaluate(()=>CatProfiles.names);
  assert.deepEqual(Object.keys(names).sort(),order.slice().sort(),'Character catalog changed');
  return {names,labels};
}

async function studio({id,size}){
  const renderer=K.renderer,desk=K.camera;
  renderer.setPixelRatio(size/innerWidth);
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.setClearColor('#f4eee3',1);
  if(innerWidth!==innerHeight||renderer.domElement.width!==size||renderer.domElement.height!==size)
    throw Error('Unexpected playback viewport');
  const render=renderer.render.bind(renderer);
  let draws=0;
  renderer.render=()=>{draws++;};
  const send=(kind,value)=>window.dispatchEvent(new MessageEvent('message',
    {source:parent,origin:'null',data:{channel:'inkpaw.desk-preview.v1',kind,value}}));
  const phones=id==='deepseekChan'?'lagoon':id==='maine'?'phonesVinyl':'phonesRetro';
  send('look',{language:'zh',coat:id,eye:'auto',
    privacy:true,musicPhones:true,musicEnabled:true,musicHeadphones:phones,musicDisplay:'notes',collar:'none',
    wardrobe:'none',wardrobeOwned:[phones],sound:false,festival:false,cup:true,tune:{nightOn:false}});
  await K.cat.art.pending;
  const actor=K.cat.art.mesh;
  if(K.cat.art.id!==id||K.cat.art.error||!actor)throw Error('Unavailable '+id+' '+K.cat.art.error);
  send('demo','sitting');
  for(let i=0;i<26;i++)advancePreview();

  // A fixed field includes the brush behind a drinking cat. No recentering
  // on the head, projected bounding box or lying amount at any point.
  function observer(angle){
    const radians=angle*Math.PI/180,side=angle!==180;
    const distance=side?18.6:15.4;
    const center=side?K.V(.2,.96,-.68):K.V(.32,1.03,-.1);
    const cam=desk.clone();
    cam.clearViewOffset();
    cam.aspect=1;
    cam.fov=side?16.4:17.2;
    cam.position.copy(center).add(K.V(distance*Math.sin(radians),side?3.38:3.31,distance*Math.cos(radians)));
    cam.lookAt(center);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
    return cam;
  }
  const cameras=[desk,observer(-90),observer(90),observer(180)];
  const view=desk.matrixWorld.clone(),projection=desk.projectionMatrix.clone();
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=size*2;
  const ctx=sheet.getContext('2d',{alpha:false});
  window.captureFrames=({shot,from,to})=>{
    if(!from){
      // Reset between chapters only. Let the controller settle before
      // recording even the first frame of the lead-in.
      send('reset-demo');send('demo','sitting');
      for(let i=0;i<24;i++)advancePreview();
    }
    const action=shot.action;
    const food=id==='spaniel'?'chew':id==='deepseekChan'?'krill':'snack';
    const request=action==='snack'?food:action==='play'?{action:'play',id:id==='spaniel'?'tennisBall':'yarn'}:action;
    const images=[];
    for(let i=from;i<to;i++){
      if(i===shot.lead)send('demo',request);
      // Use releaseDemo and the normal rise queue, including for sleep.
      if(i===shot.release)send('demo','sitting');
      draws=0;
      advancePreview();
      K.scene.updateMatrixWorld(true);
      if(!draws||K.cat.art.mesh!==actor||K.cat.art.id!==id)throw Error(id+'/'+action+' stopped at '+i);
      if(!desk.matrixWorld.equals(view)||!desk.projectionMatrix.equals(projection))
        throw Error('Desktop camera moved during '+action);
      // The outline uses nested passes. Suppress only the scheduled
      // preview draw, never these passes that are part of the actual look.
      const scheduled=renderer.render;
      renderer.render=render;
      try{
        for(const [j,camera]of cameras.entries()){
          drawObserver(camera,render);
          ctx.drawImage(renderer.domElement,(j%2)*size,(j>>1)*size);
        }
      }finally{renderer.render=scheduled;}
      images.push(sheet.toDataURL('image/png').split(',')[1]);
    }
    return images;
  };
}

async function open({fixture,web,size}){
  const args=process.platform==='darwin'?['--use-angle=metal','--ignore-gpu-blocklist']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args});
  try{
    const page=await browser.newPage({locale:'zh-CN',reducedMotion:'no-preference',viewport:{width:1240,height:920}});
    await page.context().setOffline(true);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
    const verify=()=>{if(errors.length)throw Error(errors.join('\n'));};
    await page.addInitScript(clock);
    await page.addInitScript({path:path.join(__dirname,'observer.js')});
    const data=await catalog(page,web);
    verify();
    async function load(id){
      // Start every character from the same preview clock, independent of
      // which films were already on disk when a batch was resumed.
      await page.goto(pathToFileURL(fixture).href);
      const frame=await(await page.locator('iframe').elementHandle()).contentFrame();
      await frame.waitForFunction(()=>typeof K!=='undefined'&&K.cat?.art&&typeof advancePreview==='function',
        null,{polling:50,timeout:15000});
      await frame.evaluate(studio,{id,size});
      verify();
      return async (shot,from,to)=>{
        const images=await frame.evaluate(args=>captureFrames(args),{shot,from,to});
        verify();
        return images;
      };
    }
    return {...data,browser,load};
  }catch(e){await browser.close();throw e;}
}

module.exports={open,plan,fps,groups,order};
