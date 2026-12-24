// Verify the rendered desk item and the actual skinned fingers together.
// A second cup with the same paint should fail just like a missing cup.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../chromium-file-scene.cjs');
const probe=require('../full-figure-review/contact-probe.cjs');

async function exercise(){
  const cup=K.cup,group=cup.group,actor=K.cat.art.mesh;
  const world=name=>actor.getObjectByName(name).getWorldPosition(K.V());
  const check=(ok,reason)=>{if(!ok)throw Error(label+' '+reason);};
  const styles=Object.keys(DeskObjects.cups);
  const inverse=new THREE.Matrix4(),v=K.V();
  let label='',frames=0,sips=0,worstGrip=0,worstLip=0;
  const layouts=['61','68','84','87','98','104','108'];
  function reset(style,show=true,layout='108'){
    cat.releaseInputs();cat.reset();
    cat.options({deskKit:{layout,cupStyle:style},cup:show});
    cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=Infinity;
    cat.step(.85);
  }
  function gap(points,r,h){
    let closest=Infinity;
    for(const p of points){
      v.copy(p).applyMatrix4(inverse);
      const wall=r*(.77+.23*v.y/h);
      closest=Math.min(closest,Math.max(-v.y,v.y-h,Math.hypot(v.x,v.z)-wall));
    }
    return closest;
  }
  for(const style of styles){
    reset(style);
    const model=cup.model,body=cup.hitMeshes[0],at=group.position.clone();
    const coaster=model.getObjectByName('Coaster');
    const straw=style==='soda'?[-.099,.407,-.044]:['lagoon','fizz'].includes(style)?[.159,.418,0]:null;
    const liquid=model.getObjectByName('Water');
    const radius=style==='rover'?.124:cup.radius,height=group.userData.top;
    label=style;
    check(model.name==='drink-'+style && group.visible,'desk kit');
    if(style==='rover'){
      group.updateWorldMatrix(true,true);
      const heightAt=z=>{
        const ray=new THREE.Raycaster(group.localToWorld(K.V(0,.5,z)),K.V(0,-1,0));
        return group.worldToLocal(ray.intersectObject(body)[0].point).y;
      };
      check(heightAt(.02)-heightAt(-.059)>.02,'sealed lid');
    }
    cat.test('drink');
    let left=1,count=0,taking=false,lifted=false,planted=false,held=false,last=at,settled;
    for(let i=1;i<=420;i++){
      cat.step(1/60,60);frames++;label=style+' frame '+i;
      K.scene.updateMatrixWorld(true);
      const pos=group.getWorldPosition(K.V());
      check(model===cup.model && body===cup.hitMeshes[0] && group.visible &&
        model.visible && cup.opacity===1 && body.material.opacity===1,'changed or faded cup');
      check(!K.scene.getObjectByName('Tumbler'),'substitute cup');
      check(pos.distanceTo(last)<.115 && pos.y>=at.y-.001,'jump or below desk');
      check(group.getWorldScale(v).distanceTo(K.V(1,1,1))<1e-5,'resized cup');
      if(coaster)check(coaster.getWorldPosition(v).distanceTo(at)<.001,'picked up the coaster');
      last=pos;
      const dish=K.scene.getObjectByName('mealProp');
      if(liquid && left===0 && !dish?.rotation.x){
        const level=liquid.matrix.elements[13];
        settled??=level;
        check(level<height-.03 && Math.abs(level-settled)<.0001,'refilled on the way down');
      }
      if(!cup.carried){
        check(!dish?.visible && group.parent===K.scene && pos.distanceTo(at)<.0001,'wrong return');
        if(held)check(planted,'released in mid-air');
        continue;
      }
      held=true;
      check(dish?.visible && dish.getObjectById(model.id)===model,'wrong serving');
      const raised=pos.distanceTo(at)>.002;
      if(raised)lifted=true;
      else if(lifted && left===0)planted=true;
      check(!planted || !raised,'second pickup');
      if(straw)check(Math.abs(dish.rotation.x)<1e-5,'straw cup tipped');
      if(liquid && Math.abs(dish.rotation.x)>.05){
        const a=liquid.localToWorld(K.V(0,0,-.09)),b=liquid.localToWorld(K.V(0,0,.09));
        check(Math.abs(a.y-b.y)<.0002,'sloping liquid');
      }
      const sip=dish.userData.remaining<left;
      if(sip){
        if(!taking){count++;sips++;}
        const rim=straw?group.localToWorld(v.fromArray(straw)):dish.getObjectByName('Rim').getWorldPosition(v);
        const lip=world('Mark.Mouth').distanceTo(rim);
        check(lip<.027,'lip gap '+lip);
        worstLip=Math.max(worstLip,lip);
      }
      left=dish.userData.remaining;taking=sip;
      // Check the actual palm and finger skin, including entry and release.
      if(i>25 && (i<124 || i>289 || sip)){
        const {hands,hits}=probeSeatedHands(true);
        check(!hits.length,hits);
        inverse.copy(group.matrixWorld).invert();
        const [support,lead]=hands.map(points=>gap(points,radius,height));
        check(Math.min(lead,support)>-.013,'fingers through wall '+[lead,support]);
        if(raised){
          const separation=pos.y>.40?Math.max(lead,support):lead;
          worstGrip=Math.max(worstGrip,separation);
          check(separation<.016,'lost grip '+[lead,support]);
        }
      }
    }
    check(count===3 && planted && !cup.carried && left===0,'incomplete sip sequence');
    check(model.parent===group && group.quaternion.angleTo(new THREE.Quaternion())<.0001,'cup left tilted');
    if(coaster)check(coaster.parent===model,'orphaned coaster');
    if(liquid)check(Math.abs(liquid.position.y-settled)<.0001,'level changed on release');
  }
  for(const layout of layouts){
    // Repeat a drink without resetting the scene. A refill during pickup
    // or a cup moving to its default location would be visible here.
    label='repeat '+layout;
    reset('classic',true,layout);
    const model=cup.model,liquid=model.getObjectByName('Water');
    group.position.x-=.18;
    const at=group.position.clone();
    check(K.keyboard.count===Number(layout),'layout');
    let last=liquid.position.y;
    for(let n=0;n<2;n++){
      cat.test('drink');cat.step(.8);
      check(cup.carried && model===cup.model && Math.abs(liquid.matrix.elements[13]-last)<.0001,'repeat pickup');
      cat.step(6.3);
      check(!cup.carried && model===cup.model && group.position.distanceTo(at)<.0001,'repeat return');
      check(liquid.position.y<last-.004,'no change in water level');
      last=liquid.position.y;
    }
  }
  for(const key of ['Enter','Space','KeyG','mouse']){
    for(const phase of [.91,1.22,2.07,5.55]){
      reset('radio');
      label=key+' at '+phase;
      // Start from the actual location after a nudge.
      group.position.x-=.21;
      const model=cup.model,at=group.position.clone();
      cat.test('drink');cat.step(phase);
      check(cup.carried,'interruption during sip');
      if(key==='mouse')cat.mouseButton(true,0);
      else{cat.key(key,true);cat.key(key,false);}
      let pressed=false,landed=false;
      for(let i=1;i<=80;i++){
        cat.step(1/60,60);frames++;
        check(group.visible && cup.model===model && cup.opacity===1,'flash during return');
        if(!cup.carried){
          check(group.position.distanceTo(at)<.0001,'moved the resting spot');
          landed=true;
        }
        const down=key==='mouse'?world('ToeContact.R').distanceTo(K.mouseProp.top(v))<.002:
          K.keyboard.resolve(key).down;
        if(down){check(landed,'stroke before release');pressed=true;}
      }
      check(landed && pressed,'lost input');
    }
  }
  for(const show of [true,false]){
    reset('fizz',show);
    label=show?'spilled':'hidden';
    if(show)cat.state.cupBackAt=1e8;
    cat.test('drink');cat.step(2.1);
    check(!cup.carried && !group.visible && K.scene.getObjectByName('Tumbler')?.visible,'unavailable desk cup');
    cat.step(5);
    check(!group.visible && !K.scene.getObjectByName('mealProp')?.visible,'spurious respawn');
  }
  reset('radio');cat.test('drink');cat.step(2.1);
  label='style change';
  const old=cup.model;
  cat.options({deskKit:{layout:'108',cupStyle:'soda'}});
  check(cup.model===old && cup.carried,'changed in mid-air');
  cat.step(5);
  check(!cup.carried && cup.model.name==='drink-soda' && !old.parent,'queued style');
  reset('vinyl');cat.test('drink');cat.step(2.1);cat.reset();
  check(!cup.carried && group.parent===K.scene && group.position.distanceTo(cup.home)<.0001,'reset while held');
  cat.test('drink');cat.step(2.1);cat.options({coat:'inkpaw'});await K.cat.art.pending;
  check(!cup.carried && group.parent===K.scene && cup.model.getObjectByName('Coaster'),'switch while held');
  return {styles:styles.length,frames,sips,repeatLayouts:layouts.length,worstGrip,worstLip};
}

(async()=>{
  const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../../companion/web');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:480}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    await page.evaluate(async()=>{
      cat.freeze();K.renderer.render=()=>{};
      cat.options({coat:'deepseekChan',persist:false,privacy:true,festival:false,collar:'none',
        wardrobe:'none',inputMode:'exact',sleepAfter:300,tune:{nightOn:false}});
      await K.cat.art.pending;
    });
    await page.evaluate(probe);
    const result=await page.evaluate(exercise);
    assert.deepEqual(errors,[]);console.log(result);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
