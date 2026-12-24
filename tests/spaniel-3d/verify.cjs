// Run with node tests/spaniel-3d/verify.cjs. The contacts use posed
// triangles from the shipped GLB, including the jaw and ear shape keys.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../chromium-file-scene.cjs');
const installContacts=require('../full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../../companion/web');

function checkAsset(){
  const glb=fs.readFileSync(path.join(web,'pet-art','figures','spaniel.glb'));
  assert.equal(glb.readUInt32LE(0),0x46546c67);assert.equal(glb.readUInt32LE(4),2);
  assert.equal(glb.readUInt32LE(8),glb.length);
  const file=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  assert.equal(file.skins.length,1);assert.equal(file.images.length,1);
  assert(file.images.every(o=>o.bufferView!=null && !o.uri) && file.buffers.every(o=>!o.uri));
  const joints=new Map(file.skins[0].joints.map(i=>[file.nodes[i].name,i]));
  const rig=file.nodes.find(n=>n.name==='InkPawRig').extras;
  assert.equal(rig.species,'spaniel');assert.equal(rig.breed,'English Cocker Spaniel');
  const forms=(name,...keys)=>{
    const part=file.nodes.find(n=>n.name===name && n.mesh!=null);
    assert.equal(part.skin,0,name+' skin');
    const mesh=file.meshes[part.mesh];
    for(const key of keys)assert(mesh.extras.targetNames.includes(key),name+' lacks '+key);
  };
  for(const side of ['L','R']){
    const ear='Ear.'+side,fold='EarFold.'+side,tip='EarTip.'+side;
    assert(file.nodes[joints.get(ear)].children.includes(joints.get(fold)));
    assert(file.nodes[joints.get(fold)].children.includes(joints.get(tip)));
    forms(ear,'Drape','Tuck');forms('Eye.'+side,'Blink','EyeSize');
    forms('Foreleg.'+side,'Splay','ToeCurl');forms('HindPaw.'+side);
  }
  forms('Torso','Girth');forms('Head','Open','Yawn');forms('Mouth','Open','Yawn');
  forms('Nose','Sniff');forms('Tongue','Loll','Yawn','Lift','Reach','Lick');forms('Tail','Tap','ShortTap','Plume');
  assert(!file.nodes.some(o=>/whiskers/i.test(o.name)));
  for(const action of ['inkpawLook','inkpawListen','inkpawLift','inkpawTail']){
    const {duration,tracks}=rig.inkpawActions[action];
    assert(duration>0 && Object.keys(tracks).length);
    for(const [joint,{beats}] of Object.entries(tracks)){
      assert(joints.has(joint),joint);assert.equal(beats[1],0);assert.equal(beats.at(-1),0);
      assert(beats.at(-2)<=duration+.0001);
    }
  }
  let triangles=0;
  for(const mesh of file.meshes)for(const p of mesh.primitives){
    for(const name of ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0'])assert(p.attributes[name]!=null,mesh.name+' '+name);
    triangles+=file.accessors[p.indices].count/3;
  }
  return {bones:joints.size,triangles,bytes:glb.length};
}

async function exercise(){
  const check=(ok,why)=>{if(!ok)throw Error('spaniel '+why);};
  const {renderer,scene,keyboard:board}=K,art=K.cat.art,root=art.mesh,render=renderer.render;
  const node=name=>root.getObjectByName(name);
  const world=name=>node(name).getWorldPosition(K.V());
  const morph=(name,key)=>node(name).morphTargetInfluences[node(name).morphTargetDictionary[key]];
  const layouts=new Set(),stats={poses:0,keys:0,mouse:false,layouts:0,worstGap:0,licks:0,wakes:0};
  function reset(){
    cat.releaseInputs();cat.setMusic({playing:false,immediate:true});cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    cat.step(.81);
  }
  function contact(label){
    const hits=[...probeContacts(),...probeTailContacts()];
    check(!hits.length,label+' intersection '+hits);stats.poses++;
  }
  function clearance(label){
    contact(label);
    for(const name of ['Ear.L Mesh','Ear.R Mesh','Tail']){
      for(const v of posedVertices(name)){
        check(v.y>=board.surfaceAt(v.x,v.z)-.004,label+' sunk '+name);
        const p=v.project(K.camera);
        check(Math.abs(p.x)<1 && Math.abs(p.y)<1,label+' clipped '+name+' '+p.toArray());
      }
    }
  }
  function paws(code){
    reset();
    const mouse=code==='mouse',target=K.V();
    if(mouse)cat.mouseButton(true,0);else cat.key(code,true);
    cat.step(.07);contact(code+' reach');cat.step(.27);contact(code+' hold');
    if(mouse)K.mouseProp.top(target);
    else{
      const key=board.resolve(code);check(key.down,code+' inactive');board.keyTop(key,target);
    }
    const side=['L','R'].find(s=>world('ToeContact.'+s).distanceTo(target)<.001);
    check(side,code+' misplaced sole');
    const gap=Math.min(...posedVertices('Foreleg.'+side).map(p=>p.distanceTo(target)));
    check(gap<.008,code+' toe skin gap '+gap);stats.worstGap=Math.max(stats.worstGap,gap);
    if(mouse)cat.mouseButton(false,0);else cat.key(code,false);
    cat.step(.12);contact(code+' return');
    if(mouse)stats.mouse=true;else stats.keys++;
  }
  function space(layout){
    cat.options({deskKit:{layout}});reset();
    const key=board.resolve('Space'),caps=board.group.children.find(m=>m.geometry?.attributes.skinCoords);
    const pos=caps.geometry.attributes.position,inv=caps.matrixWorld.clone().invert();
    cat.key('Space',true);
    let held=false;
    for(let i=0;i<27;i++){
      if(i===13)cat.key('Space',false);
      cat.step(1/30);contact(layout+' space '+i);
      const fur=posedVertices('Tail').map(p=>p.applyMatrix4(inv));
      for(let j=0;j<pos.count;j+=20){
        let gap=Infinity;
        for(const p of fur){
          if(p.x>=pos.getX(j+2) && p.x<=pos.getX(j) && p.z>=pos.getZ(j+2) && p.z<=pos.getZ(j))
            gap=Math.min(gap,p.y-pos.getY(j));
        }
        if(j!==key.first)check(gap>=-.001,layout+' adjacent cap '+j);
        else if(key.down){
          check(Math.abs(gap)<.012,layout+' space gap '+gap);held=true;
        }
      }
    }
    check(held && !key.down,layout+' space release');layouts.add(layout);stats.layouts=layouts.size;
  }
  // The tongue meets a triangle almost anywhere between its vertices.
  const tri=new THREE.Triangle(),close=K.V();
  function distance(name,points,cutoff=Infinity){
    const vertices=posedVertices(name),index=node(name).geometry.index;
    const bind=node(name).geometry.attributes.position;
    let d=Infinity;
    for(let i=0;i<index.count;i+=3){
      if(cutoff<Infinity && Math.max(bind.getY(index.getX(i)),bind.getY(index.getX(i+1)),bind.getY(index.getX(i+2)))>cutoff)continue;
      tri.set(vertices[index.getX(i)],vertices[index.getX(i+1)],vertices[index.getX(i+2)]);
      for(const p of points)d=Math.min(d,tri.closestPointToPoint(p,close).distanceToSquared(p));
    }
    return Math.sqrt(d);
  }
  function wake(kind,{rollFrames=0,input='KeyG',interruptAt}={}){
    const label=kind+' '+(interruptAt??rollFrames)+' wake '+input;
    reset();cat.test(kind);
    if(rollFrames){
      // Fast-forward the nap timer, keeping both the roll and the wake live.
      cat.step(4);cat.state.lying.landed-=19;cat.step(rollFrames/60);
      check(Math.abs(art.rolling-Math.min(1,rollFrames/75))<.02,label+' roll');
    }else if(interruptAt)cat.step(interruptAt/60);
    else cat.step(kind==='resting'?2.2:kind==='sidelying'?4.2:5);
    clearance(label);
    if(!interruptAt && (kind==='sleeping' || kind==='board')){
      // The long jaw rests on one of the wrists. Exclude the shoulder.
      const chin=posedVertices('Head Mesh');
      const gap=Math.min(...['L','R'].map(s=>distance('Foreleg.'+s,chin,.52)));
      check(gap<.038,label+' unsupported jaw '+gap);
    }
    let tail=world('TailContact'),struck=false;
    if(input==='mouse')cat.mouseButton(true,0);
    else if(input==='pet')cat.pet(true,300);
    else {cat.key(input,true);cat.key(input,false);}
    for(let frame=1;frame<=(input==='pet'?132:105);frame++){
      if(frame===31 && input==='mouse')cat.mouseButton(false,0);
      if(frame===31 && input==='pet')cat.pet(false);
      cat.step(1/60);
      const pose=label+' '+frame;
      if(input==='Space'){
        contact(pose);
        const key=board.resolve('Space');
        if(key.down){
          const top=board.keyTop(key,K.V());
          check(Math.abs(top.y-world('TailContact').y)<.012,pose+' missed space');
          struck=true;
        }
      }else clearance(pose);
      const tip=world('TailContact');
      check(tail.distanceTo(tip)<.315,pose+' tail jumped');tail=tip;
    }
    check(input!=='Space' || struck,label+' no space press');
    check(!cat.state.asleep && !cat.state.lying,label+' still lying down');
    stats.wakes++;
  }
  function listen(hz,side){
    reset();cat.test('ear');cat.state.act.side=side;
    // Check the world-space rolls. A rigid lock can have three rotating
    // local bones and still lift all three sections at the same instant.
    const near=side>0?'L':'R',far=side>0?'R':'L';
    const track=['Ear.'+near,'EarFold.'+near,'EarTip.'+near,'Ear.'+far].map(name=>{
      const bone=node(name),rest=bone.getWorldQuaternion(new THREE.Quaternion()).invert();
      return {bone,rest,peak:0,frame:0};
    });
    const label=near+' ear at '+hz+' Hz',rotation=new THREE.Quaternion(),angles=new THREE.Euler();
    for(let frame=1;frame<=hz;frame++){
      cat.step(1/hz,hz);
      for(const part of track){
        part.bone.getWorldQuaternion(rotation).multiply(part.rest);
        const roll=Math.abs(angles.setFromQuaternion(rotation,'YXZ').z);
        if(roll>part.peak){part.peak=roll;part.frame=frame;}
        if(frame===hz)check(roll<.025,label+' did not settle');
      }
      if(frame===Math.round(hz*.22))clearance(label);
    }
    const [base,fold,tip,other]=track;
    check(base.peak>.10 && other.peak<.5*base.peak,label+' lost direction');
    check(base.frame<fold.frame && fold.frame<tip.frame && tip.frame-base.frame<.21*hz,label+' rigid or delayed tip');
  }
  function greeting(){
    reset();cat.test('inkpawListen');cat.step(.23);
    const early=morph('Iris.L','LookRight');
    cat.step(.36);
    check(early>.26 && morph('Iris.L','LookRight')<.6*early,'gaze pinned after turn');
    reset();
    const planted=world('ToeContact.R'),raised=()=>world('ToeContact.L').y>.75;
    cat.test('inkpawLift');cat.step(.63);clearance('inspect paw');
    const curled=morph('Foreleg.L','ToeCurl');
    check(raised() && curled>.42 && morph('Eye.L','LookDown')>.34,'missing paw inspection');
    cat.step(.43);clearance('offer paw');
    check(raised() && morph('Foreleg.L','ToeCurl')<.6*curled && morph('Iris.L','LookUp')>.12,'missing paw offer');
    check(world('ToeContact.R').distanceTo(planted)<.004,'supporting paw slid');
    cat.key('KeyJ',true);cat.step(1/60);
    check(morph('Eye.L','LookDown')<.22,'interrupted offer snapped straight down');
    cat.step(.26);contact('interrupted offer');
    check(morph('Eye.L','LookDown')>.35 && board.resolve('KeyJ').down,'missed key after offer');
    cat.key('KeyJ',false);
  }
  function shieldEyes(outfit,start,mouse=false,hz=60){
    cat.options({wardrobe:outfit,wardrobeOwned:['topOffice','cny','plaid'],collar:'red',persist:false});
    reset();
    if(start==='mouse')cat.mouseButton(true,0);
    else if(start)cat.test(start);
    if(start)cat.step(start==='mouse'?.42:start==='groom'?1.30:4,hz);
    const label='cover '+outfit+' '+(start||'idle')+' '+hz;
    const sides=['L','R'],toes=sides.map(s=>world('ToeContact.'+s));
    const hold=Math.round((start?1.5:.72)*hz);
    cat.setSecureInput(true);
    for(let frame=1;frame<=hold+hz;frame++){
      if(frame===hold+1)cat.setSecureInput(false);
      if(mouse && frame===hold+Math.round(.1*hz))cat.mouseButton(true,0);
      cat.step(1/hz,hz);contact(label+' '+frame);
      const eyes=world('Mark.Eyes');
      for(const [i,side] of sides.entries()){
        const toe=world('ToeContact.'+side);
        check(toe.distanceTo(toes[i])*hz<24,label+' jumped '+side+' '+frame);
        toes[i].copy(toe);
        if(frame!==hold)continue;
        const wrist=world('ForePaw.'+side),elbow=world('ForeLower.'+side);
        const inward=q=>(i?-1:1)*(q.x-eyes.x);
        check(inward(toe)>.12 && inward(toe)<.34 && Math.abs(toe.y-eyes.y)<.15 &&
          toe.z>eyes.z && toe.z-eyes.z<.25,label+' missed brow '+side);
        check(toe.y>wrist.y && wrist.y>elbow.y && inward(toe)<inward(wrist) &&
          inward(wrist)<inward(elbow),label+' reversed wrist or elbow '+side);
        check(morph('Eye.'+side,'Blink')>.95,label+' eye open '+side);
      }
    }
    if(mouse){
      check(world('ToeContact.R').distanceTo(K.mouseProp.top(K.V()))<.01,label+' lost mouse');
      cat.mouseButton(false,0);
    }
  }
  function wash(duration){
    reset();cat.test('groom');cat.state.act.dur=duration;
    const brush=node('Wash tongue'),pos=brush.geometry.attributes.position;
    let tip=0;
    for(let i=1;i<pos.count;i++)if(pos.getZ(i)>pos.getZ(tip))tip=i;
    const leg=node('Foreleg.L'),paw=node('ForePaw.L');
    const bind=leg.skeleton.boneInverses[leg.skeleton.bones.indexOf(paw)];
    const support=world('ToeContact.R');
    let licks=0,licking=false,top;
    const frame=u=>Math.round(60*duration*u);
    for(let i=1;i<=frame(1);i++){
      cat.step(1/60);
      contact('groom '+duration+' '+i);
      check(world('ToeContact.R').distanceTo(support)<.005,'raised both paws');
      // The paw has no reason to raise both heavy locks at the start
      // of the wash or when it has almost returned to the desk.
      if(i<=frame(.08)||i>=frame(.94)){
        for(const side of ['L','R'])
          check(morph('Ear.'+side+' Mesh','Tuck')<.01,'ear flick at wash boundary '+side+' '+duration+' '+i);
      }
      if(i>=frame(.17) && i<=frame(.86)){
        const skin=paw.matrixWorld.clone().multiply(bind);
        check(K.V(0,-1,0).transformDirection(skin).z<.18,'pads facing front '+i);
      }
      if(brush.visible && !licking)licks++;
      licking=brush.visible;
      check(!licking || i>frame(.59),'licked before wiping');
      if(i===frame(.38) || i===frame(.42)){
        const eye=world('Mark.Eyes');
        const toes=posedVertices('Foreleg.L').filter(p=>p.x>eye.x+.08 && p.y>eye.y-.10);
        check(distance('Head Mesh',toes)<.015,'missed brow '+i);
        check(morph('Eye.L','Blink')>.95,'rubbed an open eye');
        const height=world('ToeContact.L').y-eye.y;
        if(top===undefined)top=height;
        else check(top-height>.02,'stationary wrist at the brow');
      }
      if(i===frame(.65) || i===frame(.76)){
        const point=brush.localToWorld(K.V().fromBufferAttribute(pos,tip));
        check(licking && distance('Foreleg.L',[point])<.004,'missed lick '+i);stats.licks++;
        check(morph('Eye.L','Blink')<.5,'did not look back down');
      }
    }
    check(!licking && licks===2,'incorrect post-wipe licks '+licks);
  }
  function breakWash(hz,code,at=1.20){
    reset();cat.test('groom');cat.step(at,hz);
    const key=code==='mouse'?null:board.resolve(code);
    if(code!=='mouse'){check(key,'unknown key '+code);cat.key(code,true);cat.key(code,false);}
    else cat.mouseButton(true,0);
    const leg=node('Foreleg.L'),paw=node('ForePaw.L');
    const bind=leg.skeleton.boneInverses[leg.skeleton.bones.indexOf(paw)];
    let landed=false;
    for(let i=0;i<hz*.33;i++){
      cat.step(1/hz,hz);
      contact('wash interruption '+code+' '+hz+' '+i);
      check(!probePawKeycaps().length,'washed paw through cap');
      check(!probeTailContacts(true).length,'ear fringe through tail');
      check(!node('Wash tongue').visible,'tongue followed falling paw');
      if(world('ToeContact.L').y>.65){
        const skin=paw.matrixWorld.clone().multiply(bind);
        check(K.V(0,-1,0).transformDirection(skin).z<.20,'exposed pad on wash interruption '+code);
      }
      landed ||= key?.down;
    }
    if(key)check(landed && !key.down,'lost key on wash interruption');
    else cat.mouseButton(false,0);
  }
  function noseLick(kind,lead){
    reset();cat.test(kind);cat.step(lead);
    let curl=0,gap=Infinity;
    for(let i=0;i<36;i++){
      cat.step(1/60);
      const lift=morph('Tongue','Lick');
      if(node('Tongue').visible && lift>curl){
        curl=lift;gap=distance('Nose',posedVertices('Tongue'));
      }
    }
    check(curl>.94 && gap<.01 && !morph('Tongue','Lick'),kind+' nose lick '+curl+' gap '+gap);
  }
  function eat(kind){
    reset();cat.test(kind);cat.step(1.8);
    const plate=scene.getObjectByName('mealProp'),bone=plate.getObjectByName('Bone biscuit');
    const chew=kind==='chew';
    check(plate.visible && plate.userData.kind===(chew?'bone':'water'),kind+' prop');
    let lowest=Infinity,tilt=0,sipped=false;
    for(let i=0;i<25;i++){
      cat.step(1/30);contact(kind+' '+i);
      const lip=plate.worldToLocal(world('Mark.Mouth'));lowest=Math.min(lowest,lip.y);
      if(lip.y<.2){
        check(Math.hypot(lip.x,lip.z)<.14,'muzzle outside dish');
        const lower=posedVertices('Head Mesh').map(p=>plate.worldToLocal(p));
        check(lower.every(p=>p.y>.02 || Math.hypot(p.x,p.z)>.26),kind+' chin in the plate');
      }
      if(chew)tilt=Math.max(tilt,Math.abs(bone.rotation.z));
      else sipped||=plate.children[1].visible;
      check(Math.abs(plate.rotation.z)<.001,'tilted dish');
    }
    check(lowest>.105 && lowest<.19 && plate.userData.remaining<1,kind+' lip height '+lowest);
    check(chew?tilt>.28:sipped,kind+' missing pickup or lap');
  }
  async function palette(){
    reset();
    const def=K.cat.currentDefinition('Spaniel'),head=node('Head Mesh'),atlas=head.material.map;
    check(def.species==='dog' && def.silhouette==='spaniel','lost breed on export');
    const tiles=node('InkPawRig').userData.coatTiles;
    function tile(image,id){
      const [x,y,w,h]=tiles[id],canvas=document.createElement('canvas');
      canvas.width=w;canvas.height=h;
      canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h);
      return canvas.toDataURL();
    }
    const base=['Head','Nose','Torso','Ear.L','Foot.R'].map(id=>tile(atlas.image,id));
    async function update(colors,extra={}){
      const definition={...def,colors:{...def.colors,...colors},...extra};
      cat.options({coat:'custom',custom:{definition}});
      await art.pending;reset();
      check(root===art.mesh && K.cat.species==='dog','profile switched rigs');
      return head.material.map.image;
    }
    await update({});
    check(atlas===head.material.map,'unmodified import repainted the coat');
    const chest=await update({light:'#77e5cf'});
    check(tile(chest,'Torso')!==base[2] && tile(chest,'Foot.R')===base[4],'chest dye reached the paws');
    const retinted=await update({fur:'#965489',nose:'#273230',paw:'#edc7df'},{
      shape:{head:1.15,girth:1.11,ears:1.12,eyes:1.12,tail:1.25},
      parts:[{anchor:'leftEar',geometry:'sphere',color:'#ee974e',size:[.05,.05,.05]}],
    });
    for(const [i,id] of ['Head','Nose','Torso','Ear.L','Foot.R'].entries())
      check(tile(retinted,id)!==base[i],id+' pigment did not change');
    check(node('Nose').material.map===head.material.map,'nose kept its old texture');
    check(morph('Torso','Girth')>.3 && morph('Tail','Plume')>.5 && morph('Eye.L','EyeSize')>.6,'shape sliders');
    const pin=art.attachmentAnchors.leftEar.children[0];
    check(pin && pin.parent.parent.isBone,'missing ear accessory');
    const p=pin.getWorldPosition(K.V());cat.test('inkpawListen');cat.step(.6);
    check(pin.getWorldPosition(K.V()).distanceTo(p)>.015,'ear accessory detached');
    // Long locks on a small skull must still swing outside the wrists.
    // A broad plume needs to fit between the hock and the key it presses.
    for(const shape of [{head:.85,ears:1.5,girth:1.18,tail:1.5},{head:1.2,ears:.75,girth:.88,tail:.7}]){
      await update({},{shape:{...def.shape,...shape}});
      for(const [id,t] of [['board',1.6],['sleeping',2.7],['groom',1.54],['stretch',1.25]]){
        reset();cat.test(id);cat.step(t);clearance('profile '+id);
      }
      wake('resting',{input:'mouse'});
      wake('resting',{input:'pet'});
      space('108');
    }
    await update({},{shape:{...def.shape,head:1.2,ears:1.5,girth:1.18,tail:1.5}});
    breakWash(60,'KeyJ');
    breakWash(72,'F9');
    cat.options({coat:'spaniel',custom:{}});await art.pending;reset();
    check(head.material.map===atlas && !pin.parent && !morph('Tail','Plume'),'restore original coat');
  }
  renderer.render=()=>scene.updateMatrixWorld(true);
  try{
    check(K.cat.species==='dog' && art.fullFigure && art.id==='spaniel','dog runtime');
    check(art.hitRegion({object:node('Nose')})==='pet','nose hit');
    check(art.hitRegion({object:node('Tail')})==='drag','tail hit');
    for(const name of ['head','body','leftEar','rightEar','tail'])check(art.attachmentAnchors[name].parent.isBone,name+' socket');
    for(const hz of [24,60,120])for(const side of [-1,1])listen(hz,side);
    greeting();
    for(const id of ['inkpawLook','inkpawListen','inkpawLift','inkpawTail','music','yawn','resting','sleeping','sidelying','board','stretch','turnaround']){
      reset();
      const tip=world('TailContact'),ear=node('EarTip.L'),start=ear.quaternion.clone();
      if(id==='music')cat.setMusic({playing:true});else cat.test(id);
      let wag=0,fold=0,scent=0,pant=0,open=0,closed=0,tuck=0,gape=0;
      const duration=id==='turnaround'?8.5:['music','sleeping','sidelying','board','stretch','resting'].includes(id)?5:2;
      for(let i=0;i<duration*12;i++){
        cat.step(1/12);clearance(id+' '+i);
        wag=Math.max(wag,tip.distanceTo(world('TailContact')));
        fold=Math.max(fold,start.angleTo(ear.quaternion));
        scent=Math.max(scent,morph('Nose','Sniff'));
        if(node('Tongue').visible){
          pant=Math.max(pant,morph('Tongue','Loll'));
          gape=Math.max(gape,Math.min(morph('Mouth','Yawn'),morph('Tongue','Yawn')));
        }
        open=Math.max(open,morph('Mouth','Open'));closed=Math.max(closed,morph('Eye.L','Blink'));
        tuck=Math.max(tuck,morph('Ear.L Mesh','Tuck'));
      }
      if(id==='inkpawLook' || id==='inkpawListen')check(scent>.45 && fold>.06,id+' sniff or ear follow');
      if(['inkpawLift','inkpawTail','music'].includes(id))check(pant>.82 && wag>.23,id+' tongue or wag');
      if(id==='yawn')check(open>.88 && closed>.92 && !pant && gape>.87,'jaw, tongue and eyelids');
      if(['resting','sleeping','sidelying','board'].includes(id))check(tuck>.9 && closed>.92,id+' ears or lids');
    }
    for(const kind of ['resting','board','sleeping','sidelying'])wake(kind);
    for(const rollFrames of [38,90])wake('sleeping',{rollFrames});
    for(const input of ['mouse','Space'])wake('sleeping',{rollFrames:90,input});
    wake('resting',{input:'pet'});
    // A mouse press during the descent reverses a moving wrist.
    wake('sleeping',{interruptAt:60,input:'mouse'});
    wake('board',{interruptAt:86});
    for(const duration of [3,2.6])wash(duration);
    breakWash(72,'mouse');
    for(const hz of [24,60])for(const code of ['KeyJ','Enter'])breakWash(hz,code);
    // On a compact keyboard the moving wrists can meet as the dog
    // brings its paw down from the brow or back from the second lick.
    cat.options({deskKit:{layout:'61'}});
    breakWash(60,'KeyN');
    breakWash(72,'KeyJ',2.21);
    breakWash(120,'KeyU',2.82);
    cat.options({deskKit:{layout:'108'}});
    for(const id of ['chew','drink'])eat(id);
    noseLick('inkpawLook',1.1);noseLick('chew',6.16);
    const codes=DeskLayouts.build('108').rows.flat().map(([code])=>code).filter(code=>code && code!=='Space');
    check(codes.length===107,'108-key coverage');
    for(const code of [...codes,'mouse'])paws(code);
    for(const layout of ['61','68','84','87','98','104','108'])space(layout);
    // Both sides of the longer muzzle need room during the lift and
    // release. Resume a drag even during the brief hold after unlock.
    shieldEyes('topOffice',null,true);
    shieldEyes('cny','groom');
    shieldEyes('plaid','board');
    shieldEyes('topOffice','mouse',true);
    shieldEyes('none',null,false,120);
    cat.options({wardrobe:'none',collar:'none',persist:false});
    await palette();return stats;
  }finally{renderer.render=render;}
}

(async()=>{
  const asset=checkAsset();
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,340));});
    await page.addInitScript(()=>{let seed=241;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(async()=>{
      cat.freeze();cat.options({coat:'spaniel',privacy:false,inputMode:'exact',persist:false,wardrobe:'none',
        collar:'none',festival:false,musicEnabled:true,musicPhones:true,sleepAfter:300,deskKit:{layout:'108'},tune:{nightOn:false}});
      await K.cat.art.pending;if(K.cat.art.error)throw K.cat.art.error;
    });
    await page.evaluate(installContacts);
    const result=await page.evaluate(exercise);
    assert.deepEqual(errors,[]);console.log('English cocker spaniel',asset,result);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
