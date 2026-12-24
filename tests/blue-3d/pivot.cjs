// Check the seated turn on the live mesh, including the handover from
// one planted palm to the next and a short tap during the rear hold.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../chromium-file-scene.cjs');
const probe=require('../full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../../companion/web');

function pivot(){
  const root=K.cat.art.mesh,board=K.keyboard;
  const position=name=>root.getObjectByName(name).getWorldPosition(K.V());
  const armLengths=()=>['L','R'].flatMap(side=>{
    const elbow=position('ForeLower.'+side);
    return [elbow.distanceTo(position('ForeUpper.'+side)),elbow.distanceTo(position('Hand.'+side))];
  });
  const fingers=()=>['L','R'].map(side=>position('ToeContact.'+side));
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  const checkSkin=label=>{
    const {hits,hands}=probeSeatedHands();
    check(!hits.length,label+' '+hits);
    return hands.map(points=>{
      let low=Infinity;
      for(const p of points)low=Math.min(low,p.y-board.surfaceAt(p.x,p.z));
      check(low>-.004,label+' below desk '+low);
      return low;
    });
  };
  function reset(){
    cat.releaseInputs();cat.reset();
    cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=Infinity;
    cat.step(.8);
  }
  reset();
  for(let i=-12;i<=12;i++){
    K.cat.art.turnFrame(i*Math.PI/12,0);
    checkSkin('profile '+i);
  }
  K.cat.art.turnFrame(0,0);
  reset();cat.test('turnaround');
  const lifted=[false,false],swings=[0,0];
  let startLengths,margin=Infinity,slip=0,gap=0,last=fingers();
  for(let i=1;i<=480;i++){
    cat.step(1/60);
    const lowest=checkSkin('turn '+i),now=fingers();
    margin=Math.min(margin,K.cat.art.screenBounds().top);
    if(i>=56 && i<=430){
      const lengths=armLengths();
      if(!startLengths)startLengths=lengths;
      check(lengths.every((len,j)=>Math.abs(len-startLengths[j])<.002),'arm changed length '+i);
      gap=Math.max(gap,Math.min(...lowest));
      // The hand in motion must not drag the supporting hand along.
      slip=Math.max(slip,Math.min(...now.map((v,j)=>v.distanceTo(last[j]))));
      for(let j=0;j<2;j++){
        if(!lifted[j] && lowest[j]>.042){lifted[j]=true;swings[j]++;}
        if(lowest[j]<.012)lifted[j]=false;
      }
    }
    last=now;
  }
  check(margin>2,'crest too close to top '+margin);
  check(swings.every(n=>n>=4),'both hands must reposition '+swings);
  check(slip<.003 && gap<.012,'lost support '+[slip,gap]);
  for(const age of [1.72,3.62,6.27]){
    reset();cat.test('turnaround');cat.step(age);
    cat.key('KeyJ',true);cat.key('KeyJ',false);
    const key=board.resolve('KeyJ');
    let landed=false;
    for(let i=1;i<=68;i++){
      cat.step(1/60);
      if(cat.state.turnReturn){
        check(!key.down,'typed before facing the desk');
        checkSkin('return '+[age,i]);
      }else if(key.down){
        const cap=board.keyTop(key,K.V());
        check(fingers().some(p=>p.distanceTo(cap)<.002),'wrong switch');
        landed=true;
        break;
      }
    }
    check(landed,'missed tap '+age);
  }
  return {margin,swings,slip,gap};
}

// The other arm and the rebound both pass close to the skirt. With
// Space held, the free hand also has to clear the fin on the way up.
function typeAtDesk(){
  const cases=[['KeyJ'],['AltRight'],['ControlRight'],['Escape'],['Escape',true],
    ['Backspace',true],['MetaLeft',true],['F10',true],['F19',true]];
  for(const [code,chord] of cases){
    cat.releaseInputs();cat.reset();
    cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=Infinity;
    cat.step(.52);cat.key(code,true);
    const key=K.keyboard.resolve(code),bar=K.keyboard.resolve('Space');
    let landed=false,pressedSpace=false;
    for(let i=0;i<46;i++){
      if(chord && (i===4 || i===13))cat.key('Space',i===4);
      if(i===20)cat.key(code,false);
      cat.step(1/60);
      const {hits}=probeSeatedHands(code==='Escape');
      if(code==='Escape' && key.down){
        const arm=K.cat.art.mesh.getObjectByName('ForeLower.L');
        if(arm.getWorldScale(K.V()).y>1.25)throw Error('overextended forearm '+i);
      }
      if(hits.length)throw Error(code+' frame '+i+' '+hits);
      landed ||= key.down;
      pressedSpace ||= bar.down;
    }
    if(!landed || chord && !pressedSpace)throw Error('missed stroke '+code);
  }
  // One index finger stays on Right Command while its partner moves
  // between the letters. A fluke passing beneath them must clear both.
  cat.releaseInputs();cat.reset();cat.step(.52);
  const command=K.keyboard.resolve('MetaRight'),typed=[];
  const keys=[['Space',5,11],['KeyS',11,23],['KeyC',43,51],['KeyV',64,72]];
  cat.key(command.code,true);
  for(let i=0;i<90;i++){
    for(const [code,on,off] of keys)if(i===on || i===off)cat.key(code,i===on);
    if(i===77)cat.key(command.code,false);
    cat.step(1/60);
    const {hits}=probeSeatedHands(true);
    if(hits.length)throw Error('shortcut '+i+' '+hits);
    if(i>=4 && i<77 && !command.down)throw Error('lost Right Command '+i);
    for(const [code] of keys){
      const key=K.keyboard.resolve(code);
      if(!key.down || typed.includes(code))continue;
      typed.push(code);
      if(!(probeStroke(command).gap<.012 && (code==='Space' || probeStroke(key).gap<.012))){
        throw Error('floating finger '+code);
      }
    }
  }
  if(command.down || !typed.includes('Space') || typed.filter(k=>k!=='Space').join()!=='KeyS,KeyC,KeyV')throw Error('missed shortcut '+typed);
  return cases.length+1;
}

