// The control point belongs to the skeleton. A bat only reads on screen if
// the skinned toes (or fingertips) reach the actual sphere before it rolls.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const installProbe=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

function play({id,toy,hz}){
  const root=K.cat.art.mesh;
  const head=root.getObjectByName('Head');
  const skull=root.getObjectByName(id==='deepseekChan'?'Face':'Head Mesh').skeleton;
  const bind=skull.boneInverses[skull.bones.indexOf(head)];
  const center=K.V(),scale=K.V(),direction=K.V(),basis=new THREE.Matrix4();
  const check=(ok,message)=>{if(!ok)throw Error([id,toy,hz,message].join(' '));};
  let hits=0,worstGap=0,firstYaw,lastYaw,pitch,firstX,lastX,end;
  const looseEnd=K.V();
  cat.reset();cat.step(.75);
  check(K.requestCare(toy),'unavailable');
  for(let i=0;i<Math.ceil(hz*4.4);i++){
    cat.step(1/hz,hz);
    if(!K.shopItems.gaze)continue;
    const item=K.scene.getObjectByName('shop-'+toy),orb=item.children[0];
    if(id==='deepseekChan' && i%Math.ceil(hz/30)===0){
      const {hits}=probeSeatedHands();
      check(!hits.length,'supporting arm at '+i+' '+hits.join(', '));
    }
    orb.getWorldPosition(center);
    const radius=(toy==='yarn'?.42:.40)*orb.getWorldScale(scale).x;
    check(Math.abs(center.y-radius-K.keyboard.group.position.y)<.001,'off the desk');
    firstX??=center.x;
    if(K.shopItems.catchCount!==hits){
      hits++;
      check(K.shopItems.catchCount===hits && lastX===center.x,'early roll');
      const gap=probeBallGap(center,radius);
      check(Math.abs(gap)<.012,'missed bat '+hits+' by '+gap);
      worstGap=Math.max(worstGap,Math.abs(gap));
      orb.traverse(m=>{if(m.material)check(m.material.depthWrite,'back shows through');});
      if(toy==='yarn'){
        const cord=item.getObjectByName('Free yarn'),pos=cord.geometry.attributes.position;
        cord.localToWorld(looseEnd.fromBufferAttribute(pos,pos.count-1));
        end??=looseEnd.clone();
        check(end.distanceTo(looseEnd)<.001,'dragged the loose end');
      }
    }
    lastX=center.x;
    if(i===Math.round(.50*hz) || i===Math.round(3.92*hz)){
      head.updateWorldMatrix(true,false);
      direction.set(0,0,1).transformDirection(basis.multiplyMatrices(head.matrixWorld,bind));
      lastYaw=Math.atan2(direction.x,direction.z);
      firstYaw??=lastYaw;pitch=direction.y;
    }
  }
  check(hits===3 && lastX-firstX>.6 && !K.shopItems.playing,'incomplete play');
  check(lastYaw-firstYaw>.15 && pitch<-.1,'lost the rolling ball');
  return {id,toy,hz,worstGap,pan:lastYaw-firstYaw,pitch};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      let seed=442;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const pets=process.argv.includes('--all')?await page.evaluate(()=>Object.keys(CatProfiles.names)):
      ['inkpaw','spaniel','deepseekChan'];
    const stats=[];
    for(const id of pets){
      await page.evaluate(async coat=>{
        cat.freeze();
        cat.options({coat,persist:false,festival:false,sleepAfter:120,tune:{nightOn:false}});
        await K.cat.art.pending;
        if(K.cat.art.id!==coat || K.cat.art.error)throw Error('Failed to select '+coat);
        K.renderer.render=()=>{};
      },id);
      await page.evaluate(installProbe);
      for(const toy of id==='spaniel'?['tennisBall','yarn']:['yarn']){
        for(const hz of [24,60,120])stats.push(await page.evaluate(play,{id,toy,hz}));
      }
    }
    assert.deepEqual(errors,[]);
    console.log(pets.length+' characters, '+stats.length*3+' bats, largest gap',
      Math.max(...stats.map(r=>r.worstGap)).toFixed(4));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
