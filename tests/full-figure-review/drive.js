// Drive public CatPanel actions at the same 60 Hz fixed step used by cat.step.
window.beginReview = async function (scene) {
  let seed = 1709;
  Math.random = () => (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  cat.freeze(); cat.releaseInputs(); cat.reset();
  // A fresh native CatPanel defaults to rhythm mode. Use synthetic codes
  // in exact mode for switch measurements, without saving a preference.
  cat.options({coat:'inkpaw',inputMode:'exact',persist:false,deskKit:{layout:'108'},wardrobe:'none',festival:false,
    role:'both',sleepAfter:120,tune:{nightOn:false}});
  await K.cat.art.pending;
  const figure = K.cat.art.mesh;
  if(figure.name !== 'InkPawFullFigure') throw Error('Active full figure missing');
  const skins=[];
  figure.traverse(o=>{if(o.isSkinnedMesh && o.name!=='InkPawOutline')skins.push(o);});
  if(!skins.length) throw Error('Active full figure contains no skinned meshes');
  cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
  cat.step(.65);
  const px = point => { const p=point.clone().project(K.camera); return new THREE.Vector2((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2); };
  function actualSurface(target, side) {
    // Use animated positions of the actual GLB triangles. Skip triangles whose three
    // vertices have no distal forelimb influence on the striking side of the rig.
    const closest=K.V(), visited=[];
    let best=Infinity, bestMesh=null, bestPoint=null;
    for(const mesh of skins){
      const {geometry:g,skeleton:s}=mesh, pos=g.attributes.position, weights=g.attributes.skinWeight, joints=g.attributes.skinIndex;
      const distal=new Set(s.bones.map((bone,i)=>[bone.name,i]).filter(([name])=>name.endsWith('.'+side) && /(fore|paw|hand|carp|wrist|toe)/i.test(name)).map(([,i])=>i));
      if(!distal.size) continue;
      const points=[], marked=[];
      for(let i=0;i<pos.count;i++){
        const includes=[0,1,2,3].some(k=>distal.has(joints.array[4*i+k]) && weights.array[4*i+k]>.15);
        marked.push(includes);
        const point=K.V().fromBufferAttribute(pos,i);
        if(mesh.applyBoneTransform)mesh.applyBoneTransform(i,point);else mesh.boneTransform(i,point);
        points.push(mesh.localToWorld(point));
      }
      const index=g.index?.array, length=index?index.length:pos.count;
      let count=0;
      for(let i=0;i<length;i+=3){
        const [a,b,c]=index?[index[i],index[i+1],index[i+2]]:[i,i+1,i+2];
        if(!marked[a]&&!marked[b]&&!marked[c])continue;
        count++;
        new THREE.Triangle(points[a],points[b],points[c]).closestPointToPoint(target,closest);
        const d=target.distanceTo(closest);
        if(d<best){best=d;bestMesh=mesh.name;bestPoint=closest.clone();}
      }
      if(count)visited.push([mesh.name,count]);
    }
    return {worldDistance:bestPoint?best:null,pixels:bestPoint?px(bestPoint).distanceTo(px(target)):null,mesh:bestMesh,checked:visited};
  }
  const key=K.keyboard.resolve(scene),tipNames=['ToeContact.R','ToeContact.L'];
  if((scene==='F1'||scene==='Numpad1') && key?.code!==scene)throw Error('Missing 108-key switch '+scene);
  const tips=tipNames.map(n=>figure.getObjectByName(n));
  if(tips.some(t=>!t)) throw Error('Missing exported contact markers: '+tipNames.join(', '));
  const samples=window.reviewLog={scene,width:innerWidth,height:innerHeight,skins:skins.map(s=>s.name),frames:[]};
  const pelvis=skins.flatMap(s=>s.skeleton.bones).find(b=>b.name==='Pelvis');
  if(!pelvis)throw Error('No bound pelvis joint');
  const initialPelvis=pelvis.getWorldQuaternion(new THREE.Quaternion()).invert();
  const frames={F1:66,Numpad1:66,mouse:200,sleep:206,turn:505};
  let firstContact=false;
  window.reviewStep = n => {
    if(key){if(n===8)cat.key(scene,true); if(n===28)cat.key(scene,false);}
    if(scene==='mouse'){
      if(n===8){cat.mouseMove(-450,30);cat.mouseButton(true,0);}
      if(n===47)cat.mouseMove(1350,30);
      if(n===75)cat.mouseButton(false,0);
      if(n===84){cat.mouseMove(-1800,1400);cat.mouseButton(true,1);}
      if(n===113)cat.mouseButton(false,1);
    }
    if(scene==='sleep'){if(n===8)cat.sleepNow(); if(n===157)cat.key('KeyF',true);if(n===162)cat.key('KeyF',false);}
    if(scene==='turn' && n===8)cat.test('turnaround');
    cat.step(1/60);
    K.scene.updateMatrixWorld(true);
    const shown=skins.filter(o=>{let node=o;while(node){if(!node.visible)return false;node=node.parent;}return o.layers.test(K.camera.layers) && [].concat(o.material).some(m=>m.visible);});
    const row={n,visibleSkins:shown.length};
    if(key||scene==='mouse'){
      const target=key?K.keyboard.keyTop(key,K.V()):K.mouseProp.top(K.V());
      const paws=tips.map(t=>t.getWorldPosition(K.V()));
      row.target=px(target).toArray();row.toes=paws.map(p=>px(p).toArray());
      row.toeWorld=paws.map(p=>p.distanceTo(target));row.toePixels=paws.map(p=>px(p).distanceTo(px(target)));
      row.down=key?key.down:cat.state.mouseDown;
      if((key&&key.down&&!firstContact)||(scene==='mouse'&&[44,71,108].includes(n))){
        // Use the assigned hand at key contact, even if the other hand is closer.
        const paws=cat.inspect().paws;
        const index=key?[paws.L,paws.R].findIndex(p=>p.key===scene&&p.down):0;
        if(index===-1)throw Error('No paw pressed '+scene);
        row.strikingToe=tipNames[index];row.surface=actualSurface(target,index===0?'R':'L');
        firstContact=true;
      }
    }
    if(scene==='sleep'){row.asleep=cat.inspect().asleep;row.sleep=cat.inspect().sleep;}
    if(scene==='turn'){
      const rotation=pelvis.getWorldQuaternion(new THREE.Quaternion()).multiply(initialPelvis);
      const forward=K.V(0,0,1).applyQuaternion(rotation);
      row.pelvisYaw=Math.atan2(forward.x,forward.z)*180/Math.PI;
      row.pose=cat.inspect().pose;
      row.foreToes=tips.map(t=>t.getWorldPosition(K.V()).toArray());
      row.hindPaws=['R','L'].map(s=>figure.getObjectByName('HindPaw.'+s).getWorldPosition(K.V()).toArray());
    }
    samples.frames.push(row);
  };
  return frames[scene];
};true