// Test the whole handover, including the step between the pillow and
// the delayed Space stroke when both controls are still at rest.
function wakeAtDesk(){
  const point=name=>K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
  const poses=[['resting',1.55,18],['sleeping',3.35,24],['board',3.35,24],['sidelying',4.15,60],
    // A natural rise has just released the pillow when the first key arrives.
    ['resting',8,120,['KeyJ']]];
  for(const [action,age,hz,inputs=['Space','mouse']] of poses){
    for(const input of inputs){
      cat.releaseInputs();cat.reset();
      cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=Infinity;
      cat.step(.85);cat.test(action);cat.step(age,hz);
      const label=[K.keyboard.layout,action,input,hz].join(' ');
      const mouse=input==='mouse',cap=mouse?null:K.keyboard.resolve(input);
      let landed=false;
      for(let i=0;i<=Math.ceil(hz*1.42);i++){
        if(i===1){
          if(mouse)cat.mouseButton(true,0);
          else{cat.key(input,true);cat.key(input,false);}
        }
        if(i)cat.step(1/hz,hz);
        const {hits}=probeSeatedHands(true);
        if(hits.length)throw Error(label+' frame '+i+' '+hits);
        if(mouse){
          const top=K.V();K.mouseProp.top(top);
          const held=point('ToeContact.R').distanceTo(top)<.0002;
          if(landed && !held)throw Error(label+' lost mouse '+i);
          landed ||= held;
        }else landed ||= cap.down;
      }
      if(mouse)cat.mouseButton(false,0);
      if(!landed || cap?.down)throw Error(label+' incomplete wake');
    }
  }
}

// A key can arrive mid-sip or while the shrimp is between plate and mouth.
// The serving stops immediately. The hands still have to set the vessel down.
function setDown(){
  const world=name=>K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
  const check=(ok,msg)=>{if(!ok)throw Error(K.keyboard.layout+' '+msg);};
  const touches=['ToeContact.L','ToeContact.R'];
  for(const food of ['drink','snack'])for(const key of ['KeyG','Enter','Space']){
    cat.releaseInputs();cat.reset();
    cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=Infinity;
    cat.options({cup:true});
    cat.step(.85);cat.test(food);cat.step(2.07);
    const dish=K.scene.getObjectByName('mealProp'),water=food==='drink';
    const base=K.keyboard.group.position.y+(water?K.cup.group.userData.top:.203);
    check(dish.visible && dish.position.y>base+.45,'expected a raised '+food);
    const cap=K.keyboard.resolve(key);
    let planted=false,pressed=false,prior=touches.map(world);
    cat.key(key,true);cat.key(key,false);
    for(let i=1;i<=66;i++){
      cat.step(1/60);
      const label=food+' '+key+' '+i+' ';
      const {hits}=probeSeatedHands(true);
      check(!hits.length,label+hits);
      const current=touches.map(world);
      for(let j=0;j<2;j++){
        check(current[j].distanceTo(prior[j])<.24,label+'hand jump '+j);
      }
      prior=current;
      pressed ||= cap.down;
      if(!dish.visible){
        check(planted,label+'lost the vessel before it reached the desk');
        continue;
      }
      check(!pressed && !cat.state.scene,label+'input state');
      check(dish.position.y>=base-.001 && dish.scale.distanceToSquared(K.V(1,1,1))<1e-8,label+'dish geometry');
      if(water)check(K.cup.group.visible && dish.getObjectById(K.cup.model.id)===K.cup.model,label+'lost desk cup');
      if(!planted){
        // The right hand takes the handle back to the left of the desk.
        // The supporting hand releases only once the cup has come down.
        if(!water || dish.position.y>base+.38)check(current[0].distanceTo(dish.position)<.246,label+'lost grip');
        if(water)check(current[1].distanceTo(dish.position)<.246,label+'lost handle');
        planted=dish.position.y<base+.003 && Math.abs(dish.rotation.x)<.01;
      }
    }
    check(planted && pressed && !cap.down && !dish.visible,food+' incomplete handoff '+key);
    if(water)check(!K.cup.carried && K.cup.group.visible &&
      K.cup.group.position.distanceTo(K.cup.home)<.001,food+' misplaced the cup after '+key);
  }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:396,height:396}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    await page.evaluate(()=>{
      cat.freeze();K.renderer.render=()=>{};
      cat.options({persist:false,privacy:true,festival:false,collar:'none',wardrobe:'none',
        inputMode:'exact',sleepAfter:300,tune:{nightOn:false}});
    });
    for(const [layout,size] of [['61',null],['108',null],['108',{head:1.2,girth:1.18,tail:1.5}]]){
      await page.evaluate(async({layout,size})=>{
        cat.options({coat:'deepseekChan',deskKit:{layout}});
        await K.cat.art.pending;
        if(!size)return;
        const definition=K.cat.currentDefinition('deepseekChan');
        definition.shape={...definition.shape,...size};
        cat.options({coat:'custom',custom:{definition}});
        await K.cat.art.pending;
      },{layout,size});
      await page.evaluate(probe);
      if(layout==='61' || size)console.log(layout,await page.evaluate(pivot));
      if(layout==='108')console.log('desk strokes',size || 'original',await page.evaluate(typeAtDesk));
      await page.evaluate(setDown);
      await page.evaluate(wakeAtDesk);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
