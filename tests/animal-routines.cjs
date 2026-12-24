// Follow the real sleep timer, interrupt meals and check species-specific responses.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

async function routines(id){
  const check=(condition,message)=>{if(!condition)throw Error(id+' '+message);};
  cat.reset();
  cat.options({coat:id,collar:'none',eye:'auto',cup:false,persist:false,sleepAfter:11,
    festival:false,wardrobe:'none',tune:{nightOn:false,sprawlAfter:1}});
  const art=K.cat.art;
  await art.pending;
  const root=art.mesh,blue=id==='deepseekChan',dog=id==='spaniel';
  check(art.id===id && !art.error && root?.name==='InkPawFullFigure','missing GLB');
  const node=name=>root.getObjectByName(name);
  const head=node(blue?'Face':'Head Mesh');
  const world=name=>node(name).getWorldPosition(K.V());
  const screenY=v=>(1-v.project(K.camera).y)*innerHeight*.5;
  const eyeY=()=>screenY(world('Mark.Eyes'));
  const seated=()=>art.mesh===root && head.visible && K.cat.lying.amount<.05;
  const tap=code=>{cat.key(code,true);cat.key(code,false);};
  check(head?.isSkinnedMesh && node(blue?'BlueRig':'InkPawRig'),'missing skin');
  cat.step(.75);
  cat.test('resting');cat.step(2.45);
  const alert=eyeY(),gap=Math.abs(screenY(world('ToeContact.L'))-alert);
  check(K.cat.lying.amount>.98 && !cat.state.asleep,'alert rest');
  // Let time alone trigger sleep, then roll to one side of the same desk.
  cat.step(13);
  const drop=eyeY()-alert;
  const eye=node('Eye.L'),closed=eye.morphTargetInfluences[eye.morphTargetDictionary.Blink];
  check(cat.state.asleep && cat.state.lieAt==='desk' && head.visible,'desk sleep');
  check(drop>gap*.085 && closed>.85,'sleeping expression '+[drop,gap,closed]);
  cat.step(20.45);
  check(art.rolling>.98 && art.mesh===root && cat.state.asleep,'roll while sleeping');
  tap('KeyJ');cat.step(3.1);
  check(seated() && !cat.state.asleep && art.rolling<.01,'wake on key');

  cat.test('drink');cat.step(1.7);
  let dish=K.scene.getObjectByName('mealProp');
  check(dish,'missing dish');
  // A sip tilts the cup. A lap moves the tongue against a level surface.
  let active=false,pulses=0,sips=0,contact=false;
  const ripple=blue?dish.getObjectByName('Ripple'):dish.children[0];
  const tongue=blue?null:dish.children[1];
  for(let i=0;i<39;i++){
    cat.step(.05);
    if(!dish.visible)continue;
    check(dish.userData.kind==='water','water expected');
    const ring=ripple.visible && ripple.material.opacity>.35;
    const lap=tongue?.visible && tongue.material.opacity>.35;
    if(ring && !active)pulses++;
    active=ring;
    const sipping=blue?ring:lap;
    if(sipping && !contact){
      if(blue){
        const rim=dish.getObjectByName('Rim').getWorldPosition(K.V());
        check(dish.rotation.x<-.2 && rim.distanceTo(world('Mark.Mouth'))<.035,'rim to mouth');
      }
      sips++;
    }
    contact=sipping;
  }
  check(pulses>=2 && sips>=2 && dish.userData.remaining<1,'no repeated sips '+[pulses,sips]);
  tap('KeyA');cat.step(.1);
  if(blue){
    check(!cat.state.scene && dish.visible,'lost cup before putting it down');
    cat.step(.32);
  }
  check(!dish.visible,'interrupted meal still visible');
  cat.test(dog?'chew':'snack');cat.step(2.4);
  const food=blue?'krill':dog?'bone':'fish';
  dish=K.scene.getObjectByName('mealProp');
  check(dish.visible && dish.userData.kind===food,'wrong meal '+dish.userData.kind);
  if(blue){
    const shrimp=dish.getObjectByName('Shrimp.1');
    // The interrupted drink can still be clearing the waking hand.
    for(let i=0;i<60 && dish.userData.remaining>.5;i++)cat.step(1/60);
    check(dish.userData.remaining===.5 && !dish.getObjectByName('Shrimp.0').visible &&
      shrimp.visible,'one serving left');
    for(let i=0;i<100 && dish.userData.remaining===.5;i++)cat.step(1/60);
    const bite=shrimp.getWorldPosition(K.V()),support=world('ToeContact.L');
    check(dish.rotation.x===0 && support.x>dish.position.x && support.distanceTo(dish.position)<.24,
      'hold the saucer level with the left hand');
    check(dish.userData.remaining<.5 && bite.distanceTo(world('Mark.Mouth'))<.09 &&
      bite.distanceTo(world('ToeContact.R'))<.09,'bring the second bite to the lips');
  }else{
    const biscuit=dish.getObjectByName(dog?'Bone biscuit':'Fish biscuit');
    check(dish.rotation.z===0 && biscuit?.visible,'missing biscuit on level plate');
    cat.step(.56);
    check(dish.rotation.z===0 && Math.abs(biscuit.rotation.z)>.035,'tilt only the biscuit');
  }
  cat.test('sitting');cat.step(2.7);
  check(seated() && !dish.visible,'food did not clear');
  cat.test('sidelying');
  for(let i=0;i<130 && art.rolling<=.46;i++)cat.step(.04);
  const reversed=art.rolling;
  check(reversed>.46 && reversed<.7,'roll progress '+reversed);
  tap('Space');cat.step(3);
  check(seated() && art.rolling<.001 && !K.keyboard.resolve('Space').down,'wake mid-roll');
  cat.reset();cat.options({language:'zh'});cat.step(.75);
  cat.test('nudge');cat.step(1.1);
  check(cat.inspect().speech===(blue?'嗯？':dog?'汪？':'喵？'),'wrong nudge voice');
  cat.reset();cat.step(.75);
  cat.test('squint');cat.step(.58);
  const eyelid=node(blue?'Lashes.L':'Eye.L');
  const blink=()=>eyelid.morphTargetInfluences[eyelid.morphTargetDictionary.Blink];
  check(blink()>.35 && blink()<.72 && cat.state.rub<.01,'squint should keep eye contact');
  const original=K.sound.purr;
  let strength=0;
  try{
    K.sound.purr=value=>{strength=Math.max(strength,value);};
    cat.reset();cat.step(.75);
    cat.pet(true,innerWidth/2);cat.step(2.6);
    check(cat.state.purr>.7,'missing sustained pet reaction');
    check(blue||dog?strength===0:strength>.7,'unexpected purr audio');
    cat.pet(false);
  }finally{K.sound.purr=original;}
  return {drop:+drop.toFixed(2),closed:+closed.toFixed(2),sips,pulses,food,reversed:+reversed.toFixed(2)};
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
    const ids=await page.evaluate(()=>{
      cat.freeze();
      // Keep the production clock and all pose updates, omit redraws.
      K.renderer.render=()=>{};
      return Object.keys(CatProfiles.names);
    });
    assert.equal(ids.length,19);
    assert(ids.includes('spaniel') && ids.includes('deepseekChan'));
    for(const id of ids)console.log(id,JSON.stringify(await page.evaluate(routines,id)));
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
