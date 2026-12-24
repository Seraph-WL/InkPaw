// Exercise the packaged GLB and the actual desk controls. No external files
// or saved inventory are used. Run with node tests/blue-3d/verify.cjs.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../chromium-file-scene.cjs');

const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../../companion/web');
const model='deepseekChan';
function checkAsset(){
  const data=fs.readFileSync(path.join(web,'pet-art','figures',model+'.glb'));
  assert.equal(data.readUInt32LE(0),0x46546c67);
  assert.equal(data.readUInt32LE(4),2);
  assert.equal(data.readUInt32LE(8),data.length);
  const file=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  assert.equal(file.images.length,1);
  assert(file.images.every(im=>im.bufferView!=null && !im.uri));
  assert(file.buffers.every(buffer=>!buffer.uri));
  const rig=file.nodes.find(n=>n.name==='BlueRig');
  assert.equal(rig.extras.species,'whalegirl');
  assert.equal(file.skins.length,1);
  const names=new Set(file.skins[0].joints.map(j=>file.nodes[j].name));
  for(const side of ['L','R'])for(const name of ['ForeUpper','ForeLower','Hand','Thumb',
    'Index','Middle','Ring','Little','Ear','Hair','Thigh','Shin','Foot','Fluke']){
    assert(names.has(name+'.'+side),'missing '+name+'.'+side);
  }
  const clips=rig.extras.inkpawActions;
  for(const id of ['inkpawLift','inkpawTail','inkpawLook','inkpawListen']){
    const clip=clips[id];
    assert(clip.duration>0);
    for(const [bone,{beats}] of Object.entries(clip.tracks)){
      assert(names.has(bone));
      assert.equal(beats[1],0);
      assert.equal(beats.at(-1),0);
      assert(beats.at(-2)<=clip.duration+.0001);
    }
  }
  let triangles=0;
  for(const mesh of file.meshes)for(const primitive of mesh.primitives){
    for(const key of ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0']){
      assert(primitive.attributes[key]!=null,mesh.name+' missing '+key);
    }
    triangles+=file.accessors[primitive.indices].count/3;
  }
  return {bytes:data.length,bones:names.size,meshes:file.meshes.length,triangles};
}

