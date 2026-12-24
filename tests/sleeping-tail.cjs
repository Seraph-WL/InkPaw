// Track the same skinned tail vertices through three sleep poses. A sleeping
// swish must never press Space or interfere with a physical key hold.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

async function tailSleep(id){
  const check=(ok,why)=>{if(!ok)throw Error(id+' '+why);};
  cat.reset();
  cat.options({coat:id,sleepAfter:300,persist:false,cup:false,wardrobe:'none',festival:false,
    tune:{sprawlAfter:1,nightOn:false}});
  const art=K.cat.art;
  await art.pending;
  const root=art.mesh;
  check(art.id===id && !art.error && root?.name==='InkPawFullFigure','missing GLB');
  const node=name=>root.getObjectByName(name);
  const stalk=node('Tail'),tip=id==='deepseekChan'?node('Fluke Mesh'):stalk;
  check(stalk?.isSkinnedMesh && tip?.isSkinnedMesh,'missing tail skin');
  const space=K.keyboard.resolve('Space');
  const released=()=>!space.down && !cat.inspect().tailKey && cat.inspect().tailReach<.001;
  const strike=()=>{
    const rng=Math.random;
    try{
      Math.random=()=>.15; // choose the tail pat
      cat.test('nudge');cat.step(.46);
    }finally{Math.random=rng;}
  };
  cat.step(.75);
  strike();
  const impact=K.V();
  art.tailImpact(impact);
  const error=impact.distanceTo(K.keyboard.keyTop(space,K.V()));
  check(space.down && error<.015,'tail nudge missed Space '+error);
  cat.step(2);
  check(released(),'tail did not release its own nudge');
  cat.key('Space',true);
  strike();cat.step(1);
  check(space.down,'nudge stole a held key');
  cat.key('Space',false);cat.step(1.3);
  check(released(),'key did not release');
  strike();
  cat.key('Space',true);cat.step(.85);
  check(space.down,'physical hold lost the nudge');
  cat.key('Space',false);cat.step(1.5);
  check(released(),'nudge takeover did not end');

  // Keep the nearest vertex fixed for the whole nap, even as the tail
  // rotates. Re-selecting the nearest point would manufacture a swish.
  function nearest(mesh,anchor){
    const point=K.V(),pin=node(anchor).getWorldPosition(K.V());
    const vertex=i=>mesh.boneTransform(i,point).applyMatrix4(mesh.matrixWorld);
    let best=Infinity,index=-1;
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      const distance=vertex(i).distanceToSquared(pin);
      if(distance<best){best=distance;index=i;}
    }
    // The first tail joint is buried in the haunch. Only the contact
    // marker lies directly on the visible skin.
    const tolerance=anchor==='TailContact'?.015:.4;
    check(index>=0 && best<tolerance*tolerance,'skin detached from '+anchor);
    return ()=>vertex(index).project(K.camera);
  }
  cat.reset();
  cat.options({sleepAfter:10});
  cat.step(14);
  K.scene.updateMatrixWorld(true);
  const free=nearest(tip,'TailContact'),planted=nearest(stalk,'Tail.01');
  function measure(name,location,side){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(let i=0;i<32;i++){
      cat.step(.25);
      K.scene.updateMatrixWorld(true);
      check(cat.state.asleep && cat.state.lieAt===location && K.cat.lying.amount>.96,
        name+' lost support');
      check(side?art.rolling>.98:art.rolling<.02,name+' roll '+art.rolling);
      check(art.mesh===root && stalk.visible && tip.visible,name+' changed skin');
      check(released(),name+' pressed Space');
      const relative=free().sub(planted());
      x0=Math.min(x0,relative.x);x1=Math.max(x1,relative.x);
      y0=Math.min(y0,relative.y);y1=Math.max(y1,relative.y);
    }
    const pixels=Math.hypot((x1-x0)*innerWidth/2,(y1-y0)*innerHeight/2);
    check(pixels>2,name+' tail motion '+pixels+'px');
    return +pixels.toFixed(2);
  }
  const chestDown=measure('chest-down','desk',false);
  cat.step(13);
  const sideNap=measure('side','desk',true);
  cat.step(36);
  check(cat.state.lieAt==='board' && cat.state.asleep && art.rolling<.02,'move onto the keyboard');
  cat.step(23);
  const onKeys=measure('on keys','board',false);
  cat.mouseMove(42,15);cat.step(3);
  check(!cat.state.asleep && K.cat.lying.amount<.05 && art.rolling<.02 && released(),'mouse-only wake');
  return {chestDown,sideNap,onKeys};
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
    const all=await page.evaluate(()=>{
      cat.freeze();
      K.renderer.render=()=>{};
      return Object.keys(CatProfiles.names);
    });
    assert.equal(all.length,19);
    assert(all.includes('spaniel') && all.includes('deepseekChan'));
    const ids=process.env.TAIL_COATS?.split(',')||all;
    for(const id of ids){
      assert(all.includes(id),'unknown coat '+id);
      console.log(id,JSON.stringify(await page.evaluate(tailSleep,id)));
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
