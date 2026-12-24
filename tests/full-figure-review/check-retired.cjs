// Test-only garbage collection in an isolated Chromium page. A WebGL disposal
// event alone does not mean the old graph or decoded image was released.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../../companion/web');

async function setup(){
  cat.freeze();
  const shop=K.life.shop(),styles=[...shop.headphones,...shop.editions].map(x=>x.id);
  const order=Object.keys(CatProfiles.names).filter(k=>k!=='inkpaw').concat('inkpaw');
  const {art}=K.cat;
  cat.options({coat:'inkpaw',persist:false,festival:false,wardrobe:'none',
      wardrobeOwned:['sweater','raincoat',...styles],deskGlyphs:[],musicEnabled:true,musicPhones:true,
      sleepAfter:0,tune:{nightOn:false,breakAfter:0}});
  await art.pending;cat.reset();
  Object.assign(cat.state,{nextChatter:Infinity,nextAct:Infinity,nextTwitch:Infinity,nextBlink:Infinity});
  let turn=0;
  const refs=[];
  const frame=()=>{cat.step(.8,18);K.renderer.render(K.scene,K.camera)};
  const keep=(key,item)=>{
    if(!item)throw Error('Missing live '+key);
    refs.push([key,new WeakRef(item)]);
  };
  function watch(){
    const face=art.mesh.getObjectByName(art.id==='deepseekChan'?'Face':'Head Mesh');
    keep('figure',art.mesh);keep('geometry',face.geometry);keep('material',face.material);
    keep('skeleton',face.skeleton);keep('texture',face.material.map);keep('atlas',face.material.map.image);
    if(turn){
      keep('phones',K.scene.getObjectByName('musicHeadphones'));
      keep('type case',K.shopItems.press);
      const wearing=art.id==='deepseekChan'?art.hitMeshes.find(m=>m.visible&&m.userData.outfit)
        :K.shopItems.outfitAnchor.getObjectByName('InkPaw '+(turn%2?'sweater':'raincoat'));
      keep('outfit',wearing);
      keep('fabric',wearing.material.map||wearing.material.uniforms?.pattern.value);
      keep('fabric canvas',(wearing.material.map||wearing.material.uniforms?.pattern.value).image);
    }
  }
  frame();cat.setMusic({playing:true});cat.setAgent({state:'thinking'});
  window.retirementSweep=async()=>{
    refs.length=0;
    for(const id of order){
      watch();turn++;
      cat.options({coat:id,wardrobe:turn%2?'sweater':'raincoat',musicHeadphones:styles[turn%styles.length],
                   deskGlyphs:[['清'],['清','欢'],['清','欢','福']][turn%3]});
      await art.pending;
      if(art.id!==id||art.error||!art.mesh)throw Error('Model did not load');
      frame();
    }
    return {turn,watched:refs.length};
  };
  window.survivors=()=>{
    const remaining={};
    for(const [k,ref] of refs)if(ref.deref())remaining[k]=(remaining[k]||0)+1;
    return remaining;
  };
  return [order.length,styles.length];
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:240,height:245},offline:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    // Return a boolean, otherwise Playwright itself roots the first rig
    // through its JSHandle and makes an otherwise collectible graph live.
    await p.waitForFunction(()=>!!(window.cat?.step && K.cat.art.mesh));
    assert.deepEqual(await p.evaluate(setup),[19,12]);
    const inspector=await p.context().newCDPSession(p);
    for(let i=1;i<=3;i++){
      const round=await p.evaluate(()=>retirementSweep());
      assert.equal(round.turn,19*i);
      // End the job holding the last dereferenced objects before forcing GC.
      await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
      await inspector.send('HeapProfiler.collectGarbage');
      await inspector.send('HeapProfiler.collectGarbage');
      const retained=await p.evaluate(()=>survivors());
      console.log('Round',i,'observed',round.watched,'old objects, remaining:',retained);
      assert.deepEqual(retained,{});
      assert.deepEqual(errors,[]);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