async function verify(){
  const asset=checkAsset();
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:560,height:560}}),errors=[],loads=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,420));});
    page.on('request',request=>{
      const name=path.basename(new URL(request.url()).pathname);
      if(name.startsWith(model))loads.push(name);
    });
    await page.addInitScript(()=>{
      let seed=2315;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat?.art?.mesh);
    assert.deepEqual(loads,[],'do not load Blue for another character');
    const report=await page.evaluate(async()=>{
      const check=(value,message)=>{if(!value)throw Error(message);};
      cat.freeze();
      cat.options({coat:'deepseekChan',inputMode:'exact',privacy:false,persist:false,festival:false,
        collar:'none',wardrobe:'none',cup:true,musicEnabled:true,musicPhones:true,role:'both',
        tune:{nightOn:false,gamepadOn:true},deskKit:{layout:'108'},sleepAfter:300});
      const art=K.cat.art;
      await art.pending;
      check(!art.error && art.id==='deepseekChan' && K.cat.species==='whalegirl','load whale girl');
      check(art.fullFigure && art.mesh.name==='InkPawFullFigure','full figure');
      const root=art.mesh,node=name=>root.getObjectByName(name),world=name=>node(name).getWorldPosition(K.V());
      const morph=(name,key)=>node(name).morphTargetInfluences[node(name).morphTargetDictionary[key]];
      const original=K.renderer.render.bind(K.renderer);
      const quiet=()=>{};
      K.renderer.render=quiet;
      function pixels(){
        K.renderer.render=original;
        original(K.scene,K.camera);
        const value=K.renderer.domElement.toDataURL();
        K.renderer.render=quiet;
        return value;
      }
      const results={poses:0,contacts:0,worstMarker:0,worstVertex:0,low:Infinity};
      function reset(options={}){
        cat.releaseInputs();
        cat.setMusic({playing:false,immediate:true});
        cat.setSecureInput(false);
        cat.options({wardrobe:'none',collar:'none',...options});
        cat.reset();
        cat.state.nextBlink=cat.state.nextAct=cat.state.nextTwitch=Infinity;
        cat.step(.83);
      }
      const point=K.V();
      function vertices(mesh,visit){
        for(let i=0;i<mesh.geometry.attributes.position.count;i++){
          visit(mesh.boneTransform(i,point).applyMatrix4(mesh.matrixWorld));
        }
      }
      function finitePose(name){
        K.scene.updateMatrixWorld(true);
        for(const mesh of art.hitMeshes){
          check(mesh.isSkinnedMesh,name+' rigid primitive '+mesh.name);
          if(!mesh.visible)continue;
          check(!mesh.morphTargetInfluences || mesh.morphTargetInfluences.every(Number.isFinite),name+' '+mesh.name);
          vertices(mesh,v=>{
            if(!Number.isFinite(v.lengthSq()) || v.y<-.003)throw Error(name+' '+mesh.name+' '+v.toArray());
            results.low=Math.min(results.low,v.y);
          });
        }
        results.poses++;
      }
      function contact(code){
        K.scene.updateMatrixWorld(true);
        const target=K.V();
        if(code==='mouse')K.mouseProp.top(target);
        else{
          const key=K.keyboard.resolve(code);
          check(key?.down,code+' not depressed');
          K.keyboard.keyTop(key,target);
        }
        const parts=code==='Space'?[['TailContact','Fluke Mesh']]:
          [['ToeContact.L','Hand.L Mesh'],['ToeContact.R','Hand.R Mesh']];
        let marker=Infinity,nearest=Infinity;
        for(const [pin,mesh] of parts){
          marker=Math.min(marker,target.distanceTo(world(pin)));
          vertices(node(mesh),v=>{nearest=Math.min(nearest,target.distanceTo(v));});
        }
        check(marker<.0002 && nearest<.012,code+' contact '+[marker,nearest]);
        results.contacts++;
        results.worstMarker=Math.max(results.worstMarker,marker);
        results.worstVertex=Math.max(results.worstVertex,nearest);
      }
      reset();
      finitePose('rest');
      check(node('BlueRig') && !node('InkPawRig'),'independent skeleton');
      check(art.hitRegion({object:node('Face')})==='pet','pet the face');
      check(art.hitRegion({object:node('Skirt')})==='drag','drag the dress');
      for(const name of ['head','body','leftEar','rightEar','tail']){
        check(art.attachmentAnchors[name]?.parent.isBone,'joint for '+name);
      }
      const tip=world('TailContact'),front=world('Mark.Eyes');
      const spread=world('ToeContact.L').x-world('ToeContact.R').x;
      check(spread>1.43,'open the hands over the crossed knees');
      const natural=pixels();
      const angles=new Set();
      for(const a of [0,45,90,135,180,225,270,315,360]){
        art.turnFrame(a*Math.PI/180,0);
        finitePose('angle '+a);
        const box=art.screenBounds();
        check(box.right>box.left && box.bottom>box.top,'turn bounds '+a);
        if(a%90===0 && a<360)angles.add(pixels());
      }
      check(angles.size===4 && world('Mark.Eyes').distanceTo(front)<.002,'complete orbit');

      // Verify the actual skin, including the frame when a switch first lands.
      for(const code of ['KeyG','KeyA','F1','Escape','Numpad1','Space']){
        reset();cat.key(code,true);
        let frames=0;
        for(let i=0;i<28;i++){
          cat.step(1/60);
          if(K.keyboard.resolve(code)?.down){contact(code);frames++;}
        }
        check(frames>=3,'no hold for '+code);
        finitePose(code);cat.key(code,false);cat.step(.7);
        check(!K.keyboard.resolve(code).down,'release '+code);
      }
      reset();cat.mouseButton(true,0);cat.step(.45);
      contact('mouse');finitePose('mouse');
      cat.mouseMove(29,-13);cat.step(.16);contact('mouse');cat.mouseButton(false,0);
      for(const id of ['inkpawLift','inkpawListen','inkpawLook','inkpawTail']){
        reset();
        const duration=art.gestureDuration(id);
        check(duration>0,'missing clip '+id);
        cat.test(id);cat.step(duration*.42);
        finitePose(id);
        if(id==='inkpawLift')check(world('ToeContact.L').y>1,'lift the hand');
        if(id==='inkpawTail')check(world('TailContact').distanceTo(tip)>.09,'sweep the fluke');
        cat.key('KeyJ',true);cat.step(.24);contact('KeyJ');cat.key('KeyJ',false);
      }
      // Check the first depressed frame before the waving fingers uncurl.
      reset();cat.test('inkpawLift');cat.step(.43,60);cat.key('KeyJ',true);
      for(let i=0;i<15 && !K.keyboard.resolve('KeyJ').down;i++)cat.step(1/60);
      contact('KeyJ');cat.key('KeyJ',false);
      reset();cat.test('groom');cat.step(1.22);
      const cheek=K.V();art.groomContact(cheek);
      check(cheek.distanceTo(world('ToeContact.L'))<.018,'hand to cheek');
      finitePose('groom');
      reset();cat.test('yawn');cat.step(1.1);
      check(morph('Mouth','Open')>.65 && morph('Lashes.R','Blink')>.85,'yawn expression');
      finitePose('yawn');
      // The fingers should still cover her mouth on the exhale, with no
      // sudden snap of the forearm when the jaw starts to close.
      let covered=false,hand=world('ToeContact.R');
      for(let i=0;i<118;i++){
        cat.step(1/60);
        const next=world('ToeContact.R'),opening=morph('Mouth','Open');
        check(hand.distanceTo(next)<.11,'yawn hand jumps at '+i);
        if(opening>.22 && opening<.35){
          check(next.distanceTo(world('Mark.Mouth'))<.21,'uncovered yawn');
          covered=true;
        }
        hand=next;
      }
      check(covered && hand.y<.57,'finish the yawn before lowering the hand');

      reset();cat.test('stretch');
      const heights={L:[],R:[]};
      let reachesLeft=false,reachesRight=false;
      for(let i=0;i<360;i++){
        cat.step(1/60);
        const left=world('ToeContact.L').y,right=world('ToeContact.R').y;
        if(left>1.25)heights.L.push(i);
        if(right>1.25)heights.R.push(i);
        if(Math.min(left,right)>1.95){
          check(morph('Lashes.R','Blink')>.90,'relax both eyes at full stretch');
          reachesLeft ||= left-right>.04;
          reachesRight ||= right-left>.04;
        }
      }
      check(reachesLeft && reachesRight,'transfer the stretch between shoulders');
      check(heights.R[0]<heights.L[0] && heights.R.at(-1)>heights.L.at(-1),'stagger the wrists');
      check(world('ToeContact.R').y<.57 && world('ToeContact.L').y<.57,'finish the stretch');

      reset();cat.test('tilt');
      const rotation=name=>node(name).getWorldQuaternion(new THREE.Quaternion());
      const drape=()=>rotation('Head').invert().multiply(rotation('Hair'));
      const relaxed=drape();
      let sway=0;
      for(let i=0;i<120;i++){
        cat.step(1/60);
        sway=Math.max(sway,drape().angleTo(relaxed));
      }
      check(sway>.05 && sway<.19 && drape().angleTo(relaxed)<.05,'hair should trail the tilt and settle');
      reset();cat.setSecureInput(true);cat.step(.65);finitePose('privacy');
      for(const side of ['L','R']){
        check(world('ToeContact.'+side).distanceTo(world('Mark.Eyes'))<.29,'cover both eyes');
      }
      reset();cat.setMusic({playing:true});cat.step(1.6);finitePose('music');
      check(node('Ear.R').scale.x<.7 && K.scene.children.some(m=>m.visible && m.userData.style),'headphones');
      for(const [id,seconds] of [['resting',2.94],['board',3.17],['sleeping',3.24],['sidelying',3.35],
        ['stretch',2.7],['turnaround',3.37],['annoy',.55],['push',2.85],['smash',.43],['knead',1.41]]){
        reset();cat.test(id);cat.step(seconds);finitePose(id);
        if(['board','sleeping','resting','sidelying'].includes(id)){
          check(world('Head').y<.84,'fold to rest '+id);
          if(id==='sidelying')check(art.rolling>.8,'roll onto the arms');
          if(id==='board')check(cat.state.lieAt==='board','rest on keyboard');
        }
        if(id==='turnaround'){
          check(world('Mark.Eyes').z<world('Head').z,'face away');
          cat.step(4.8);
          check(world('Mark.Eyes').z>world('Head').z,'turn back');
        }
      }
      // Probe the posed fingers against the tilted case and mug in their
      // own coordinate frames. The desk controller's targets are for paws.
      const board=K.keyboard.group,mug=K.cup.group;
      reset();cat.test('smash');
      for(let frame=1;frame<=34;frame++){
        cat.step(1/60);
        if(frame<12)continue;
        K.scene.updateMatrixWorld(true);
        const lip=board.worldToLocal(K.keyboard.rearLip(0,K.V()));
        for(const side of ['L','R']){
          let gap=Infinity;
          vertices(node('Hand.'+side+' Mesh'),v=>{
            board.worldToLocal(v);
            if(v.z>lip.z-.047)gap=Math.min(gap,v.y-lip.y);
          });
          check(Math.abs(gap)<.005,'grip keyboard '+[frame,side,gap]);
          results.contacts++;
        }
      }
      reset();
      const random=Math.random;
      try{Math.random=()=>.42;cat.test('push');}
      finally{Math.random=random;}
      let previous=mug.position.x,pulses=0,contacting=false;
      for(let i=0;i<450;i++){
        cat.step(1/60);
        if(cat.state.cupFall)break;
        K.scene.updateMatrixWorld(true);
        let gap=Infinity;
        vertices(node('Hand.R Mesh'),v=>{
          mug.worldToLocal(v);
          if(v.y>.016 && v.y<mug.userData.top)gap=Math.min(gap,Math.hypot(v.x,v.z)-K.cup.radius);
        });
        check(gap>-.01,'finger through cup '+[i,gap]);
        if(gap<.012 && !contacting)pulses++;
        contacting=gap<.012;
        if(previous-mug.position.x>.004){
          check(contacting,'push cup '+[i,gap]);
          results.contacts++;
        }
        previous=mug.position.x;
      }
      check(pulses>=3 && cat.state.cupFall,'tap and shove the cup');
      reset();cat.gamepad(4097,0,0,0,0);cat.step(.44);finitePose('gamepad');
      cat.gamepad(0,0,0,0,0);

      // Check the posed thumb and index against the rounded segments of the
      // shrimp during transport, before it disappears into the mouth.
      function checkPinch(shrimp){
        const segments=shrimp.children.slice(0,6).map(s=>({
          center:s.getWorldPosition(K.V()),radius:s.getWorldScale(K.V()).x
        }));
        const hand=node('Hand.R Mesh'),bones=hand.skeleton.bones;
        const indices=hand.geometry.attributes.skinIndex;
        const gap={'Thumb.R':Infinity,'Index.R':Infinity};
        let index=0;
        vertices(hand,v=>{
          const name=bones[indices.getX(index++)].name;
          if(!Object.hasOwn(gap,name))return;
          for(const {center,radius} of segments)gap[name]=Math.min(gap[name],v.distanceTo(center)-radius);
        });
        for(const [name,d] of Object.entries(gap))check(Math.abs(d)<.013,name+' shrimp contact '+d);
      }
      for(const kind of ['krill','water']){
        reset();
        const water=kind==='water';
        const deskCup=K.cup.model,depth=water?K.cup.group.userData.top:.203;
        const at=K.cup.group.position.clone();
        let consumed=0;
        check(K.requestCare(kind,()=>{consumed++;return true;}),'serve '+kind);
        let left=1,rested=false,replaced=false,taking=false,bites=0,pinches=0;
        for(let i=0;i<460;i++){
          cat.step(1/60);
          const dish=K.scene.getObjectByName('mealProp');
          if(!dish?.visible)continue;
          check(dish.userData.kind===kind,'serving type');
          if(water)check(K.cup.carried && K.cup.group.visible && deskCup===K.cup.model &&
            dish.getObjectById(deskCup.id)===deskCup,'pick up the current desk cup');
          check(dish.userData.remaining<=left,'dish refilled '+kind);
          if(dish.scale.x<.999)continue;
          K.scene.updateMatrixWorld(true);
          const desk=K.keyboard.group.position.y;
          if(dish.position.y<desk+depth+.001 && (!rested || (left===0 && !replaced))){
            const base=new THREE.Box3().setFromObject(water?deskCup:dish.getObjectByName('Saucer'));
            check(Math.abs(base.min.y-desk)<.004,'rest serving on desk '+kind);
            if(left===0)replaced=true;
            rested=true;
          }
          if(!water && (left===1 || left===.5)){
            const shrimp=dish.getObjectByName('Shrimp.'+bites);
            if(shrimp.getWorldPosition(K.V()).y>dish.position.y+.082){
              checkPinch(shrimp);
              pinches++;
            }
          }
          const bite=dish.userData.remaining<left;
          if(!taking && bite){
            finitePose(kind);
            const mouth=world('Mark.Mouth');
            const a=world('ToeContact.L'),b=world('ToeContact.R');
            check(a.x>dish.position.x && a.distanceTo(dish.position)<.24,'left hand support');
            if(water){
              const rim=dish.getObjectByName('Rim').getWorldPosition(K.V());
              check(mouth.distanceTo(rim)<.027 && dish.rotation.x<-.20,'sip from the near rim');
              check(b.x<dish.position.x && b.distanceTo(dish.position)<.24,'grip the cup with both hands');
            }else{
              const shrimp=dish.getObjectByName('Shrimp.'+bites).getWorldPosition(K.V());
              check(mouth.distanceTo(shrimp)<.09 && b.distanceTo(shrimp)<.09,'eat by hand');
              check(!dish.rotation.x && !dish.rotation.z,'saucer tilted');
            }
            bites++;
          }
          if(water && dish.rotation.x<-.05){
            const liquid=dish.getObjectByName('Water');
            const near=liquid.localToWorld(K.V(0,0,-.10)),far=liquid.localToWorld(K.V(0,0,.10));
            check(Math.abs(near.y-far.y)<.0002,'water must stay level when the cup tilts');
          }
          left=dish.userData.remaining;
          taking=bite;
        }
        check(bites===(water?3:2) && (water || pinches>20),'distinct mouth contacts '+[kind,bites,pinches]);
        check(rested && replaced && left===0 && consumed===1,'complete meal '+[kind,rested,replaced,left,consumed]);
        if(water)check(!K.cup.carried && K.cup.group.parent===K.scene && K.cup.model===deskCup &&
          K.cup.group.position.distanceTo(at)<.0001,'put the same cup back on the desk');
      }
      const clothes=['apron','sailor','plaid','top','sakura','postal','topOffice'];
      const looks=new Set([natural]);
      for(const wardrobe of clothes){
        reset({wardrobe,wardrobeOwned:clothes});
        check(K.cat.outfit.kind===wardrobe,'wear '+wardrobe);
        finitePose(wardrobe);
        looks.add(pixels());
        check(node('Wheat pocket').visible===(wardrobe==='apron'),'pocket');
        check(node('Sailor braid').visible===(wardrobe==='sailor'),'sailor trim');
      }
      check(looks.size===clothes.length+1,'distinct outfits');
      reset({collar:'red'});
      const pin=node('Blue bow pin'),collar=K.scene.getObjectByName('petCollar');
      check(!collar.visible && node('Necktie').visible && pin?.visible &&
        pin.children[2].material.color.equals(collar.children[0].material.color),'wear the selected colour on the bow');
      reset();
      check(!pin.visible && node('Necktie').visible && node('Apron').visible && node('Embroidered bowl').visible,
        'restore the original maid dress');
      const definition=K.cat.currentDefinition('Blue');
      definition.colors.fur='#965489';
      definition.shape={head:1.2,girth:1.18,ears:1.4,eyes:1.2,tail:1.4};
      definition.parts=[{anchor:'leftEar',geometry:'sphere',color:'#ee974e',size:[.05,.05,.05]}];
      reset({coat:'custom',custom:{definition},eye:'odd'});
      await art.pending;
      check(art.mesh===root && node('Head').scale.x>1 && morph('Skirt','Girth')>.34,'custom proportions');
      check(art.attachmentAnchors.leftEar.children.length,'reparent custom accessory');
      check(pixels()!==natural,'custom colors');
      cat.key('Space',true);cat.step(.4);contact('Space');cat.key('Space',false);
      reset();cat.test('resting');cat.step(3);finitePose('custom rest');

      let released=false;
      node('Face').material.map.addEventListener('dispose',()=>{released=true;});
      reset({coat:'inkpaw',custom:{}});
      await art.pending;
      check(released && root.parent===null && !K.scene.getObjectByName('BlueRig'),'release character');
      check(!K.scene.getObjectByName('mealProp'),'release bowl');
      cat.options({coat:'deepseekChan',eye:'auto'});
      await art.pending;cat.step(.7);
      check(!art.error && art.mesh!==root && art.mesh.getObjectByName('BlueRig'),'return to character');
      pixels();
      return results;
    });
    const margins={};
    for(const [width,height] of [[328,334],[390,390],[432,442]]){
      await page.setViewportSize({width,height});
      const margin=await page.evaluate(()=>{
        window.dispatchEvent(new Event('resize'));
        const renderer=K.renderer.render;
        K.renderer.render=()=>{};
        try{
          const hats=['top','xmas','halloween','birthday','saturn','sprout','pudding','sakura'];
          cat.options({wardrobe:'none',wardrobeOwned:hats,festival:false});
          cat.reset();
          cat.state.nextAct=cat.state.nextTwitch=Infinity;
          cat.step(.77);
          let clearance=Infinity;
          function sample(id){
            // The query must work between draws, even if the renderer is idle.
            const box=K.cat.art.screenBounds();
            const margin=Math.min(box.left,box.top,innerWidth-box.right,innerHeight-box.bottom);
            if(!(margin>2))throw Error(id+' clipped in '+innerWidth+'px window '+JSON.stringify(box));
            clearance=Math.min(clearance,margin);
          }
          for(let i=0;i<16;i++){sample('idle');cat.step(.25);}
          for(const id of hats){
            cat.options({wardrobe:id});
            for(const dt of [.05,.19,.54]){cat.step(dt);sample(id);}
          }
          cat.options({wardrobe:'none'});cat.step(.93);
          cat.test('turnaround');
          for(let j=0;j<42;j++){cat.step(.19);sample('turnaround');}
          return Number(clearance.toFixed(1));
        }finally{K.renderer.render=renderer;}
      });
      margins[width]=margin;
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(loads,[model+'.glb',model+'.glb'],'load on selection only');
    console.log('PASS Big Blue Fish',JSON.stringify({...asset,...report,margins}));
  }finally{await browser.close();}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
