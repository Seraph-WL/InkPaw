// Full-volume Blender character, shared by the panel, wardrobe preview and capture views.
'use strict';
(() => {
  const {V,clamp,smooth,mix} = K;
  const Q = () => new THREE.Quaternion();
  const m4 = () => new THREE.Matrix4();
  const upright = V(0,1,0);
  // All requests resolve to local, bundled files. An obsolete selection can
  // be cancelled while reading bytes or superseded during image decoding.
  const localAsset=file=>(window.inkPawModelBase || 'pet-art/')+file;
  function readAsset(url,signal){
    if(signal.aborted)throw Error('Model selection changed');
    const read=()=>new Promise((resolve,reject)=>{
      const request=new XMLHttpRequest();
      request.open('GET',url);
      request.responseType='arraybuffer';
      const abort=()=>request.abort();
      signal.addEventListener('abort',abort,{once:true});
      request.onloadend=()=>signal.removeEventListener('abort',abort);
      request.onabort=()=>reject(new Error('Model selection changed'));
      request.onload=()=>request.response?.byteLength && (request.status===0 || request.status===200)
        ? resolve(request.response) : reject(new Error('InkPaw model resource status '+request.status));
      request.onerror=()=>reject(new Error('Could not read '+url));
      request.send();
    });
    // A desktop web view can restart while its local resource handler is
    // coming back up. Retry the read once, never an obsolete selection.
    return read().catch(async error=>{
      if(signal.aborted)throw error;
      await new Promise(resolve=>setTimeout(resolve,180));
      if(signal.aborted)throw error;
      return read();
    });
  }
  async function loadPigments(id,signal){
    const data=await readAsset(localAsset('figures/'+id+'.coat.png'),signal);
    const image=new Image();
    const canvas=document.createElement('canvas');
    image.src=URL.createObjectURL(new Blob([data],{type:'image/png'}));
    try{
      await image.decode();
      if(signal.aborted)throw Error('Model selection changed');
      canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(image,0,0);
      return ctx.getImageData(0,0,canvas.width,canvas.height).data;
    }finally{
      canvas.width=canvas.height=0;
      URL.revokeObjectURL(image.src);
      image.removeAttribute('src');
    }
  }
  // Decode the embedded PNG directly from the GLB. Fetching a blob URL is
  // outside the panel's connect-src policy. GLTFLoader still owns the sampler,
  // orientation and local image URL used by the fallback on older WebKit.
  function embeddedAtlas(parser,own){
    const fallback=new THREE.TextureLoader(parser.options.manager);
    parser.textureLoader=fallback;
    return {
      name:'InkPawEmbeddedAtlas',
      loadTexture(index){
        const image=parser.json.images?.[parser.json.textures[index].source];
        if(image?.mimeType!=='image/png' || image.bufferView==null)return null;
        return parser.loadTextureImage(index,image,{
          load(url,accept,progress,reject){
            // r128 revokes the embedded URL on success only. A stale
            // decode can still fail after another character has arrived.
            const useImage=()=>fallback.load(url,texture=>{
              const decoded=texture.image;
              texture.addEventListener('dispose',()=>decoded?.removeAttribute?.('src'));
              own(texture);
              accept(texture);
            },progress,error=>{
              URL.revokeObjectURL(url);reject(error);
            });
            if(typeof createImageBitmap!=='function' || !window.ImageBitmap?.prototype.close)return useImage();
            parser.getDependency('bufferView',image.bufferView)
              .then(data=>createImageBitmap(new Blob([data],{type:image.mimeType}),
                {premultiplyAlpha:'none',colorSpaceConversion:'none'}))
              .then(bitmap=>{
                const texture=new THREE.Texture(bitmap);
                // A discarded selection can finish decoding without ever
                // appearing. Its disposal follows the same path as a switch.
                texture.addEventListener('dispose',()=>bitmap.close());
                texture.needsUpdate=true;
                own(texture);
                accept(texture);
              },useImage);
          }
        });
      }
    };
  }
  async function loadFigure(id,signal){
    const file=id==='inkpaw'?'inkpaw-full.glb':'figures/'+id+'.glb';
    const bytes=await readAsset(window.inkPawModelURL || localAsset(file),signal);
    if(signal.aborted)throw Error('Model selection changed');
    // Texture decoding and scene construction run independently. Until a
    // scene is delivered, no mesh owns these bitmaps. Closing them here
    // also covers a late decode after a different dependency failed.
    const loader = new THREE.GLTFLoader(), unclaimed=new Set();
    let failed=false;
    loader.register(parser=>embeddedAtlas(parser,texture=>{
      if(failed)texture.dispose();
      else unclaimed.add(texture);
    }));
    try{
      const result=await new Promise((resolve,reject)=>loader.parse(bytes,'',resolve,reject));
      if(!result?.scene)throw Error('Missing model scene');
      return result.scene;
    }catch(error){
      failed=true;
      for(const texture of unclaimed)texture.dispose();
      throw error;
    }finally{
      unclaimed.clear();
    }
  }

  function disposeScene(scene){
    const resources=new Set();
    scene.traverse(node=>{
      if(!node.isMesh)return;
      resources.add(node.geometry);
      if(node.skeleton)resources.add(node.skeleton);
      for(const mat of [].concat(node.material)){
        resources.add(mat);
        for(const value of Object.values(mat))if(value?.isTexture)resources.add(value);
      }
    });
    for(const resource of resources)resource.dispose?.();
  }

  function buildFigure(scene,body,hats,collar,id) {
    const root = new THREE.Group();
    root.name='InkPawFullFigure';
    root.add(scene);
    root.updateMatrixWorld(true);
    const nodes=new Map(), bones=[], surfaces=[], textures=new Set();
    scene.traverse(o=>{
      if(o.userData.name)o.name=o.userData.name;

      if(o.isBone)bones.push(o);
      if(o.isMesh)surfaces.push(o);
    });
    const boneNames=new Set(bones.map(b=>b.name));
    scene.traverse(o=>{
      if(o.isMesh && boneNames.has(o.name))o.name+=' Mesh';
      nodes.set(o.name,o);
    });
    const req=name=>{
      const node=nodes.get(name);
      if(!node)throw Error('Missing InkPaw rig node '+name);
      return node;
    };
    const original=new Map(bones.map(b=>[b,{p:b.position.clone(),q:b.quaternion.clone(),
      world:b.getWorldQuaternion(Q()),at:b.getWorldPosition(V())}]));
    for(const mesh of surfaces){
      mesh.frustumCulled=false;
      const geo=mesh.geometry;
      geo.boundingBox=null;
      geo.computeBoundingSphere();
      geo.boundingSphere.radius+=3; // r128 otherwise rejects ray hits outside the bind silhouette.
      for(const mat of [].concat(mesh.material)){
        for(const texture of [mat.map,mat.emissiveMap])if(texture){texture.encoding=THREE.LinearEncoding;textures.add(texture);}
        mat.needsUpdate=true;
      }
    }
    const rig=req('InkPawRig');
    const character=K.catCoatArt.performance(id);
    const stance=rig.userData.portraitStance;
    const stout=smooth(.935,1.072,stance?.chest??1);
    const [tuck,bend,hook,uncoil]=character?.curl??[0,0,0,0];
    const motion=rig.userData.species==='spaniel' || id==='spaniel'
      ? K.spanielMotion?.({rig,root,req,original,faceMorph}) : null;
    const gestures=new Map(Object.entries(rig.userData.inkpawActions||{}).map(([name,clip])=>[
      name,{duration:clip.duration,tracks:Object.entries(clip.tracks).map(([joint,track])=>({
        bone:req(joint),axis:V().fromArray(track.axis),angle:track.angle,beats:track.beats
      }))}
    ]));
    const gestureStart=Q(),gestureEnd=Q(),gestureRotation=Q(),gestureScale=V();
    let previousGesture=null,returnAt=0;
    const outgoing=new Map();
    // Continue a short flick or a Blender sweep underneath a new contact.
    // A key can arrive between any two beats, including the widest swing.
    const tailFade=.27;
    let tailAct=null,tailReleased=null;
    function beginGestureFrame(f){
      const busy=f.paws.L.down || f.paws.R.down || f.state.mouseDown || f.lie>=.03;
      const clip=busy ? null : gestures.get(f.state.act?.kind);
      const act=clip ? f.state.act : null;
      if(!motion){
        const sweep=f.state.act?.kind==='tail' || act?.kind==='inkpawTail';
        if(sweep){
          tailAct=f.state.act;
          tailReleased=null;
        }else if(tailAct){
          tailReleased??=f.t-f.dt;
          if(f.t>=tailReleased+tailFade || f.t>=tailAct.t0+tailAct.dur)tailAct=null;
        }
      }
      if(act!==previousGesture && (previousGesture || outgoing.size)){
        returnAt=f.t-f.dt;
        // Capture the displayed pose before resetting the rig. A second switch
        // during this fade includes the joints still returning from the first.
        // The feline sweep fades before the key solve below. Applying the
        // outgoing track again would pull the tip off the moving key.
        const tailOnly=!motion && previousGesture?.kind==='inkpawTail';
        const last=tailOnly ? null : gestures.get(previousGesture?.kind);
        const planted=previousGesture?.kind==='inkpawLift' &&
          f.t-previousGesture.t0>=last.duration-.08;
        for(const {bone} of last?.tracks || []){
          if(planted && /^(Scapula|Fore)/.test(bone.name))continue;
          if(!outgoing.has(bone))outgoing.set(bone,{position:V(),rotation:Q()});
        }
        for(const [bone,from] of outgoing){
          if(bone.matrixAutoUpdate)bone.updateMatrix();
          bone.matrix.decompose(from.position,from.rotation,gestureScale);
        }
      }
      // A physical contact takes priority over the authored pose. The
      // wrist travels from its displayed position via the normal reach IK.
      if(f.paws.L.down || f.paws.R.down || f.state.mouseDown || f.space>0){
        for(const bone of outgoing.keys()){
          if(/^(Scapula|Fore|Tail)/.test(bone.name))outgoing.delete(bone);
        }
      }
      previousGesture=act;
      return clip;
    }
    function applyGesture(clip,act,t,amplitude=1){
      const age=t-act.t0;
      const fade=smooth(0,.15,age)*smooth(0,.15,clip.duration-age);
      const lifting=act.kind==='inkpawLift';
      const airborne=lifting?smooth(.30,.66,age)*smooth(.34,.70,clip.duration-age):0;
      for(const {bone,axis,angle,beats} of clip.tracks){
        const weight=lifting && /^(Scapula|Fore)/.test(bone.name)?airborne:fade;
        let i=0;
        while(i+4<beats.length && age>beats[i+2])i+=2;
        const u=smooth(beats[i],beats[i+2],age);
        gestureStart.setFromAxisAngle(axis,angle*amplitude*beats[i+1]);
        gestureEnd.setFromAxisAngle(axis,angle*amplitude*beats[i+3]);
        // Blender interpolates quaternion components before normalization.
        gestureRotation.set(mix(gestureStart.x,gestureEnd.x,u),mix(gestureStart.y,gestureEnd.y,u),
          mix(gestureStart.z,gestureEnd.z,u),mix(gestureStart.w,gestureEnd.w,u)).normalize();
        if(!bone.matrixAutoUpdate){
          // Crossfade the solved desk contact into the authored FK limb and back.
          const rest=original.get(bone);
          bone.matrix.decompose(bone.position,bone.quaternion,gestureScale);
          bone.position.lerp(rest.p,weight);
          bone.quaternion.slerp(gestureStart.copy(rest.q).multiply(gestureRotation),weight);
          bone.matrixAutoUpdate=true;
        }else bone.quaternion.multiply(gestureRotation);
        if(lifting && bone.name==='Scapula.L'){
          // Lift the blade before swinging the toes over the high row.
          const phase=Math.min(age+.04,clip.duration-age);
          const rise=.107*smooth(.085,.445,phase)*(1-smooth(.45,.73,phase));
          bone.parent.getWorldQuaternion(qa);
          bone.position.addScaledVector(p1.copy(upright).applyQuaternion(qa.invert()),rise);
        }
      }
    }
    function releaseGesture(t){
      // Rotating both elbow and shoulder moves the raised paw fastest
      // early in the return. Ease into that long arc before settling.
      const phase=clamp((t-returnAt)/.20,0,1);
      const blend=phase**1.45;
      if(blend===1)outgoing.clear();
      for(const [bone,from] of outgoing){
        // A returning foreleg already has a new contact solution in its matrix.
        if(!bone.matrixAutoUpdate)bone.matrix.decompose(bone.position,bone.quaternion,gestureScale);
        bone.matrixAutoUpdate=true;
        bone.position.lerp(from.position,1-blend);
        bone.quaternion.slerp(from.rotation,1-blend);
      }
    }
    const pelvis=req('Pelvis'), spine=req('Spine'), chest=req('Chest'), neck=req('Neck'), head=req('Head');
    const eyePin=req('Mark.Eyes'), mouth=req('Mark.Mouth'), crown=req('Mount.Crown'), band=req('Mount.Collar'), bib=req('Mount.Bib');
    // Eye and lip markers share head space. Account for the muzzle
    // beyond the usual wrist clearance without a breed-specific offset.
    const snout=Math.max(0,mouth.position.z-eyePin.position.z-.14);
    const tail=Array.from({length:5},(_,i)=>req('Tail.0'+(i+1))),tailTip=req('TailContact');
    const limbRest={readyKey:null,fromWash:false,fromWake:false,fromKey:false,knead:0,rising:0,keyLoad:0,toyReach:0,toyDecay:0,clearTail:0,flex:0,pressure:0,padYaw:0,padPitch:0,brace:0,key:null,strikeTime:-Infinity,
      mode:'home',age:0,quietReturn:false,fromMouse:false,freeReach:false,fromTap:false,keyLead:1,cover:0,shielding:0,wash:0,washPhase:0};
    const limbs=['R','L'].map((side,i)=>{
      const upper=req('ForeUpper.'+side),lower=req('ForeLower.'+side),paw=req('ForePaw.'+side),toe=req('ToeContact.'+side);
      const sole=toe.getWorldPosition(V()),p=original.get(paw).at;
      return {side:i?'R':'L',sign:i?1:-1,scapula:req('Scapula.'+side),fold:req('ElbowFold.'+side),upper,lower,paw,toe,fur:req('Foreleg.'+side),bind:sole,offset:sole.clone().sub(p),
        lenA:original.get(upper).at.distanceTo(original.get(lower).at),lenB:original.get(lower).at.distanceTo(p),
        ...limbRest,goal:V(),home:V(),from:V(),last:V()};
    });
    const hindLimbs=['R','L'].map((side,i)=>{
      const [upper,lower,paw]=['HindUpper','HindLower','HindPaw'].map(name=>req(name+'.'+side));
      const thigh=original.get(upper).at,knee=original.get(lower).at,heel=original.get(paw).at;
      const a=thigh.distanceTo(knee),b=knee.distanceTo(heel);
      // Keep some stifle flexion even when the opposite hind paw is airborne.
      const maxSpan=Math.sqrt(a*a+b*b-2*a*b*Math.cos(163*Math.PI/180));
      return {upper,lower,paw,side:i?1:-1,a,b,maxSpan};
    });
    const deskShade=K.contactShade(root,[
      [pelvis,.422,.854,.27],[chest,.525,.652,.18],
      ...hindLimbs.map(leg=>[leg.paw,.221,.368,.30]),
      ...limbs.map((leg,i)=>[leg.toe,.026,.27,.31,K.keyboard.shadePaws[i]]),
      [tailTip,.097,.247,.19,K.keyboard.shadePaws[2]]
    ]);
    const zero=V(),p1=V(),p2=V(),p3=V(),dir=V(),pole=V(),elbow=V(),wrist=V(),shoulder=V();
    const qa=Q(),qb=Q(),angles=new THREE.Euler(),matrix=m4(),inverse=m4(),rotation=Q(),scale=V(1,1,1);
    const bindC=V().lerpVectors(limbs[0].bind,limbs[1].bind,.5);
    // Blender sculpts the welded body before splitting the UV panels.
    // Only gestures driven by interaction need live offsets.
    const restingCoat=surfaces.filter(m=>/^(Torso|Tail|Haunch\.[LR]|Foreleg\.[LR])$/.test(m.name));
    const alongBack=V(0,.835,.55).normalize();
    let settled=0;
    for(const mesh of restingCoat){
      const g=mesh.geometry, pos=g.attributes.position;
      g.morphAttributes.position ||= [];
      g.morphTargetsRelative=true;
      // updateMorphTargets rebuilds the dictionary from attribute names.
      // The GLB loader kept the artist names only in the old dictionary.
      for(const [key,index] of Object.entries(mesh.morphTargetDictionary||{})){
        g.morphAttributes.position[index].name=key;
      }
      if(mesh.name==='Tail'){
        const grow=g.morphAttributes.position[mesh.morphTargetDictionary.Plume];
        const pressed=grow.clone();
        pressed.name='Press';
        for(let i=0;i<pos.count;i++){
          const {x,y,z}=p1.fromBufferAttribute(grow,i);
          // Leave the outside of the brush full as the inner coat bends
          // around the haunch, tapering to the planted tip.
          const out=smooth(.008,.042,-z)*smooth(.27,.36,pos.getY(i))*(1-smooth(.49,.75,pos.getY(i)));
          pressed.setXYZ(i,x*(out-1),y*(out-1),z*(out-1));
        }
        g.morphAttributes.position.push(pressed);
        if(!motion){
          const fan=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
          fan.name='Fan';fan.setUsage(THREE.DynamicDrawUsage);
          g.morphAttributes.position.push(fan);
        }
      }else if(!motion){
        // Reserve the turn around the hip when widening a cat. Use the
        // same field on both sides of the seam between flank and thigh.
        const girth=g.morphAttributes.position[mesh.morphTargetDictionary.Girth];
        if(girth)for(let i=0;i<pos.count;i++){
          const keep=1-.44*smooth(.07,.34,-pos.getZ(i))*(1-smooth(.48,.65,pos.getY(i)));
          girth.setX(i,girth.getX(i)*keep);
        }
      }
      // All five panels share this field along the UV seams at the
      // shoulders and hips. Fade it to zero above the forearm.
      if(mesh.name!=='Tail'){
        const front=mesh.name.startsWith('Foreleg.');
        const rise=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
        const gather=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
        // Keep a soft arch behind the shoulders as the chest and pelvis
        // fold together. Use one bind-space field across all five panels.
        const mantle=stance && new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
        if(mantle)mantle.name='Mantle';
        rise.name='Stand';
        gather.name='Gather';
        for(let i=0;i<pos.count;i++){
          const {x,y,z}=p1.fromBufferAttribute(pos,i);
          const hock=original.get(hindLimbs[x>0?1:0].paw).at;
          const near=smooth(.04,.36,Math.abs(x));
          const shoulder=front?smooth(.61,.81,y):1;
          // Tuck the flanks while the wrists fold and the hind feet
          // still support an upright pelvis. Keep the breast clear.
          const free=shoulder*smooth(.08,.48,y)*(1-smooth(.98,1.52,y))*(1-smooth(-.16,.25,z));
          gather.setXYZ(i,-.221*x*free,.024*free,-.235*(z+.22)*free);
          // Draw the seated coat off the ankles and carry its fullness
          // over the back. Cats need a channel for the upright tail.
          const thigh=front?0:(1-smooth(.13,.69,y))*(1-smooth(-.05,.16,z));
          const arch=shoulder*smooth(.13,.64,y)*(1-smooth(1.04,1.61,y))*(1-smooth(-.21,.06,z));
          const channel=smooth(.21,.57,-z)*smooth(.09,.38,Math.abs(x))*smooth(.46,.87,y);
          if(mantle){
            const body=smooth(.31,.84,y)*(1-smooth(1.12,1.53,y));
            // Keep the lateral turn free for the plume when the
            // reaching shoulder puts more load over the planted hip.
            const sweepCover=smooth(.34,.57,Math.abs(x))*smooth(.56,.90,y)*smooth(.10,.30,-z);
            const back=body*(1-smooth(-.27,.12,z))*(1-Math.max(.56*channel,sweepCover));
            mantle.setXYZ(i,.143*x*back,.071*back,-.108*back);
          }
          if(stance){
            // Unfold each hock under the pelvis. Carry the seated coat
            // into the arch of the back and keep a hollow for the tail
            // without widening the patella or sharpening the shoulder.
            const back=arch*(.71+.29*stout);
            const roll=smooth(.07,.29,y)*(1-smooth(.49,.708,y))*(1-smooth(-.65,-.42,z));
            const flank=smooth(.21,.59,Math.abs(x))*smooth(.10,.66,y)*(1-smooth(.76,1.23,y));
            const taper=1-smooth(-.22,.07,z);
            const withers=smooth(.83,1.12,y)*(1-smooth(1.12,1.49,y));
            // Opposing legs pass close together on a diagonal step.
            // Yield on the inside of the coat below the panel seam.
            const knee=smooth(.16,.31,Math.abs(x))*smooth(.32,.59,y)*(1-smooth(.66,.749,y));
            const gap=front ? -.081*(1-smooth(.07,.29,z)) : .116*smooth(-.19,.08,z);
            // Roll the outer edge of the seated thigh under the loin.
            // Carry that volume up the middle of the back. A uniform
            // lift leaves a flat shelf visible halfway through a step.
            const loin=smooth(.404,.73,y)*(1-smooth(.71,1.138,y))*(1-smooth(-.47,-.13,z));
            const crest=smooth(.97,1.13,y)*(1-smooth(1.14,1.43,y))*(1-smooth(-.40,-.15,z));
            const side=smooth(.24,.63,Math.abs(x));
            const rim=side*smooth(.18,.50,y)*(1-smooth(.52,.83,y))*smooth(.31,.79,-z);
            // Let the shin unfold all the way to the planted ankle.
            const ankle=near*(1-smooth(.07,.37,y))*thigh;
            const shin=front?0:near*smooth(-.215,-.01,z)*smooth(.08,.245,y)*(1-smooth(.58,.688,y));
            const shinArc=smooth(.266,.52,y);
            const fold=smooth(.16,.55,Math.abs(x))*smooth(.065,.29,y)*(1-smooth(.61,.94,y))*(1-smooth(-.12,.045,z));
            const width=-.094*fold+.132*back-.117*flank*taper-.173*back*withers-.09*rim+.08*loin*(1-1.56*side);
            rise.setXYZ(i,(hock.x-x)*(.224*near*thigh+.18*ankle)+x*width,
              (.167-.038*near)*thigh+(.232+.043*(1-stout)*(1-side))*back*(1-.15*channel)
                +(.142-.145*side)*loin-(.008+.028*stout)*crest-.103*rim-.046*ankle+shin*(-.062+.151*shinArc),
              (hock.z-z)*.330*thigh-.260*back*(1-.21*channel)-gap*knee
                -.058*roll+.082*rim-.046*ankle-shin*(.014+.041*shinArc));
          }else{
            const crest=arch*(motion?1.81:1.24*(1-.74*channel));
            const rump=motion?smooth(.45,.95,y):1;
            rise.setXYZ(i,(hock.x-x)*near*.34*thigh+(motion?.103:.081)*x*crest,
              (.193-.043*near)*thigh+(motion?.054:.077)*crest,(hock.z-z)*.45*thigh-(.053+.095*rump)*crest);
          }
        }
        g.morphAttributes.position.push(rise,gather);
        if(mantle)g.morphAttributes.position.push(mantle);
      }
      // Round the two lower corners of the axilla as the forearm folds
      // up. Use the same bind-space field on both banks of the welded seam.
      if(mesh.name==='Torso'||mesh.name.startsWith('Foreleg.')){
        const lift=new THREE.Float32BufferAttribute(new Float32Array(pos.count*3),3);
        const arm=limbs.find(leg=>mesh.name==='Foreleg.'+leg.paw.name.slice(-1));
        const wrist=arm && original.get(arm.paw).at;
        for(let i=0;i<pos.count;i++){
          const {x,y,z}=p1.fromBufferAttribute(pos,i);
          // Curl the digits separately from the wrist. The centre toes
          // lead the outside toes, rounding the dorsal silhouette.
          if(wrist && y<wrist.y){
            const turn=-.46*(1-smooth(.05,wrist.y,y));
            const dy=y-wrist.y,dz=z-wrist.z;
            const arch=1-smooth(.008,.145,Math.abs(x-arm.bind.x));
            lift.setXYZ(i,0,dy*(Math.cos(turn)-1)-dz*Math.sin(turn)-.028*arch*(1-smooth(.05,.17,y)),
              dy*Math.sin(turn)+dz*(Math.cos(turn)-1));
            continue;
          }
          const lateral=smooth(.19,.42,Math.abs(x));
          const under=smooth(.79,.81,y)*(1-smooth(.88,1.13,y));
          const socket=under*(1-smooth(.095,.27,z))*smooth(-.36,-.13,z);
          const curl=smooth(.79,.81,y)*(1-smooth(.81,.87,y));
          lift.setXYZ(i,-Math.sign(x)*socket*(.055+.078*lateral),
            socket*(.088+.056*lateral+.070*curl),socket*.060*curl);
        }
        lift.name='Shield';
        g.morphAttributes.position.push(lift);
      }
      // Fur compresses just inside the loaded elbow. Keep the sternum,
      // pelvis and opposite flank in place as the reaching shoulder glides.
      if(mesh.name==='Torso'){
        K.tuckedFur(mesh,rig.userData.coatTiles.Torso,id);
        for(const hand of [1,-1]){
          const fold=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
          fold.name=hand>0?'Brace.L':'Brace.R';
          for(let i=0;i<pos.count;i++){
            const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
            const span=smooth(.04,.32,y)*(1-smooth(.68,1.06,y));
            const inside=smooth(-.32,.04,x*hand);
            const center=smooth(-.54,-.205,z);
            const dent=span*inside*center;
            // Long bib hairs fold up over a returning wrist, particularly
            // on diagonal reaches with the other paw gripping the mouse.
            const ruff=(id==='ragdoll'||id==='maine') ?
              dent*smooth(.47,.74,y)*(1-smooth(.86,1.02,y))*smooth(.07,.33,z) : 0;
            fold.setXYZ(i,-hand*.034*dent,.061*ruff,-.251*dent-.038*ruff);
          }
          g.morphAttributes.position.push(fold);
        }
      }
      if(mesh.name.startsWith('Foreleg.')){
        // Both rigs bind the sole to just the carpus and the lower foreleg.
        // Reuse one relative target per paw for pressure and recoil. The
        // coat and outline share it, and geometry.dispose owns the buffer.
        const leg=limbs.find(l=>l.fur===mesh);
        K.sleeveFold(mesh,rig.userData.coatTiles['Axilla.'+mesh.name.slice(-1)]);
        if(stance){
          // The paired wrists lean in above the toes while planted.
          // Release that fold before a paw turns in to wash the cheek.
          const cuff=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
          cuff.name='Cuff';
          // Put back the depth lost when the rounded wrist bends away from the chest.
          const wristFur=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
          wristFur.name='Carpus';
          for(let i=0;i<pos.count;i++){
            const y=pos.getY(i),outside=smooth(-.085,.076,(pos.getX(i)-leg.bind.x)*leg.sign);
            const bend=smooth(.137,.206,y)*(1-smooth(.213,.434,y));
            const brace=smooth(.301,.558,y)*(1-smooth(.65,.75,y));
            const inner=(.020+.76*stance.inset)*bend+(.014+.69*stance.inset)*brace;
            const round=smooth(.127,.206,y)*(1-smooth(.205,.422,y));
            const elbow=.031*smooth(.69,.786,y)*(1-smooth(.786,.805,y));
            cuff.setX(i,leg.sign*mix(elbow-inner,.020*round-.004*brace,outside));
            const fill=smooth(.118,.208,y)*(1-smooth(.235,.615,y));
            const dx=pos.getX(i)-leg.bind.x-leg.sign*(.054*smooth(.23,.58,y)-.009);
            const dz=pos.getZ(i)-(.326-.255*y);
            const roundElbow=smooth(.46,.69,y)*(1-smooth(.71,.79,y))*(1-outside);
            wristFur.setXYZ(i,.285*fill*dx-.055*leg.sign*roundElbow,0,.74*fill*dz);
          }
          g.morphAttributes.position.push(cuff,wristFur);
        }
        const {skinWeight,skinIndex}=g.attributes;
        const {boneInverses,bones}=mesh.skeleton;
        const paw=bones.indexOf(leg.paw),lower=bones.indexOf(leg.lower);
        const buffer=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
        buffer.setUsage(THREE.DynamicDrawUsage);
        buffer.name='Sole';
        const sole=leg.sole={buffer,slot:g.morphAttributes.position.push(buffer)-1,ids:[],weights:[],
          paw:boneInverses[paw].clone().multiply(mesh.bindMatrix),
          lower:boneInverses[lower].clone().multiply(mesh.bindMatrix),
          fold:boneInverses[bones.indexOf(leg.fold)].clone().multiply(mesh.bindMatrix)};
        // A stretching cat loads the span between the lower arm and the
        // first ring blended onto the elbow. Include both ends of that span.
        for(let i=0;i<pos.count;i++)if(pos.getY(i)-leg.bind.y<(motion?.45:.57)){
          let w=0;
          for(let k=i*4;k<i*4+4;k++)if(skinIndex.array[k]===lower)w+=skinWeight.array[k];
          sole.ids.push(i);sole.weights.push(w);
        }
      }
      mesh.updateMorphTargets();
      mesh.material=mesh.material.clone();
      mesh.material.morphTargets=true;
    }
    // Build the outline bounds after all coat shape keys have been registered.
    const disposeOutline=K.figureOutline(rig,surfaces,()=>{
      const anchor=K.shopItems?.outfitAnchor,item=anchor?.children[0];
      if(anchor?.visible && item?.visible)return garments.get(item)?.silhouette;
    });
    const torso=req('Torso');
    torso.userData.coatTile=rig.userData.coatTiles.Torso;
    // Three r128's CPU boneTransform skips shape keys. Both the garment
    // solver and the projected bounds need the same surface as the GPU.
    const bent=V(),displacement=V(),boneMatrix=m4();
    function posedPoint(i,out){
      const weights=this.morphTargetInfluences;
      const {attributes,morphAttributes}=this.geometry;
      let moved=false;
      for(let k=0;weights && k<weights.length;k++){
        if(!weights[k])continue;
        if(!moved)bent.fromBufferAttribute(attributes.position,i);
        moved=true;
        bent.addScaledVector(displacement.fromBufferAttribute(morphAttributes.position[k],i),weights[k]);
      }
      if(!moved)bent.fromBufferAttribute(attributes.position,i);
      bent.applyMatrix4(this.bindMatrix);
      out.setScalar(0);
      const {bones,boneInverses}=this.skeleton;
      for(let j=4*i;j<4*i+4;j++){
        const weight=attributes.skinWeight.array[j];
        if(!weight)continue;
        const id=attributes.skinIndex.array[j];
        boneMatrix.multiplyMatrices(bones[id].matrixWorld,boneInverses[id]);
        out.addScaledVector(displacement.copy(bent).applyMatrix4(boneMatrix),weight);
      }
      return out;
    }
    torso.boneTransform=function(i,out){return posedPoint.call(this,i,out).applyMatrix4(this.bindMatrixInverse);};
    // Solve in the tilted keyboard's frame without moving the toe contact,
    // changing key travel or disturbing the authored wrist rotation.
    const boardSpace=m4(),solePaw=m4(),soleLower=m4(),soleFold=m4(),skin=m4(),toBind=new THREE.Matrix3();
    const padPoint=V(),onBoard=V(),padTip=V(),soleShift=V(),otherPad=V();
    function fitSole(leg,active,fullPad,boardNap){
      const {fur,sole}=leg,weights=fur.morphTargetInfluences;
      weights[sole.slot]=0;
      if(!active){
        // A nap starts before the arms move. Keep the fold while the paw
        // bears weight, and unfold as it actually leaves the keyboard lip.
        if(sole.parked && K.keyboard.group.visible){
          homePad(leg,padPoint);
          leg.toe.getWorldPosition(padTip);
          const dz=padTip.z-padPoint.z;
          const travel=Math.hypot(padTip.y-padPoint.y,dz);
          const forward=smooth(0,.024,dz);
          weights[sole.slot]=1-smooth(.012+.056*forward,.112+.066*forward,travel);
        }
        return;
      }
      // Reuse the settled fold on the rear lip through breathing and blinks.
      const parked=leg.mode==='home' && leg.age>.45 && !leg.brace && !leg.slamGrip && !fullPad &&
        Math.abs(leg.padPitch)+Math.abs(leg.padYaw)<.001;
      const girth=weights[fur.morphTargetDictionary.Girth]||0;
      if(parked && sole.parked && girth===sole.girth){weights[sole.slot]=1;return;}
      sole.parked=false;
      const board=K.keyboard,space=board.resolve('Space');
      board.keyTop(space,padPoint);
      boardSpace.copy(board.group.matrixWorld).invert();
      const roof=padPoint.applyMatrix4(boardSpace).y+space.depth;
      leg.toe.getWorldPosition(padTip).applyMatrix4(boardSpace);
      // On a return from the lower mouse, wait for the outside of
      // the paw to reach the nearest edge of the case.
      const overCase=leg.fromMouse ? smooth(-.22,-.125,padTip.x+.5*board.width) : 1;
      const press=overCase*(1-smooth(.044,.155,padTip.y-roof));
      // Adjacent key centres can be closer than the width of a paw.
      // Part the facing fur at their midpoint in keyboard space, leaving
      // both planted toe centres and the stroke timing untouched.
      let seam=0,pressure=0;
      if(!motion && leg.mode==='key'){
        const other=leg===limbs[0]?limbs[1]:limbs[0];
        if(other.mode==='key'){
          other.toe.getWorldPosition(otherPad).applyMatrix4(boardSpace).sub(padTip);
          const lift=Math.abs(otherPad.y);
          otherPad.y=0;
          const length=otherPad.length();
          if(length>.05 && length<.405 && lift<.24){
            otherPad.multiplyScalar(1/length);
            seam=length*.5-.004;
            pressure=(1-smooth(.33,.405,length))*(1-smooth(.162,.24,lift));
          }
        }
      }
      if(!press && !seam)return;

      // Retract the digits before lowering onto the case. A rising switch
      // supports the pad until it clears the bevel on the return stroke.
      const edge=padTip.z+.5*board.depth;
      const rest=1-smooth(.041,.079,edge);
      const drop=rest*(1-smooth(.016,.040,edge));
      const settled=drop*(1-smooth(.002,.105,Math.abs(leg.padPitch)+Math.abs(leg.padYaw)));
      const key=leg.key;
      const gap=key?padTip.distanceTo(padPoint.set(key.x,roof-key.depth,key.z)):1;
      const sink=key?Math.max(0,Math.min(key.depth,roof-padTip.y))*(1-smooth(.001,.018,gap)):0;
      // On release lift the whole sole with its centre. Leaving the
      // heel at switch height folds the underside back through the toes.
      const support=Math.max(roof,padTip.y);
      const contact=support+.001-sink;
      const halfWidth=.0525*(key?.w||1);
      const width=.722+.137*smooth(.0525,.090,halfWidth);

      solePaw.multiplyMatrices(boardSpace,leg.paw.matrixWorld).multiply(sole.paw);
      soleLower.multiplyMatrices(boardSpace,leg.lower.matrixWorld).multiply(sole.lower);
      const a=solePaw.elements,b=soleLower.elements,m=skin.elements;
      const bend=smooth(.14,.74,a[6]),length=Math.hypot(a[0],a[2]);
      const xx=a[0]/length,xz=a[2]/length;
      const base=fur.geometry.attributes.position,shapes=fur.geometry.morphAttributes.position;
      const across=fullPad && edge>.09;
      const brace=across && !motion && !boardNap;
      if(brace)soleFold.multiplyMatrices(boardSpace,leg.fold.matrixWorld).multiply(sole.fold);
      for(let k=0;k<sole.ids.length;k++){
        const i=sole.ids[k],w=sole.weights[k],by=base.getY(i)-leg.bind.y;
        const elbow=by>=.45;
        if(elbow ? !brace : !boardNap && !across && !seam && by>=.206){
          sole.buffer.setXYZ(i,0,0,0);
          continue;
        }
        padPoint.fromBufferAttribute(base,i);
        for(let j=0;j<weights.length;j++)if(weights[j])
          padPoint.addScaledVector(soleShift.fromBufferAttribute(shapes[j],i),weights[j]);
        const from=elbow?soleFold.elements:a;
        for(let j=0;j<16;j++)m[j]=mix(from[j],b[j],w);
        const {x,y,z}=onBoard.copy(padPoint).applyMatrix4(skin);
        if(across){
          // Spread the weight across all digits once the wrist clears the lip.
          // A folded forearm bears on the last row behind the palm.
          const lip=z+.5*board.depth;
          const pressure=roof+.0003-y;
          // Leave a gradient across the spaniel's folded paw. Putting
          // both layers of the heel at one height folds the skin inward.
          const rise=motion ? .5*(pressure+Math.sqrt(pressure*pressure+.00009)) : Math.max(0,pressure);
          const pad=rise*(boardNap?smooth(-.14,-.055,lip):
            brace?smooth(-.085,.018,lip):smooth(.006,.051,lip));
          soleShift.set(0,pad,0).applyMatrix3(toBind.setFromMatrix4(skin).invert());
          sole.buffer.setXYZ(i,soleShift.x,soleShift.y,soleShift.z);
          continue;
        }
        // A held switch can be several rows ahead of the grip. Let
        // the cat leave that cap before curling the toes over the lip.
        if(leg.slamGrip && (motion || !board.group.visible || edge<=0)){
          const reach=Math.max(0,z+.5*board.depth-.014);
          const pull=(reach-.042*Math.tanh(reach/.042))*(1-smooth(roof+.018,roof+.080,y));
          soleShift.set(0,0,-pull).applyMatrix3(toBind.setFromMatrix4(skin).invert());
          sole.buffer.setXYZ(i,soleShift.x,soleShift.y,soleShift.z);
          continue;
        }
        const bx=padPoint.x-leg.bind.x,bz=padPoint.z-leg.bind.z;

        // Keep the soft centre on one key and the outside pads above its
        // neighbours. The toes stay aligned with the yaw of the paw.
        const ex=xx*bx-xz*bz,nz=xz*bx+xx*bz;
        const squeeze=1/Math.max(1,Math.abs(width*ex)/(halfWidth+.011),Math.abs(.879*nz)/.078);
        const spread=smooth(.005,.026,by);
        const east=ex*mix(width*squeeze,1,spread),north=nz*mix(.879*squeeze,1,spread);
        const roll=(1-smooth(.004,.110,by))*(1-bend*smooth(.004,.034,by));
        const arch=support+.0016+.34*Math.max(by,0);
        const soleY=mix(arch,Math.max(arch,y),smooth(.003,.039,by));

        // During a steep roll, round the toe and tuck the heel toward
        // the wrist so the spacebar stroke can pass behind it.
        const front=bend*smooth(-.108,.038,bz)*smooth(.009,.083,by);
        const rise=y-roof-.003;
        const toeY=roof+.003+.5*(rise+Math.sqrt(rise*rise+.023));
        const padY=mix(contact,mix(soleY,toeY,front),smooth(.001,.004,by));
        const heel=bend*smooth(.045,.163,-bz)*(1-smooth(.142,.207,by))*(1-smooth(.084,.158,Math.abs(bx)));
        const heelY=padTip.y+.049+.928*by+.024*heel;
        const heelZ=padTip.z-.043+.079*smooth(0,.164,by);
        const strength=press*(1-smooth(mix(.10+.037*front,.142,rest),.206,by));
        const dx=(east+padTip.x-x)*(1-rest)*roll;
        const lipY=Math.max(0,padTip.y+.77*by-y)*bend;
        const dy=mix(mix(padY,Math.min(padY,heelY),heel)-y,lipY,drop);
        const crown=smooth(roof-.040,roof+.030,y)*(1-.56*smooth(.095,.150,by))*settled;
        const tuck=-(.738+.024*bend-.307*crown)*Math.max(0,z-padTip.z)*(1-smooth(roof+.080,roof+.154,y));
        const forward=(north+padTip.z-z)*roll;
        const curl=front*.45*Math.max(0,z-padTip.z-.074);
        const dz=mix(forward+heel*Math.max(0,heelZ-z-forward)-curl,tuck,rest);
        soleShift.set(dx,dy,dz).multiplyScalar(strength);
        if(seam){
          const across=(x+soleShift.x-padTip.x)*otherPad.x+(z+soleShift.z-padTip.z)*otherPad.z;
          const over=across-seam;
          if(over>-.039){
            const squeeze=.5*(over+Math.sqrt(over*over+.000144));
            soleShift.addScaledVector(otherPad,-squeeze*pressure*(1-smooth(.31,.44,by)));
          }
        }
        soleShift.applyMatrix3(toBind.setFromMatrix4(skin).invert());
        sole.buffer.setXYZ(i,soleShift.x,soleShift.y,soleShift.z);
      }
      sole.buffer.needsUpdate=true;
      sole.parked=(parked || fullPad) && drop===1;sole.girth=girth;
      weights[sole.slot]=1;
    }
    const restTwist=[[spine,.095],[chest,.175]];
    const tailCurl=[-.57,-.015,-.03,.17,.06];
    const seat=V(.23-bindC.x,.022-bindC.y,.18-bindC.z);
    const rollPivot=V(seat.x-.24,0,-.034);
    // The feet brace on the lip of the enclosure behind the nearest key row.
    const homePad=(limb,out)=>{
      out.copy(limb.bind).add(seat);
      if(K.keyboard.group.visible){
        K.keyboard.rearLip(out.x,out);
        out.z-=.032; // Leave room for the leading edge of the resting paw.
      }
      else out.y=.005;
      return out;
    };
    const hatHomes=Object.values(hats).map(node=>({node,p:node.position.clone(),q:node.quaternion.clone(),s:node.scale.clone()}));
    const collarHome={p:collar.position.clone(),q:collar.quaternion.clone(),s:collar.scale.clone()};
    // The bell swings independently of the neckline sewn to the chest.
    const [strap, bell] = collar.children;
    const chestPieces=motion && new Set(['apron','sweater','office','plaid','postal']);
    let wrap=null,pendantSwing=0,collarRest=0,claspShift=0;
    const neckWear = new THREE.Group();
    neckWear.name = 'InkPaw neckwear';
    neckWear.quaternion.copy(original.get(neck).world).invert();
    // Match the sculpted neckline at the sternum and nape in bind space.
    const strapDepth=-.078,strapRadius=.38;
    // Measurements of each neck section at the low front and high back
    // edges of the strap, relative to the master coat.
    const [neckWidth,neckDepth]=rig.userData.neckFit||[1,1];
    const strapAt=(a,out)=>out.set(.467*Math.sin(a),-.05-.027*Math.cos(a),strapDepth+strapRadius*Math.cos(a));
    const loop = new THREE.CatmullRomCurve3(Array.from({length:40},(_,i)=>strapAt(i/40*Math.PI*2,V())),true);
    // Use the shell itself to occlude the collar under the muzzle.
    const collarInk=K.towardEye(strap.material.clone(),.018);
    collarInk.color=strap.material.color;
    const fullStrap = new THREE.Mesh(new THREE.TubeGeometry(loop,64,.023,10,true),collarInk);
    const fullBell = bell.clone(), pendant=new K.Spring(V(),2.65,.62),clasp=V();
    const pendantInk=[];
    fullBell.traverse(o=>{
      if(!o.isMesh)return;
      o.material=K.towardEye(o.material.clone(),.024);
      pendantInk.push(o.material);
    });
    fullBell.visible=true;
    neckWear.add(fullStrap,fullBell);
    const earBones=['R','L'].map(s=>req('Ear.'+s));
    const eyes=['R','L'].map(s=>req('Eye.'+s)), jaw=req('Mouth'), skull=req('Head Mesh');
    // Imported parts use upright local coordinates. Cancel each joint's
    // rest rotation once, so the attachments inherit only the live motion.
    function mountPoint(name,bone,position){
      const group=new THREE.Group();group.name='Mount.'+name;
      group.position.copy(bone.worldToLocal(position));
      group.quaternion.copy(original.get(bone).world).invert();
      bone.add(group);return group;
    }
    const attachmentAnchors={
      head:mountPoint('Head',head,V(.01,1.846,.396)),
      body:mountPoint('Body',chest,V(0,0,.05)),
      leftEar:mountPoint('RightPinna',earBones[0],original.get(earBones[0]).at.clone()),
      rightEar:mountPoint('LeftPinna',earBones[1],original.get(earBones[1]).at.clone()),
      tail:mountPoint('TailTip',tail[4],tailTip.getWorldPosition(V()))
    };
    // Inherit the head scale and the live turn, without the bind-pose bone roll.
    const eyewearMount=mountPoint('Eyewear',head,eyePin.getWorldPosition(V()));
    const chinFollow=new K.Spring(0,2.6,.83);
    const response={pitch:0,yaw:0,roll:0,shift:0};
    let mouthCue=0,yawnCue=0,expressionPitch=0;
    // Apply blush in bind coordinates so it follows the cheeks through every pose.
    // Fade on the front of the whisker pads. On narrow faces the same x/y
    // strip crosses the whole temple before it reaches the nape.
    const cheekStrength={value:0};
    skull.material=skull.material.clone();
    skull.material.onBeforeCompile=shader=>{
      coatLight(shader);
      shader.uniforms.cheekStrength=cheekStrength;
      shader.uniforms.cheekRadius={value:motion?new THREE.Vector2(.132,.070):new THREE.Vector2(.113,.053)};
      shader.vertexShader='varying vec3 cheekPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\ncheekPosition=position;');
      shader.fragmentShader='varying vec3 cheekPosition;\nuniform float cheekStrength;\nuniform vec2 cheekRadius;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
          vec2 cheek=(vec2(abs(cheekPosition.x-.01),cheekPosition.y)-vec2(.27,1.78))/cheekRadius;
          float blush=(1.-smoothstep(.42,1.,length(cheek)))*smoothstep(.43,.585,cheekPosition.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.51,.53),blush*cheekStrength);`);
    };
    // The socket patches contain a narrow border of the original dark
    // fur. Recolour only that border, keeping the lids and pupils in ink.
    const socketDye={value:new THREE.Vector4()};
    const socket=eyes[0].material.clone();
    socket.onBeforeCompile=shader=>{
      shader.uniforms.socketDye=socketDye;
      shader.fragmentShader='uniform vec4 socketDye;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
          float fur=smoothstep(.068,.094,diffuseColor.r)*(1.-smoothstep(.116,.205,diffuseColor.r));
          diffuseColor.rgb=mix(diffuseColor.rgb,socketDye.rgb,fur*socketDye.a);`);
    };
    for(const eye of eyes)eye.material=socket;
    const irises=['R','L'].map(s=>req('Iris.'+s));
    irises[1].material=irises[1].material.clone();
    // Let the Siamese upper lids follow the rising pupils. Measure the
    // opening from the closed crease on both the socket and the iris.
    if(id==='siamese')for(const eye of [...eyes,...irises]){
      const keys=eye.morphTargetDictionary,poses=eye.geometry.morphAttributes.position;
      const up=poses[keys.LookUp],blink=poses[keys.Blink];
      // Scaling over the curved temple can carry the rim behind the fur
      // and the blue outer corner behind the rim. Follow the baked depth.
      const size=poses[keys.EyeSize],iris=irises.includes(eye);
      const relief=new THREE.BufferAttribute(new Float32Array(size.count*3),3);
      relief.name='Temple';
      for(let i=0;i<size.count;i++){
        const y=up.getY(i);
        up.setY(i,y+.10*Math.max(0,y-blink.getY(i)));
        const retreat=Math.max(0,-size.getZ(i));
        relief.setZ(i,iris?.002+.65*retreat:.17*retreat);
      }
      // Unlit eyes only need position targets. r128 otherwise uses four
      // slots for normals and drops the size or depth during a diagonal blink.
      eye.material.morphNormals=false;
      keys.Temple=poses.length;
      poses.push(relief);
      eye.morphTargetInfluences.push(0);
    }
    // The closed-eye keys collapse the irises to subpixel curves. Trace the
    // folded lids on the same head surface so they remain legible on black fur.
    const lashSamples=[];
    const lids=eyes.map(eye=>{
      const geometry=eye.geometry,position=geometry.attributes.position;
      const blink=geometry.morphAttributes.position[eye.morphTargetDictionary.Blink];
      const closed=[];
      for(let i=0;i<position.count;i++){
        const v=V().fromBufferAttribute(blink,i);
        if(geometry.morphTargetsRelative)v.add(p1.fromBufferAttribute(position,i));
        closed.push(v);
      }
      const box=new THREE.Box3().setFromPoints(closed);
      // Sample the fur under each eye independently. The calico's two
      // sockets sit on different patches, even when the overall coat is pale.
      const center=box.getCenter(V()),{position:skin,uv}=skull.geometry.attributes;
      let best=Infinity,index=0;
      for(let i=0;i<skin.count;i++){
        const d=p1.fromBufferAttribute(skin,i).distanceToSquared(center);
        if(d<best){best=d;index=i;}
      }
      lashSamples.push({u:uv.getX(index),v:uv.getY(index),ink:new THREE.Color(),sleep:new THREE.Color()});
      const points=[];
      for(let i=0;i<11;i++){
        const t=i/10,x=mix(box.min.x,box.max.x,.10+.80*t);
        const nearest=closed.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b);
        const v=nearest.clone();
        v.y+=.015*Math.sin(Math.PI*t);
        v.z+=.009;
        points.push(head.worldToLocal(eye.localToWorld(v)));
      }
      const curve=new THREE.CatmullRomCurve3(points);
      const material=new THREE.MeshBasicMaterial({color:0x584448,transparent:true,depthWrite:false});
      const stroke=new THREE.Mesh(new THREE.TubeGeometry(curve,16,.007,6,false),material);
      // A blink arches up. In sleep, trace a shallow downward arc instead.
      const relaxed=points.map((p,i)=>{
        const v=head.localToWorld(p.clone());
        const u=i/(points.length-1);
        v.y=box.min.y+.032-.023*Math.sin(Math.PI*u);
        v.z+=.011;
        return head.worldToLocal(v);
      });
      const sleepy=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(relaxed),16,.009,6,false);
      const folded=sleepy.attributes.position;
      folded.name='Doze';
      stroke.geometry.morphAttributes.position=[folded];
      stroke.updateMorphTargets();
      material.morphTargets=true;
      head.add(stroke);stroke.visible=false;return stroke;
    });
    function matchLashes(image){
      // The source is the decoded embedded atlas or the user's local dye
      // canvas. Read two small samples only when that atlas changes.
      if(motion)return;
      const strip=document.createElement('canvas');
      strip.width=2;strip.height=1;
      const g=strip.getContext('2d',{willReadFrequently:true});
      lashSamples.forEach(({u,v},i)=>g.drawImage(image,Math.round(image.width*u)-3,Math.round(image.height*v)-3,7,7,i,0,1,1));
      const data=g.getImageData(0,0,2,1).data;
      lashSamples.forEach(({ink,sleep},i)=>{
        const off=i*4,luma=.21*data[off]+.72*data[off+1]+.07*data[off+2];
        if(luma<70){
          const lift=smooth(20,95,luma);
          ink.setHex(0xb99691).lerp(lightLash,lift);
          sleep.setHex(0x9d7e7c).lerp(lightLash,lift);
        }else if(luma<121){
          // Carry the open upper lid across the warm seal mask.
          ink.setHex(0x1c1216);
          sleep.setHex(0x281819);
        }else{
          ink.setHex(0x3c2326);
          sleep.setHex(0x4d3130);
        }
      });
    }
    const lightLash=new THREE.Color(0xffe5c8);
    // Repaint only surfaces covered in fur. Eyelids, pupils, and mouth use
    // other tiles of the same atlas and retain the illustrator's ink.
    const coatSurfaces=surfaces.filter(m=>/^(Torso|Tail|Head Mesh|Ear\.[LR] Mesh|Foreleg\.[LR]|Haunch\.[LR]|HindPaw\.[LR]( Mesh)?)$/.test(m.name));
    // One soft ink-wash boundary, evaluated *after* normal interpolation.
    // The unlit atlas already contains the illustrator's ambient pigment.
    // Only the shadow hue and the narrow rim change as a limb turns.
    function coatLight(shader){
      const light='varying vec4 furPlane;\n';
      shader.vertexShader=light+shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        #ifndef USE_ENVMAP
          #include <beginnormal_vertex>
          #include <morphnormal_vertex>
          #include <skinnormal_vertex>
          #include <defaultnormal_vertex>
        #endif
        float bib=(1.-smoothstep(.16,.405,abs(position.x)))*smoothstep(-.45,.082,position.z);
        bib*=smoothstep(.17,.51,position.y)*(1.-smoothstep(1.04,1.36,position.y));
        // Bounce a penumbra from the white ruff onto the underside of
        // the jaw. The outer turning plane retains its cool shadow.
        float jaw=smoothstep(1.35,1.52,position.y)*(1.-smoothstep(1.63,1.83,position.y));
        bib=max(bib,.60*jaw*smoothstep(.07,.43,position.z));
        furPlane=vec4(normalize(transformedNormal),bib);`);
      shader.fragmentShader=light+shader.fragmentShader.replace('#include <map_fragment>',
        `#include <map_fragment>
        vec3 n=normalize(furPlane.xyz), pigment=diffuseColor.rgb;
        float face=dot(n,vec3(-.35,.67,.65));
        float shade=1.-smoothstep(.026,.316,face);
        float lightness=dot(pigment,vec3(.26,.58,.16));
        float pale=smoothstep(.77,.953,lightness);
        float dark=1.-smoothstep(.137,.39,lightness);
        float warm=smoothstep(.055,.216,pigment.r-pigment.b);
        vec3 tint=mix(vec3(.931,.927,.984),vec3(.987,.926,.889),warm);
        // Lift the paper whites, without bleaching the warm cream and
        // oatmeal markings into the surrounding white fur.
        vec3 day=mix(pigment,vec3(1.,.994,1.),.51*pale*(1.-.73*warm));
        vec3 dusk=day*mix(vec3(1.),tint,1.-.45*dark);
        float edge=(1.-smoothstep(.09,.70,abs(n.z)))*smoothstep(-.54,.56,n.y-.36*n.x);
        // The folded upper arms already carry a painted contact shadow.
        // Keep the centre of the chest in the same band as the shoulders.
        float bounced=mix(.85,.92,pale)*furPlane.w;
        // The palest patches share one light plane over the sternum,
        // even though the shoulders and ribs turn in different directions.
        bounced=mix(bounced,1.,pale*smoothstep(.36,.78,furPlane.w));
        diffuseColor.rgb=mix(day,dusk,shade*(1.-bounced));
        diffuseColor.rgb+=vec3(.019,.019,.030)*dark*edge;
        #ifdef INKPAW_CHARCOAL
          // A restrained violet plane separates the hock, nape and
          // raised tail on black coats without turning the back grey.
          float black=dark*smoothstep(.036,.083,lightness);
          float roll=1.-smoothstep(.49,.71,abs(n.z));
          float cool=smoothstep(-.12,.21,n.y-.19*n.x);
          diffuseColor.rgb+=vec3(.041,.043,.067)*black*cool*roll;
        #endif
        #ifdef INKPAW_RAVEN
          // A second cool plane behind the dark silhouette keeps the
          // bridge of the nose, paws and chin legible in a small widget.
          float velvet=smoothstep(.029,.082,lightness)*dark;
          diffuseColor.rgb+=velvet*(vec3(.021,.026,.057)+edge*vec3(.035,.038,.063)
            +(1.-shade*(1.-bounced))*vec3(.028,.026,.031));
        #endif
        #ifdef INKPAW_TAIL
          diffuseColor.rgb+=vec3(.053,.050,.059)*dark*edge*edge;
        #endif`);
    }
    if(rig.userData.breedPalette)coatSurfaces.push(jaw);
    // Give dyed surfaces their own material slots before the first draw.
    // Replacing a shared material mid-session changes the order of coplanar
    // outlines at the eyelids and paws, even after restoring the palette.
    {
      const shared=surfaces.filter(m=>!coatSurfaces.includes(m)).map(m=>m.material);
      const copies=new Map();
      for(const m of coatSurfaces)if(shared.includes(m.material)){
        if(!copies.has(m.material)){
          const copy=m.material.clone();
          copy.onBeforeCompile=m.material.onBeforeCompile;
          copies.set(m.material,copy);
        }
        m.material=copies.get(m.material);
      }
    }
    for(const m of coatSurfaces){
      if(m.name==='Tail'){
        m.material=m.material.clone();
        m.material.defines={...m.material.defines,INKPAW_TAIL:1};
      }
      if(stance && (!rig.userData.breed || id==='tuxedo'))m.material.defines={...m.material.defines,INKPAW_CHARCOAL:1};
      if(id==='black')m.material.defines={...m.material.defines,INKPAW_RAVEN:1};
      if(m!==skull && m!==jaw)m.material.onBeforeCompile=coatLight;
    }
    const atlas=skull.material.map;
    // Across the steep shoulder folds the isotropic mip footprint can
    // sample a neighbouring dark island. Preserve the toe ink on small
    // desks with mip filtering along the shorter axis.
    atlas.anisotropy=Math.max(1,Math.min(4,K.renderer.capabilities.getMaxAnisotropy()));
    let tintTexture,tintKey;
    function recolorCoat(state,pigments){
      const palette=K.profilePalette(state?.profileCoat);
      const key=palette?JSON.stringify(palette):'';
      if(key===tintKey)return;
      tintKey=key;
      if(palette?.fur && !rig.userData.breedPalette){
        const color=new THREE.Color(palette.fur);
        socketDye.value.set(color.r,color.g,color.b,1);
      }else socketDye.value.w=0;
      if(!palette && !tintTexture){matchLashes(atlas.image);return;}
      if(palette && !tintTexture){
        const canvas=document.createElement('canvas');
        canvas.width=atlas.image.width;canvas.height=atlas.image.height;
        tintTexture=atlas.clone();
        tintTexture.image=canvas;
        tintTexture.addEventListener('dispose',()=>{canvas.width=canvas.height=0;});
        textures.add(tintTexture);
      }
      if(palette){
        const g=tintTexture.image.getContext('2d',{willReadFrequently:true});
        g.drawImage(atlas.image,0,0);
        const image=g.getImageData(0,0,atlas.image.width,atlas.image.height);
        if(!motion?.paintProfile?.(image,rig.userData.coatTiles,palette)){
          K.paintProfile(image,rig.userData.coatTiles,palette,rig.userData.breedPalette,pigments);
        }
        g.putImageData(image,0,0);tintTexture.needsUpdate=true;
      }
      const texture=palette?tintTexture:atlas;
      matchLashes(texture.image);
      for(const m of coatSurfaces)m.material.map=texture;
      if(!palette && tintTexture){
        // Returning to the original animal also releases the editor canvas
        // and its full-resolution GPU texture, even if the rig stays mounted.
        textures.delete(tintTexture);
        tintTexture.dispose();
        tintTexture=null;
      }
    }

    // Place the dish once when the cat arrives, then lap or bite over it.
    let dish,meal,mealScene;
    // Keep the contents still while the chin rises between bouts. Sample
    // absolute time so a skipped frame cannot skip a bite or debit twice.
    const bites=[0,.41,.82,1.23,1.64,2.05];
    const licks=[0,.39,1.18,1.57,1.96];
    const sips=[0,.27,.55,1.09,1.37,1.64,1.91,2.19,2.73,3.01,3.28,3.55];
    const servingPoint=V(),mealBeat={contact:0,progress:0,swallow:0,cheek:0,age:0};
    // The tongue, lower jaw, throat and water all read one clock. A longer
    // gap between two bouts gives time for a swallow without moving the feet.
    function sampleMeal(sc,t){
      const beat=mealBeat;
      if(!sc && dish?.visible && mealScene){
        // Stop taking food on input. Keep the current portion in place
        // and draw the tongue back while the first paw still bears weight.
        beat.cheek=beat.swallow=0;beat.ripple=-1;
        beat.contact=beat.lap*(1-smooth(0,.056,t-beat.frame));
        return;
      }
      beat.contact=beat.progress=beat.swallow=beat.cheek=0;
      beat.ripple=-1;beat.piece=beat.next=0;
      beat.age=sc?.readyAt==null ? -1 : t-sc.readyAt;
      if(beat.age<0)return;
      const water=sc.kind==='drink',wet=sc.food==='mousse';
      const times=water?sips:wet?licks:bites;
      const elapsed=beat.age-K.shopItems.firstBite;
      const span=water?.11:wet?.15:.18;
      for(let i=0;i<times.length;i++){
        const delta=elapsed-times[i];
        if(!water && delta>=0){
          beat.piece=i;
          beat.next=wet?smooth(.133,.36,delta):smooth(.10,.329,delta);
        }
        if(water && delta>=0 && delta<.25)beat.ripple=delta/.25;
        const close=1-smooth(0,span,delta);
        // Keep the tip in contact briefly as it changes direction.
        // The water column starts to rise on the return stroke.
        const touch=.013;
        beat.contact=Math.max(beat.contact,smooth(-span,-touch,delta)*(1-smooth(touch,span,delta)));
        beat.progress+=1-close;
        const gap=times[i+1]-times[i];
        if(gap>.46 || i===times.length-1){
          const end=Number.isFinite(gap)?gap:.55;
          const up=smooth(.08,.53*end,delta);
          beat.swallow=Math.max(beat.swallow,up*(1-smooth(.53*end,end,delta)));
        }
      }
      beat.progress/=times.length;
      if(!motion && !water && !wet){
        // Work a dry mouthful on one side for several bites before
        // turning it over. Keep the first pickup and the swallow centred.
        const shift=1-2*smooth(.91,1.18,elapsed);
        const hold=smooth(.035,.29,elapsed)*(1-smooth(2.08,2.40,elapsed));
        beat.cheek=shift*hold*(.52+.48*beat.contact);
      }
    }
    let lipSurface;
    function seatMuzzle(kind){
      const wet=kind==='mousse';
      const portion=wet || kind==='fishBowl' || kind==='grain';
      // Aim around the centre of the dish. Keep the tongue stroke,
      // chewing and the lift to swallow relative to the same support.
      mouth.getWorldPosition(p1).sub(servingPoint);
      const close=smooth(.4,.905,dip);
      if(portion)meal.aim(kind,mealBeat.piece,mealBeat.next,p2);
      const targetY=(wet?.112:.088)+.52*(.982-dip);
      const targetZ=-.04+.35*(.982-dip);
      const follow=portion?close*(motion?.46:.88):0;
      const lean=portion?follow*(p2.x-p1.x):0;
      let lift=motion?0:(targetY-p1.y)*close;
      const reach=(motion?0:(targetZ-p1.z)*close)+(portion?follow*(p2.z-.033):0);
      // The mouth marker alone cannot keep a broad jaw or cheek
      // above the ceramic rim. Check the actual posed lower face.
      cheek??=contactSurface(skull,1.895,longHair);
      lipSurface??=contactSurface(jaw,2.45);
      for(const surface of [cheek,lipSurface]){
        surface.update();
        for(const v of surface.points){
          if(v.y+lift>servingPoint.y+.08)continue;
          const x=v.x+lean-servingPoint.x,z=v.z+reach-servingPoint.z;
          const r=Math.sqrt(x*x+z*z);
          let guard=.038-.49*Math.max(0,r-.221);
          if(wet)guard=Math.max(guard,.066-.61*Math.max(0,r-.168));
          lift=Math.max(lift,servingPoint.y+guard-v.y);
        }
      }
      head.parent.getWorldQuaternion(qa).invert();
      head.position.add(p1.set(lean,lift,reach).applyQuaternion(qa));
    }
    function updateMeal(f){
      const current=f.state.scene;
      const active=current?.floor && ['drink','snack','chew'].includes(current.kind);
      const sc=active?current:f.state.lying?.up && dish?.visible && mealScene;
      if(!sc){
        if(dish)dish.visible=false;
        return;
      }
      if(!dish){
        dish=new THREE.Group();dish.name='mealProp';K.scene.add(dish);
        meal=K.shopItems.tableware(dish,!motion);
        motion?.lap?.(meal.tongue);
      }
      // The saucer has its own desk location. Reveal it between the
      // supporting wrists, before the cat finishes crouching to sniff it.
      if(mealScene!==sc){
        mealScene=sc;
        dish.position.copy(servingPoint);
      }
      const age=mealBeat.age;
      if(active){
        mealBeat.frame=f.t;mealBeat.lap=mealBeat.contact;
        mealBeat.strength=smooth(.873,.991,f.lie)*(1-smooth(sc.dur-.48,sc.dur,f.t-sc.t0));
      }
      const strength=mealBeat.strength*(1-smooth(0,.096,f.t-mealBeat.frame));
      const kind=sc.kind==='drink'?'water':sc.kind==='chew'?(sc.food==='chickenKibble'?'grain':'bone'):
        sc.food==='mousse'?'mousse':sc.food==='kibble'?'fishBowl':'fish';
      if(dip>.4)seatMuzzle(kind);
      dish.visible=strength>.02;dish.rotation.z=0;
      // A meal can start between renders, or while the app is idle.
      // worldToLocal in the bundled Three.js reads the cached matrix.
      dish.updateWorldMatrix(true,false);
      mouth.getWorldPosition(p1);dish.worldToLocal(p1);
      meal.serve(kind,age,strength,mealBeat.contact,p1,mealBeat.progress,mealBeat.ripple);
    }

    const illustratedEyes=irises.map(iris=>iris.material.color.clone().convertLinearToSRGB());
    let lastFrame=null,yaw=0,lead=0,sideRoll=0,look=null,initialized=false;
    const position=(node,out)=>{node.getWorldPosition(out);return true;};
    const restoreBone=b=>{
      const rest=original.get(b);
      b.matrixAutoUpdate=true;b.position.copy(rest.p);b.quaternion.copy(rest.q);b.scale.set(1,1,1);
    };
    function rotateBone(b,x,y,z){
      const rest=original.get(b);
      qa.setFromEuler(angles.set(x,y,z,'YXZ'));
      qb.copy(rest.world).invert().multiply(qa).multiply(rest.world);
      b.quaternion.copy(rest.q).multiply(qb);
    }
    function profileMorph(mesh,name,value){
      const key=mesh.morphTargetDictionary?.[name];
      if(key!==undefined)mesh.morphTargetInfluences[key]=clamp(value,-1,1);
    }
    function faceMorph(mesh,name,value){
      const key=mesh.morphTargetDictionary?.[name];
      if(key!==undefined)mesh.morphTargetInfluences[key]=clamp(value,0,1);
    }
    function placed(node,anchor,offset,localRotation,amount){
      anchor.getWorldPosition(p1);
      // Mount empties are Blender bone children. Use the driving bone's change
      // in orientation since bind, independent of Blender's bone roll.
      let bone=anchor.parent;while(bone&&!bone.isBone)bone=bone.parent;
      if(bone){bone.getWorldQuaternion(qa);qa.multiply(qb.copy(original.get(bone).world).invert());}
      else root.getWorldQuaternion(qa);
      p1.add(p2.copy(offset).applyQuaternion(qa));
      node.parent.worldToLocal(p1);node.position.copy(p1);
      node.parent.getWorldQuaternion(qb);
      node.quaternion.copy(qb.invert()).multiply(qa).multiply(localRotation);
      node.parent.getWorldScale(p2);
      node.scale.set(amount/p2.x,amount/p2.y,amount/p2.z);
    }
    const neutral=Q(),mountOffset=V();
    const garments=new Map();
    let dressing=0,tracking=0,pounce=0,toyYaw=0;
    function clothing(){
      return wrap??=K.createNeckWrap(torso,collar,(i,p)=>posedPoint.call(torso,i,p));
    }
    const bindCrown=crown.getWorldPosition(V());
    // Sample the actual forehead once on first wear. A common offset can
    // bury a flower on a round skull or leave it floating above a narrow one.
    function seatHat({node,p,q},paired){
      const clip=node.userData.clip || node===hats.sakura;
      // Seat the brim along the rounded spaniel forehead. The flower
      // clips are pinned farther down and retain their own orientation.
      const tilt=clip ? Q().setFromEuler(new THREE.Euler(-.62,-.57,-.12,'YXZ')) :
        motion ? Q().setFromAxisAngle(V(1,0,0),.5).multiply(q) : q;
      const normal=clip ? V(0,0,1).applyQuaternion(tilt) : V(0,1,0);
      // Leave room for the cherry stem and sprout even at the top of
      // a kneading stroke. Shorter hats sit closer to the crown.
      const tall=node===hats.pudding || node===hats.sprout;
      const forward=motion ? (tall ? .263 : .148) : 0;
      const point=clip ? V(p.x+.019,-.105,.132) : V(p.x,0,p.z+forward);
      // Re-seat the pin lower on the temple and bias the brim toward
      // the free ear. Both still rest on this skull's actual surface.
      if(paired){
        if(clip){point.x-=0.087;point.y-=0.014;}
        else{point.x+=0.062;point.z-=0.052;}
      }
      const ray=new THREE.Ray(point.clone().add(bindCrown).add(normal),normal.clone().negate());
      const {attributes:{position},index}=skull.geometry;
      const vertex=(i,out)=>out.fromBufferAttribute(position,index.getX(i)).applyMatrix4(skull.bindMatrix);
      const a=V(),b=V(),c=V(),hit=V();
      let closest=Infinity;
      for(let i=0;i<index.count;i+=3){
        if(!ray.intersectTriangle(vertex(i,a),vertex(i+1,b),vertex(i+2,c),false,hit))continue;
        const distance=hit.distanceToSquared(ray.origin);
        if(distance<closest){point.copy(hit).sub(bindCrown);closest=distance;}
      }
      if(!clip)point.y+=p.y-.416;
      return {point,tilt,clip};
    }
    function fitHeadwear(){
      for(const home of hatHomes)if(home.node.visible){
        const paired=K.cat.outfit.paired;
        const {point,tilt,clip}=home[paired?'pair':'seat']??=seatHat(home,paired);
        const h=head.scale.x;
        // Keep the brim in proportion to the spaniel's narrower crown.
        const size=clip ? h : Math.min(1,h)*(motion ? .708-.94*Math.max(0,h-1) : 1);
        mountOffset.copy(point);
        mountOffset.y+=K.cat.outfit.lift;
        mountOffset.y+=(motion ? .042 : .10)*dressing*(1-2.4*Math.max(0,h-1));
        placed(home.node,crown,mountOffset.multiplyScalar(h),tilt,.90*size*(paired?(clip?0.9:0.93):1));
      }
      neckWear.visible=collar.visible && strap.visible;
      if(collar.visible)placed(collar,band,zero,neutral,.87);
      const wrapKind=K.cat.outfit.slots.neck;
      if(collar.visible && (wrapKind==='plaid'||wrapKind==='office'||wrapKind==='cny')){
        clothing().step(wrapKind,pendantSwing,dressing,collarRest);
      }else wrap?.hide();
    }
    function wear(lie,frontRest,boardRest,pillow,dt,rise){
      neckWear.quaternion.copy(original.get(neck).world).invert();
      // The band sits at the base of the neck, where the coat follows
      // the chest. A glance turns the head much farther than the clasp.
      if(rise){
        const base=qb.copy(neck.quaternion).invert().multiply(original.get(neck).q);
        neckWear.quaternion.slerp(base.multiply(neckWear.quaternion),.93*rise);
      }
      neckWear.position.set(0,0,0);
      if(lie>0 && !frontRest){
        // Crouches pivot the head far below its neck. Keep the ring
        // around the nape and the pendant over the gap between the arms.
        neckWear.quaternion.slerp(qb.copy(neck.getWorldQuaternion(qa)).invert()
          .multiply(rotation),lie);
        const center=neck.getWorldPosition(p1);
        const feed=mealShift<0;
        center.y+=feed?.009:.060+.009*stretching;
        center.z-=feed?.018:.036+.066*stretching;
        if(feed)neckWear.rotateX(.216*lie);
        neckWear.position.copy(neck.worldToLocal(center)).multiplyScalar(lie);
      }else if(lie>0){
        const headDelta=head.getWorldQuaternion(qa).multiply(qb.copy(original.get(head).world).invert());
        mouth.getWorldPosition(p1).add(mountOffset.set(0,-.022+.083*pillow,-.738+.021*pillow).applyQuaternion(headDelta));
        // Let the collar ride up with the higher support plane, before
        // converting the offset into the turning neck's local axes.
        if(!motion)p1.y+=.047*boardRest;
        neckWear.position.copy(neck.worldToLocal(p1)).multiplyScalar(lie);
        // The keycaps raise the forepaws. Slide the strap up the neck
        // with the fold so the breathing cycle clears the near wrist.
        neckWear.position.y+=.055*lie*boardRest;
        neck.getWorldQuaternion(qb).invert().multiply(headDelta);
        neckWear.quaternion.slerp(qb,lie);
        // Let the head roll a little farther than the strap.
        neckWear.rotateZ(-.204*lie*pillow);
        neckWear.rotateX((.215+.105*pillow)*lie);
      }
      const depth=frontRest ? .803 : mealShift<0 ? .766 : .80;
      const fitWidth=mix(neckWidth,1,.38*lie);
      const fitDepth=mix(neckDepth,1,.38*lie);
      neckWear.scale.set(mix(.975,.807+.093*frontRest,lie)*fitWidth,1,mix(.832,depth,lie)*fitDepth);
      // Keep the nape high behind the spaniel's ears and let the clasp
      // hang below its deep muzzle. Ease it back up before the paws fold.
      const drop=motion ? 1-smooth(.01,.56,lie) : 0;
      if(drop){
        neckWear.scale.x+=.046*drop;
        neckWear.scale.z+=.135*drop;
        neckWear.translateY(-.122*drop);
        neckWear.translateZ(.042*drop);
        neckWear.rotateX(.304*drop);
      }
      if(rise){
        // The thin upright neck rises farther than its coat.
        // Keep room at the bib, tapering the wide ruffs at the nape.
        const ruff=smooth(1.03,1.20,neckWidth)*rise;
        neckWear.translateY(-Math.max(0,stance.neck-.010)*rise);
        neckWear.scale.x-=.018*ruff;
        neckWear.scale.z-=.036*ruff;
        neckWear.translateZ(.011*ruff);
      }
      neckWear.translateZ(-.009*(1-lie));
      // Slide the dog's clasp alongside an apron pocket or second
      // pendant instead of covering the badge on its short white bib.
      if(motion){
        const {neck,torso}=K.cat.outfit.slots;
        const offset=chestPieces.has(neck)||chestPieces.has(torso?.id) ? .36 : 0;
        claspShift=initialized ? mix(claspShift,offset,1-Math.exp(-14*dt)) : offset;
      }
      const angle=.14-(frontRest?.19:.21)*lie+claspShift*drop;
      // Swing from the clasp, keeping the top loop in the strap. Low
      // poses pin the bell against the bib instead of swinging into a paw.
      strapAt(angle,clasp);
      // The bundled Three.js reads the cached matrix in localToWorld.
      // Sample the moving clasp on every physics tick, even between draws.
      neckWear.updateWorldMatrix(true,false);
      neckWear.localToWorld(p1.copy(clasp));
      if(!initialized)pendant.set(p1);
      if(dt)pendant.step(p1,dt);
      const lag=neckWear.worldToLocal(p2.copy(pendant.x)).x-clasp.x;
      const swing=clamp(lag*3.2,-.43,.43)*(1-lie);
      fullBell.rotation.set(-.56*(1-lie)+.42*drop,0,swing);
      fullBell.position.set(0,-.082,0).applyQuaternion(fullBell.quaternion).add(clasp);
      if(lie){
        const pinnedY=frontRest ? -.101+.034*boardRest : -.046;
        fullBell.position.lerp(p2.set(clasp.x,pinnedY,clasp.z+(frontRest?.013:.05)),lie);
      }
      pendantSwing=swing;collarRest=lie;
      fitHeadwear();
    }
    // The limb and tail solvers both retain the authored bone lengths.
    const segmentMatrix=m4(),restDir=V(),newDir=V();
    function placeSegment(bone,start,end,restEnd,twist=0){
      const rest=original.get(bone);
      restDir.subVectors(restEnd,rest.at);
      newDir.subVectors(end,start);
      // A world-space shortest arc drops the axial twist of a limb when
      // the pelvis turns away. Swing from the body's rotated bind axis so
      // that the coat follows the body even on the far side of a turn.
      restDir.applyQuaternion(rotation);
      qa.setFromUnitVectors(restDir.normalize(),newDir.normalize()).multiply(rotation).multiply(rest.world);
      if(twist)qa.premultiply(qb.setFromAxisAngle(newDir,twist));
      placeRigid(bone,start,qa);
    }
    function placeRigid(bone,start,orientation){
      segmentMatrix.compose(start,orientation,scale);
      bone.parent.updateWorldMatrix(true,false);
      bone.matrix.copy(inverse.copy(bone.parent.matrixWorld).invert()).multiply(segmentMatrix);
      bone.matrixAutoUpdate=false;bone.matrixWorldNeedsUpdate=true;
    }
    const padRotation=Q();
    function orientPad(yawAngle,pitch){
      return padRotation.setFromEuler(angles.set(pitch,yawAngle,0,'YXZ'));
    }
    // Shift weight over the working surface before using the scapula's last
    // few centimetres of travel. Keep the pelvis above the seated floor.
    // A simultaneous cross-desk chord can demand the last part of the
    // working shoulder's glide while the opposite shoulder carries the key.
    function scapulaTravel(leg){
      // Let the scapula follow the shielding wrist on a longer face.
      if(leg.mode==='raise' && leg.shielding){
        const grow=Math.max(0,head.scale.x-1);
        const travel=motion ? .39+.75*grow : snout+leg.cheekRoom+.66*grow;
        return .23+travel*leg.shielding;
      }
      const mouseArm=limbs[0];
      if(mouseArm.mode!=='mouse' && !mouseArm.fromMouse)return .23;
      return leg===mouseArm ? .34 : .40;
    }
    // Long reaches along camera depth need the chest and shoulder behind the
    // wrist before an elbow swivel alone can preserve its visible span.
    const forelegDepth=motion?.53:.48;
    function mouseReach(age){
      // Plant the pad while the shoulder moves first. Let the wrist
      // trail it across the case and settle onto the mouse at 265 ms.
      const delay=.05*(1-smooth(.05,.225,age));
      const u=clamp((age-delay)/.265,0,1);
      return mix(u,smooth(0,1,u),.06);
    }
    // A paw bearing weight on the mouse needs a bent elbow, even while
    // the other paw types. Let the torso and scapula cover the extra reach.
    function maxSpan(limb){
      const support=limb.mode==='mouse'?.47*mouseReach(limb.age):
        limb.mode==='key'?.32*smooth(0,.040,limb.age):0;
      // On deep keys the upper arm can follow through instead of pulling
      // the elbow sideways to preserve the projected forearm length.
      const deep=limb.mode==='key'?smooth(.48,.74,limb.goal.z-limb.home.z):0;
      return (.97-mix(.095,motion?.022:.017,deep)*Math.max(limb.keyLoad,support))*(limb.lenA+limb.lenB);
    }
    const carry=V(),mouseBrace=V(),flat=V(),offsets=limbs.map(()=>V());
    function fitContacts(f) {
      let leadIn=1;
      const floor=limbs[0].mode==='mouse' && limbs[1].mode==='key'?-.28:-.19;
      carry.set(0,0,0);
      for(const [i,limb] of limbs.entries()){
        limb.upper.getWorldPosition(shoulder);
        const aim=limb.mode==='key'?K.keyboard.keyTop(limb.key,p2):limb.goal;
        if(limb.mode==='key' && limbs[0].mode==='mouse'){
          // Feed in the pending wrist position while the other pad bears
          // the mouse. The planted paw must stay on its button at every tick.
          leadIn=smooth(-.08,1,limb.age/f.paws[limb.side].dur);
        }
        p1.copy(limb.offset).applyQuaternion(orientPad(limb.padYaw,limb.padPitch));
        offsets[i].copy(aim).sub(p1).sub(shoulder);
        if(limb.mode!=='fold' && limb.mode!=='gesture' && limb.mode!=='wash' && limb.mode!=='knead')carry.z=Math.max(carry.z,limb.goal.z-p1.z-shoulder.z-forelegDepth-scapulaTravel(limb));
        if(limb.mode==='key' && limbs[1-i].mode==='home')leadIn=Math.min(leadIn,clamp((f.t-limb.strikeTime)/f.paws[limb.side].dur,0,1));
      }
      mouseBrace.setScalar(0);
      // Both hands share one torso. Alternating projections find the nearest
      // stance inside both reach envelopes when holding a mouse and a key.
      for(let pass=0;pass<16;pass++){
        let adjusted=false;
        for(const [i,limb] of limbs.entries()){
          if(!['home','mouse','key'].includes(limb.mode))continue;
          dir.copy(offsets[i]).sub(carry);
          const limit=maxSpan(limb)+scapulaTravel(limb)-.005;
          if(dir.lengthSq()>limit*limit+.000001){
            const drop=Math.max(floor-carry.y,Math.min(0,dir.y*(1-limit/dir.length())));
            carry.y+=drop;
            flat.set(dir.x,0,dir.z);
            const radius=Math.sqrt(Math.max(0,limit*limit-(dir.y-drop)**2));
            if(flat.length()>radius)carry.addScaledVector(flat,1-radius/flat.length());
            adjusted=true;
          }
          // Interpolate from the actual grip, including its extra shift at
          // the far drag stop. Both endpoints keep the mouse within reach.
          if(pass===0 && i===0 && limb.mode==='mouse')mouseBrace.copy(carry);
        }
        if(!adjusted)break;
      }
      if(leadIn<1)carry.lerp(mouseBrace,1-leadIn);
      if(carry.lengthSq()>0){
        base.add(carry);
        matrix.compose(base,rotation,scale);
        root.matrix.copy(inverse.copy(body.matrixWorld).invert()).multiply(matrix);
        root.matrixWorldNeedsUpdate=true;
      }
    }
    const elbowSamples=Array.from({length:80},(_,i)=>{
      const angle=i*2*Math.PI/80;
      return [Math.cos(angle),Math.sin(angle)];
    });
    const elbowCenter=V(),tangent=V(),candidate=V(),ray=V(),pShoulder=V(),pWrist=V();
    function screenRay(point,out){
      out.copy(point).applyMatrix4(K.camera.matrixWorldInverse);
      return out.multiplyScalar(-1/out.z);
    }
    function fitVisibleForearm(limb,radius,settled,keysOnly){
      // The elbow can swivel on a circle without moving either contact or
      // changing either bone. Measure spans in the camera's image plane.
      const restWrist=ray.copy(original.get(limb.paw).at).add(seat);
      const restDepth=-restWrist.applyMatrix4(K.camera.matrixWorldInverse).z;
      const span=.981*limb.lenB/restDepth;
      screenRay(wrist,pWrist);screenRay(shoulder,pShoulder);
      const sx=pWrist.x-pShoulder.x,sy=pWrist.y-pShoulder.y;
      const axisLengthSq=sx*sx+sy*sy+1e-10;
      tangent.crossVectors(dir,pole);
      const gripping=limbs[0].mode==='mouse' && limbs[1].mode==='home';
      const landing=limbs[0].mode==='home' && limbs[1].mode==='home';
      let best=Infinity;
      const other=limb===limbs[0]?limbs[1]:limbs[0];
      // Keep the planted elbow behind the wrist. A shallow strike leaves
      // the shoulder over that pad and needs less sideways rotation.
      const supporting=limb.mode==='home' && other.mode==='key' && limb.age>.30;
      const closeKey=limb.mode==='key' && other.mode==='home'?1-smooth(.21,.38,limb.goal.distanceTo(limb.home)):0;
      const flareCost=supporting?.48:(motion?.11:.22)+.22*limb.keyLoad+.38*closeKey;
      const typing=keysOnly && !landing;
      for(const [c,s] of elbowSamples){
        // Keep the elbow on the caudal side during mouse pickup. The
        // other arc can match the same silhouette but flips through the leg.
        if(gripping && c<.3)continue;
        // A quick chord can otherwise choose the mirror pose for a frame.
        if(typing && (c<-.09 || s*limb.sign<-.26))continue;
        // Returning paws can lie almost side by side. Prefer the outer
        // elbow branch as both wrists settle back under the chest.
        if(landing && (c<.25 || s*limb.sign<-.08))continue;
        // Both elbows face out while carrying the keyboard. The opposite
        // solution on this circle would turn the elbow through the ribs.
        if(limb.slamGrip && (s*limb.sign<-.001 || c<.45))continue;
        candidate.copy(elbowCenter).addScaledVector(pole,radius*c).addScaledVector(tangent,radius*s);
        // Prefer an elbow outside and behind the shoulder–wrist axis. A
        // lifted chord can require the elbow to rotate across that plane.
        const inward=Math.max(0,(elbowCenter.x-candidate.x)*limb.sign,candidate.z-elbowCenter.z);
        screenRay(candidate,ray);
        const dx=pWrist.x-ray.x,dy=pWrist.y-ray.y;
        const length=Math.hypot(dx,dy);
        // The hinge can flex in depth while the front silhouette reads
        // nearly straight. Favor that plane within the visible span budget.
        const flare=Math.abs(dx*sy-dy*sx)/axisLengthSq;
        const error=Math.max(0,Math.abs(length/span-1)-.005);
        const working=error+5*Math.max(0,error-.005)+flareCost*flare+.045*inward+(typing?.094:.009)*(1-c);
        // Keep the forearm visible until the shoulder has settled over the pad.
        const foreshortening=keysOnly?12*Math.max(0,.99-length/span):0;
        const score=limb.slamGrip ? Math.max(0,error-.004)+.004*(1-c) : mix(working,1-c,settled)+foreshortening;
        if(score<best){best=score;elbow.copy(candidate);}
        if(best===0)break;
      }
    }
    // Slide each socket medially in the unloaded pose. Use a fixed offset,
    // independent of the moving wrist, so the chest can lead a mouse pickup.
    const seatedInset=.052+(stance?.inset||0)*.48;
    const bladeOrigin=V(), restingShoulder=V();
    function solveLeg(limb,goal,yawAngle=0,atDesk=false,tuck=0,unseat=1,frontRest=0,boardNap=0,turnPad=tuck){
      const feedingCat=!motion && mealShift<0;
      const fold=frontRest*(feedingCat ? smooth(.24,.825,tuck) : smooth(.3,mealShift<0 ? .97 : .91,tuck));
      const {upper,lower,paw}=limb;
      // Only a sleeping cat folds the wrist onto its side. Support a
      // meal and a long stretch on the soles, with toes facing forward.
      const padAngle=chestDown ? -1+.465*fold : feedingCat ? -.24 : mealShift<0 ? -.06 : -.11;
      orientPad(yawAngle,mix(limb.padPitch,padAngle,turnPad));
      upper.getWorldPosition(shoulder);
      restingShoulder.copy(shoulder);
      wrist.copy(goal).sub(p1.copy(limb.offset).applyQuaternion(padRotation));
      dir.subVectors(wrist,shoulder);
      let distance=Math.max(.0001,dir.length());dir.divideScalar(distance);
      const a=limb.lenA,b=limb.lenB;
      const max=maxSpan(limb), min=Math.sqrt(a*a+b*b-2*a*b*Math.cos(Math.PI/6));
      const glide=clamp(distance-max,0,scapulaTravel(limb));
      shoulder.addScaledVector(dir,glide);
      const freeReach=limbs.some(leg=>leg.freeReach) && limbs.every(leg=>leg.freeReach || leg.mode==='home');
      let settled=0;
      // A neutral shoulder sits above the pad. When one paw works,
      // draw the supporting blade back so the elbow can stay behind
      // the wrist without swinging out on the next key or mouse pickup.
      const keysOnly=atDesk && limbs.every(leg=>(leg.mode==='key' || leg.mode==='home') &&
        !leg.freeReach && !leg.slamGrip && !leg.quietReturn && !leg.fromMouse);
      const nearPad=keysOnly?1-smooth(.06,.46,limb.goal.distanceTo(limb.home)):0;
      const supportLoad=(1-nearPad)*(limbs[0].mode==='mouse' && limbs[1].mode==='home' ?
        smooth(.022,.22,limbs[0].age) :
        // A voluntary tap follows a longer arc. Its shoulder tracks
        // the wrist below, with no abrupt typing brace at either end.
        limbs.some(l=>l.mode==='key' && !l.freeReach || l.mode==='mouse') ? 1 :
        // Only unwind a working brace. A casual reach already has both
        // shoulders over the paws when it hands back to the seated pose.
        limbs.every(l=>l.mode==='home' && !l.quietReturn) ?
          1-smooth(.04,.32,Math.min(limbs[0].age,limbs[1].age)) : 0);
      // At rest the taller breast carries the shoulder over the carpus.
      // Leave some flexion behind the wrist. Resume the load-bearing
      // bend before the opposite paw travels away from its support.
      const seated=stance ? (1-smooth(.025,.175,goal.distanceTo(limb.home)))*(1-supportLoad) : 0;
      const supportY=wrist.y+mix(.955,.95,supportLoad)*a+mix(.895,.79,supportLoad)*b+.029*seated;
      const supportZ=wrist.z+mix(.315,.30,supportLoad)*a-mix(.399,.60,supportLoad)*b+.05*seated;
      if(atDesk){
        const travel=scapulaTravel(limb)-glide;
        const reach=Math.max(limbs[0].goal.distanceTo(limbs[0].home),
                             limbs[1].goal.distanceTo(limbs[1].home));
        const load=smooth(.06,.40,reach);
        // A casual reach starts and finishes on the same elbow branch as
        // a seated support. Switching to the keyboard swivel mid-arc can
        // flip the elbow even when the wrist moved only a few millimetres.
        if(K.shopItems.playPose)settled=1-smooth(.0,.21,K.shopItems.playPose.reach);
        else if(limb.toyReach && limb.mode==='home')settled=1-smooth(0,.62,limb.toyReach);
        else if(freeReach || limb.slamGrip)settled=1-load;
        else if(limb.mode==='fold')settled=smooth(0,limb.foldSpan,limb.age);
        else if(limb.mode==='wash')settled=1-limb.wash;
        else if(limb.mode==='knead' || limb.mode==='beat' || limb.mode==='home' && limbs[1].mode==='beat')settled=1;
        else if(limb.mode==='raise')settled=1-limb.cover;
        else if(limb.mode==='home' && (limb.quietReturn || limbs.some(leg=>leg.mode==='raise' || leg.mode==='wash' || leg.quietReturn)))settled=1;
        else if(limbs[0].mode==='mouse' && limbs[1].mode==='home'){
          // Keep the supporting elbow close until the mouse paw actually lifts.
          settled=1-smooth(.02,.30,limbs[0].age);
        }else if(limbs.every(leg=>leg.mode==='home')){
          // Reverse the shoulder transfer while the mouse paw is still
          // in flight, before either elbow can swivel past the ribs.
          settled=limbs[0].fromMouse && limbs[0].age<=limbs[1].age ? smooth(.04,.38,limbs[0].age) :
            (1-load)*smooth(.25,.45,Math.min(limbs[0].age,limbs[1].age));
        }
        // Let each shoulder settle independently over its own key.
        settled=Math.max(settled,nearPad,.66*limb.rising);
        // When both paws bear weight, the wrist supports a folded forelimb.
        // Let the ribcage breathe past the scapula without swiveling the elbow.
        const planted=1-smooth(.22,.65,Math.hypot(wrist.x-shoulder.x,wrist.z-shoulder.z));
        const margin=Math.max(0,max-distance);
        const lift=Math.min(.16*planted*load,travel,margin);
        const retract=Math.min(.12*planted*(1-load),travel-lift,margin-lift);
        const forward=clamp(wrist.z-shoulder.z-forelegDepth,0,travel-lift)-retract;
        p1.set(-limb.sign*seatedInset*settled,mix(lift,supportY-shoulder.y,settled),mix(forward,supportZ-shoulder.z,settled));
        // Over a planted pad, let the unloaded blade glide with the ribs
        // instead of kicking its elbow sideways on a far key. Follow the
        // returning paw until it settles, including after key-up.
        const other=limb===limbs[0]?limbs[1]:limbs[0];
        if(limb.mode==='home' && !limb.quietReturn && (other.mode==='key' || other.mode==='mouse' ||
           (other.mode==='home' && !other.quietReturn && limb.age>other.age))){
          const brace=smooth(.06,.22,limb.age)*load;
          p1.lerp(p2.set((wrist.x-shoulder.x)*.55,supportY-shoulder.y,supportZ-shoulder.z),brace*.86);
        }
        if(keysOnly && limb.mode==='key'){
          // Follow the lifted carpus instead of flaring the elbow on a high reach.
          const raised=smooth(.24,.45,wrist.y-limb.home.y);
          p1.lerp(p2.set(0,supportY-shoulder.y,supportZ-shoulder.z),raised);
        }
        if(limb.mode==='home' && other.mode==='mouse'){
          // As the other pad leaves the desk, settle this shoulder back.
          p1.z-=.03*smooth(.03,.13,other.age);
        }
        if(limb.knead){
          // Glide the supporting scapula forward and down. The opposite
          // blade follows the flexing wrist back towards the ribs.
          p1.z+=limb.knead*(.146*limb.pressure-.112*limb.flex);
          p1.y-=.047*limb.knead*limb.pressure;
        }
        if(limb.shielding){
          if(motion){
            // Clear the long ears before opening the elbows. A smaller
            // skull leaves less space between the two hanging fringes.
            const compact=Math.max(0,1-head.scale.x);
            p2.set(limb.sign*(.27-.55*compact)*smooth(.22,.70,limb.shielding),-.02,.17+.42*compact);
          }else p2.set(-limb.sign*.05,.14,.15);
          p1.lerp(p2,limb.shielding);
        }
        // Lift the shoulder blade with the case so the elbow remains
        // below it. The paws stay hooked over the same edge.
        if(limb.hoist)p1.lerp(p2.set(.009*limb.sign,.14,-.051),limb.hoist);
        shoulder.add(p1.clampLength(0,travel));
        dir.subVectors(wrist,shoulder);
        distance=Math.max(.0001,dir.length());
        dir.divideScalar(distance);
      }else if(unseat<1){
        // Fade the seated blade support as the chest lowers or the first foot
        // pivots. Dropping it at the first nonzero turn made both elbows pop.
        const support=p1.set(-limb.sign*seatedInset,supportY-shoulder.y,supportZ-shoulder.z);
        shoulder.addScaledVector(support.clampLength(0,scapulaTravel(limb)-glide),1-unseat);
        dir.subVectors(wrist,shoulder);
        distance=Math.max(.0001,dir.length());
        dir.divideScalar(distance);
      }else distance-=glide;
      // Follow the wrist through the step so the elbow doesn't sink below
      // it as the cat crouches. Leave clearance under the longer cheek tufts.
      // For a nap sample the desk plane directly, even over the keycaps.
      const foldedSupport=feedingCat ? wrist.y+(longHair?.058:.108) :
        fold>0 ? (mealShift<0 ? K.keyboard.surfaceAt(wrist.x,wrist.z-.42)+.11 :
          K.keyboard.group.position.y+.108+boardNap*.147+(limb.sign>0?.024+.029*boardNap:0)) : 0;
      if(fold>0){
        // Plan a low elbow just outside and behind the socket. Solve the
        // required shoulder height and depth from the two bone lengths.
        // Without this glide a fixed wrist forces the elbow out to the side.
        const nap=mealShift<0 ? 0 : fold;
        const outside=.043-.03*nap, setback=.13-.06*nap;
        const elbowY=foldedSupport;
        const foreDepth=Math.sqrt(Math.max(0,b*b-(elbowY-wrist.y)**2-outside**2));
        const upperHeight=Math.sqrt(Math.max(0,a*a-outside**2-setback**2));
        p1.set(wrist.x-.050*nap*limb.sign,elbowY+upperHeight,wrist.z-foreDepth+setback).sub(shoulder);
        const travel=feedingCat ? .66 : .37+.65*nap;
        shoulder.addScaledVector(p1.clampLength(0,travel-glide),fold);
        dir.subVectors(wrist,shoulder);
        distance=Math.max(.0001,dir.length());
        dir.divideScalar(distance);
      }
      distance=clamp(distance,min,max);
      wrist.copy(shoulder).addScaledVector(dir,distance);
      const along=(a*a-b*b+distance*distance)/(2*distance);
      if(atDesk)pole.set(limb.sign*.14*(1-settled),-.05,-1).applyAxisAngle(upright,yaw);
      else {
        pole.set(limb.sign*.55,-.12,-1).applyQuaternion(padRotation);
        if(unseat<1)pole.lerp(p1.set(0,-.05,-1).applyAxisAngle(upright,yaw),1-unseat);
      }
      const freePaw=limb.mode==='wash' || limb.mode==='raise' || limb.mode==='fold';
      // The toy target already defines a smooth arc. Keep one caudal
      // elbow branch through the strike instead of solving for key reach.
      if(atDesk)pole.x+=limb.sign*.56*limb.toyReach;
      if(freePaw && atDesk){
        pole.set(1,0,0).cross(dir);
        if(limb.washPole){
          // The shoulder follows the mouse while the other paw comes
          // down. Leave room to bend that wrist across the chest.
          const brace=motion && limb.mode==='fold' && limbs[0].mode==='mouse'?.32:0;
          pole.x+=(limb.washPole+brace)*(limb.mode==='fold'?1-settled:1);
          // Open the elbow beside the chest as the paw uncurls inward.
          if(!motion && limb.mode==='fold')pole.x+=.63*Math.sin(Math.PI*settled);
        }
        if(limb.mode==='raise')pole.x+=limb.sign*(motion?1.36*smooth(.2,.99,limb.shielding):.23*limb.shielding);
      }
      pole.addScaledVector(dir,-pole.dot(dir)).normalize();
      const radius=Math.sqrt(Math.max(0,a*a-along*along));
      elbowCenter.copy(shoulder).addScaledVector(dir,along);
      if(tuck>0 && Math.abs(dir.y)<.999 && radius>.001){
        // The elbow can rotate on a circle about the shoulder–wrist axis.
        // Pick its low point beside the ribs while keeping the pad planted.
        const up=p1.copy(upright).addScaledVector(dir,-dir.y).normalize();
        // Keep the caudal branch from the chest-down pose through the
        // shoulder roll. Reselecting the nearest branch at each frame
        // can flip the elbow across the whole shoulder–wrist axis.
        const sideways=p2.crossVectors(up,dir);
        const underElbow=K.keyboard.surfaceAt(elbowCenter.x,elbowCenter.z);
        // On a stretch the wrist lies over the keys even when the elbow
        // clears the rear edge. Keep the forearm above the last row.
        const support=!frontRest?K.keyboard.group.position.y+.287:mix(underElbow+.11,foldedSupport,fold);
        // Round the instant the hinge lifts off its support circle.
        // A hard clamp here makes the lateral term jump as sqrt(h+1).
        const plane=(support-elbowCenter.y)/(radius*up.y);
        let height=clamp(plane,-1,1);
        const soft=chestDown ? .04*(1-smooth(.76,.94,tuck)) : 0;
        if(soft>0 && plane < -1+soft){
          const lift=Math.max(0,(plane+1+3*soft)/(4*soft));
          height=-1+soft*lift**4;
        }
        const lateral=limb.sign*Math.sqrt(1-height*height);
        pole.lerp(up.multiplyScalar(height).addScaledVector(sideways,lateral),tuck).normalize();
      }
      // As the sternum descends, keep the hinge in the fore-aft plane
      // until the elbow reaches the surface and needs lateral clearance.
      // A residual from the spring after a meal must not override
      // the elbow path of a washing paw once the cat is upright.
      if(tuck>0 && tuck<1 && frontRest>0 && (motion || !atDesk || !freePaw)){
        const sagittal=p1.set(0,-dir.z,dir.y).normalize();
        const clearance=elbowCenter.y+radius*sagittal.y-K.keyboard.surfaceAt(elbowCenter.x,elbowCenter.z);
        const hinge=smooth(.08,.32,clearance)*(1-smooth(.78,.98,tuck));
        pole.lerp(sagittal,hinge*frontRest).normalize();
      }
      // Open the elbow during the lift, before the wrist is moving
      // fastest. Rotate around the shoulder–wrist axis so the pad can
      // stay planted through weight transfer in both directions.
      if(limb.mode==='mouse' && limb.age<.27){
        pole.applyAxisAngle(dir,-.55*smooth(0,.113,limb.age)*(1-smooth(.10,.27,limb.age)));
      }else if(limb.fromMouse && limb.age<.29){
        pole.applyAxisAngle(dir,-.58*(1-smooth(.02,.29,limb.age)));
      }
      elbow.copy(elbowCenter).addScaledVector(pole,radius);
      const swivel=atDesk && settled<1 && !freePaw && !K.shopItems.playPose && !limb.toyReach && !freeReach;
      if(swivel){
        // A cat folds both elbows back together when the board rises.
        // Optimising the projected length here can flip the hinge in
        // one frame when the first paw just clears the desk.
        if(limb.slamGrip && !motion)tangent.crossVectors(dir,pole);
        else fitVisibleForearm(limb,radius,settled,keysOnly);
      }
      if(swivel && limb.rising){
        // Unfold the swivel over the remaining approach to the cap.
        candidate.copy(elbowCenter).addScaledVector(pole,radius);
        elbow.lerp(candidate,limb.rising).sub(elbowCenter).setLength(radius).add(elbowCenter);
      }
      if(swivel && limb.clearTail){
        // Make room with the elbow, keeping the carpus over the pad.
        // Sweep around the shoulder–wrist axis so the toe stays planted
        // and neither segment changes length.
        candidate.copy(elbowCenter).addScaledVector(pole,-.50*radius).addScaledVector(tangent,.866*radius);
        elbow.lerp(candidate,.89*limb.clearTail*(1-.58*smooth(.50,.725,wrist.y))).sub(elbowCenter).setLength(radius).add(elbowCenter);
      }
      if(swivel && limb.slamGrip && radius>.001){
        // At impact, two swivels can project to the same forearm length.
        // Limit rotation on the hinge circle, keeping both ends fixed.
        const radial=p1.subVectors(elbow,elbowCenter);
        const desired=motion ? Math.atan2(radial.dot(tangent),radial.dot(pole)) : -.19*limb.sign*limb.hoist;
        const previous=limb.gripAngle??desired;
        const angle=previous+clamp(desired-previous,-limb.gripTurn,limb.gripTurn);
        limb.gripAngle=angle;
        elbow.copy(elbowCenter).addScaledVector(pole,radius*Math.cos(angle)).addScaledVector(tangent,radius*Math.sin(angle));
      }else limb.gripAngle=null;
      // The scapula slides over the ribs while its socket follows the paw.
      // Its upper edge travels less, allowing the blade to rotate under the coat.
      const blade=limb.scapula;
      blade.getWorldPosition(bladeOrigin);
      bladeOrigin.addScaledVector(p1.subVectors(shoulder,restingShoulder),.42);
      placeSegment(blade,bladeOrigin,shoulder,original.get(upper).at);
      placeSegment(upper,shoulder,elbow,original.get(lower).at);
      // Rotate the forearm with the wrist. Turning just the foot
      // collapses the blended ring between radius and carpus.
      const folding=limb.mode==='fold' && limb.washPole ? 1-settled : 0;
      const pronation=motion ? (limb.mode==='raise'?1.45*limb.sign*limb.shielding:0) :
        -1.03*limb.wash*(limb.mode==='wash'?1:folding);
      placeSegment(lower,elbow,wrist,original.get(paw).at,pronation);
      lower.updateWorldMatrix(true,false);
      segmentMatrix.compose(wrist,padRotation.multiply(original.get(paw).world),scale);
      paw.matrix.copy(inverse.copy(lower.matrixWorld).invert()).multiply(segmentMatrix);
      paw.matrixAutoUpdate=false;paw.matrixWorldNeedsUpdate=true;
    }
    // The five joints solve the moving contact. The Blender shape keys
    // keep the coat around that arc, clear of the folding thigh.
    const tailCoat=req('Tail'),tailStart=tail.map(()=>Q());
    const tailNodes=[...tail,tailTip],tailPoints=tailNodes.map(()=>V());
    const mealDirs=[V(.77,-.31,-.58),V(.945,-.23,.215),V(.47,-.036,.88),V(.12,.017,.995),V(-.14,.03,.99)].map(v=>v.normalize());
    const stretchDirs=[V(.38,.76,-.55),V(.43,.87,-.22),V(.55,.78,.27),V(.14,.53,.84),V(-.61,-.14,.79)].map(v=>v.normalize());
    const tailBind=tailNodes.map(node=>node.getWorldPosition(V()));
    const lengths=tail.map((_,i)=>tailBind[i].distanceTo(tailBind[i+1]));
    // Solve a separate curve around the outside of the haunch. Interpolating
    // just the tip in a straight line used to cut through the back leg.
    const tailArc=tailNodes.map(()=>V());
    const tailTarget=V(),tailOrigin=V();
    // The outside of the coat supports the seated curl. Measure its lowest
    // rings after morphs and skinning. A Maine Coon plume needs more space
    // under the bone than the narrow end of a seal point's tail.
    const underside=[],plume=[];
    const knots=tailCoat.geometry.attributes.position;
    for(let i=0;i<knots.count;i++){
      if(knots.getX(i)<.20)continue;
      plume.push(i);
      if(knots.getY(i)<.48)underside.push(i);
    }
    const tailAxis=V();
    // Lower the cheek onto the actual wrist. The paw mesh is shared, but
    // the chin on a Devon sits much higher than on a round-faced shorthair.
    // Work in desk space so a keyboard nap and a roll use the same support.
    function contactSurface(mesh,limit,trackEdges=false){
      const {position,skinWeight,skinIndex}=mesh.geometry.attributes;
      const indices=mesh.geometry.index.array;
      const ids=[],vertices=[],faces=[];
      const bone=mesh.skeleton.bones.indexOf(head);
      for(let i=0;i<position.count;i++){
        if(position.getY(i)>limit)continue;
        // A long coat can include a ruff bound to the ribcage.
        if(mesh===skull && (skinIndex.getX(i)!==bone || skinWeight.getX(i)<.99))continue;
        ids.push(i);vertices[i]=V();
      }
      const edges=[],seen=trackEdges?new Set():null;
      for(let j=0;j<indices.length;j+=3){
        const a=vertices[indices[j]],b=vertices[indices[j+1]],c=vertices[indices[j+2]];
        if(a && b && c){
          faces.push(a,b,c);
          if(trackEdges){
            for(let k=0;k<3;k++){
              const start=indices[j+k],end=indices[j+(k+1)%3];
              const pair=Math.min(start,end)*position.count+Math.max(start,end);
              if(seen.has(pair))continue;
              seen.add(pair);
              edges.push(vertices[start],vertices[end]);
            }
          }
        }
      }
      return {points:ids.map(i=>vertices[i]),faces,edges,update(forward=false){
        this.high=-Infinity;this.low=Infinity;
        for(const i of ids){
          const v=posedPoint.call(mesh,i,vertices[i]);
          // A nap uses the height over the desk. For a face wash the
          // same contact calculation measures clearance toward the nose.
          if(forward)v.set(v.x,v.z,v.y);
          const y=v.y;
          this.high=Math.max(this.high,y);
          this.low=Math.min(this.low,y);
        }
      }};
    }
    // A vertex can touch the middle of a face. Project both directions
    // and keep the highest support, including any existing penetration.
    function supportHeight({faces},{points,low,high},side,best){
      const bottom=side>0?low:-high;
      for(let j=0;j<faces.length;j+=3){
        const a=faces[j],b=faces[j+1],c=faces[j+2];
        const top=Math.max(side*a.y,side*b.y,side*c.y)-best;
        if(top<bottom)continue;
        const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x);
        const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z);
        const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
        const area=bx*cz-cx*bz;
        if(Math.abs(area)<1e-9)continue;
        for(const p of points){
          if(side*p.y>top || p.x<x0 || p.x>x1 || p.z<z0 || p.z>z1)continue;
          const dx=p.x-a.x,dz=p.z-a.z,u=(dx*cz-dz*cx)/area,v=(dz*bx-dx*bz)/area;
          if(u<0 || v<0 || u+v>1)continue;
          best=Math.max(best,side*(a.y-p.y+u*(b.y-a.y)+v*(c.y-a.y)));
        }
      }
      return best;
    }
    // Let the cheek meet the paw at the top of the stroke. Include
    // the individual muzzle and whiskers as the paw rolls back down.
    let faceBrush,brushPaw,flagPaw,shaft;
    function fitFlag(group,wave){
      // Seat the pole behind the curled toes. Measure the back of the
      // actual bent paw in pole space, including a different coat width.
      const paw=limbs[0];
      flagPaw??=contactSurface(paw.fur,.36);
      if(!shaft){
        shaft={points:[],high:.018,low:0};
        for(let j=0;j<10;j++)for(const x of [-.014,-.008,0,.008,.014]){
          shaft.points.push(V(x,Math.sqrt(.018**2-x*x),-.075+j*.016));
        }
      }
      paw.upper.updateWorldMatrix(true,true);
      paw.toe.getWorldPosition(group.position);
      group.position.x+=.016-.134*Math.sin(paw.padYaw);group.position.y+=.072;
      group.rotation.set(.30,.12*wave,.08+.19*wave);
      flagPaw.update();
      qb.copy(group.quaternion).invert();
      for(const v of flagPaw.points){
        v.sub(group.position).applyQuaternion(qb);
        v.set(v.x,v.z,v.y);
      }
      const offset=supportHeight(flagPaw,shaft,-1,-Infinity);
      group.translateZ(Number.isFinite(offset)?-offset:-.14);
    }
    function fitWash(leg){
      const u=leg.washPhase;
      if(u<.18 || u>.83)return;
      faceBrush??=[skull,jaw,req('Whiskers.L'),eyes[1]].map(g=>contactSurface(g,2.45));
      brushPaw??=contactSurface(leg.fur,.431);
      head.updateWorldMatrix(true,true);
      leg.upper.updateWorldMatrix(true,true);
      brushPaw.update(true);
      let depth=-Infinity;
      for(const mesh of faceBrush){
        mesh.update(true);
        depth=supportHeight(mesh,brushPaw,1,depth);
        depth=supportHeight(brushPaw,mesh,-1,depth);
      }
      if(!Number.isFinite(depth))return;
      const touch=smooth(.469,.562,u)*(1-smooth(.685,.769,u));
      const room=mix(.038,.009,touch);
      const descend=smooth(.606,.661,u)*(1-smooth(.744,.785,u));
      const reach=smooth(.418,.550,u)*(1-smooth(.689,.777,u));
      // On interruption let the paw clear the whiskers before the cheek returns.
      const retreat=leg.mode==='fold'?smooth(0,.30*leg.foldSpan,leg.age):0;
      const meet=leg.mode==='fold'?Math.max(0,depth+.011+.051*retreat):clamp(depth+room,-.099,.154)*reach;
      // The forearm passes the whisker tips just before the paw
      // reaches the brow. Release that clearance as the cheek leans in.
      const arc=snout*smooth(.40,.49,u)*(1-smooth(.52,.565,u))*(1-retreat);
      const offset=Math.max((depth+.011+.029*descend)*smooth(.187,.239,u),meet)+arc;
      head.parent.getWorldQuaternion(qa).invert();
      head.position.add(p1.set(0,0,-offset).applyQuaternion(qa));
    }
    let cheek,wrists,pillowHeight=0;
    // A long cheek lock can cross the wrist between vertices, including
    // when the cat has settled on the keyboard or completely rolled over.
    // Reject edges below the cheek before testing the projected crossings.
    function edgeSupport(paw,cheek,best){
      const face=cheek.edges;
      for(let i=0;i<paw.length;i+=2){
        const a=paw[i],b=paw[i+1];
        const ceiling=Math.max(a.y,b.y)-best;
        if(ceiling<cheek.low)continue;
        const dx=b.x-a.x,dz=b.z-a.z;
        const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x);
        const z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z);
        for(let j=0;j<face.length;j+=2){
          const c=face[j],d=face[j+1];
          if(Math.min(c.y,d.y)>ceiling || Math.max(c.x,d.x)<x0 || Math.min(c.x,d.x)>x1 ||
            Math.max(c.z,d.z)<z0 || Math.min(c.z,d.z)>z1)continue;
          const ex=d.x-c.x,ez=d.z-c.z,cross=dx*ez-dz*ex;
          if(Math.abs(cross)<1e-9)continue;
          const x=c.x-a.x,z=c.z-a.z,t=(x*ez-z*ex)/cross,u=(x*dz-z*dx)/cross;
          if(t>=0 && t<=1 && u>=0 && u<=1)best=Math.max(best,mix(a.y,b.y,t)-mix(c.y,d.y,u));
        }
      }
      return best;
    }
    function cheekHeight(clearance){
      cheek??=contactSurface(skull,1.895,longHair);
      wrists??=limbs.map(leg=>contactSurface(leg.fur,.52,longHair));
      head.updateWorldMatrix(true,false);
      cheek.update();
      let offset=-Infinity;
      for(const paw of wrists){
        paw.update();
        offset=supportHeight(paw,cheek,1,offset);
        offset=supportHeight(cheek,paw,-1,offset);
        if(longHair)offset=edgeSupport(paw.edges,cheek,offset);
      }
      return Number.isFinite(offset)?clamp(offset+clearance,-.25,.24):0;
    }
    const feelers=motion ? null : [req('Whiskers.R'),req('Whiskers.L')];
    function supportCheek(f,nap,pillow,awake,advance){
      if(character)faceMorph(feelers[0],'Brush',smooth(.17,.76,pillow)*nap);
      if(nap<.02){
        if(advance)pillowHeight=0;
        return;
      }
      // Once the head leaves the paw, release the correction along with
      // the spine. Chasing the receding wrist during wake makes a head pop.
      if(advance && !f.state.lying?.up && nap>.946){
        // Leave room for the whiskers as the cheek crosses the wrist,
        // then let the weight settle back onto the outermost toes.
        const brush=smooth(.55,.75,sideRoll)*(1-.5*smooth(.80,1,sideRoll));
        const fit=cheekHeight(mix(awake,.009+.014*brush,pillow));
        const ease=K.approach(18,f.dt)*smooth(.946,.996,nap);
        pillowHeight=mix(pillowHeight,fit,ease);
        if(pillow>.85 && nap>.99)pillowHeight=Math.max(pillowHeight,fit);
      }
      const shift=smooth(.10,.95,nap)*pillowHeight;
      head.parent.getWorldQuaternion(qa).invert();
      head.position.add(p1.set(0,shift,0).applyQuaternion(qa));
    }

    const {update:shapeTail,longHair}=motion?{}:K.felineTail(tailCoat,tail[0],1-uncoil,posedPoint,limbs[1]);
    // During a nap the tail lies along the depth of the desk, pointing
    // forward on the desk and backward when sleeping on the keyboard.
    // Lift the plume around the same hip joint, in the relevant plane.
    function restOnDesk(amount,depth=0,release=0,back=0){
      if(amount<=0 || !underside.length)return;
      tail[0].updateWorldMatrix(true,true);
      tailOrigin.setFromMatrixPosition(tail[0].matrixWorld);
      const base=tail[0];
      const level=K.keyboard.group.position.y-.002-tailOrigin.y;
      // The low bend of a wag can be almost directly behind the root.
      // Follow it in depth, keeping a useful lever throughout the roll.
      const lateral=depth ? 0 : Math.sqrt(1-back*back);
      const forward=depth || -back;
      // In a nap the shaft turns along the desk. Let the lower hairs
      // carry the weight even when a narrow brush would hang in the air.
      const settle=depth && !motion ? smooth(.81,.99,settled) : 0;
      let tangent=release===1 && !settle ? 0 : -.15;
      for(const i of release>0?plume:underside){
        posedPoint.call(tailCoat,i,p2);
        const arm=lateral*(p2.x-tailOrigin.x)+forward*(p2.z-tailOrigin.z);
        if(arm<.07)continue;
        // Solve the contact rotation with tan(theta/2). The short
        // lever at the first bend needs the same precision as the tip.
        const h=p2.y-tailOrigin.y;
        const radius=arm*arm+h*h-level*level;
        tangent=Math.max(tangent,(level-h)/(arm+Math.sqrt(Math.max(0,radius))));
      }
      if(!tangent)return;
      // Ease out the downward pull only. A low ring still has to clear
      // the desk, even while the opposite end is lifting towards Space.
      const roll=2*Math.atan(tangent)*(tangent<0?1-release*(1-settle):1);
      const support=roll>0 && !depth ? smooth(0,.10,amount) : amount;
      base.parent.getWorldQuaternion(qa).invert();
      tailAxis.set(-forward,0,lateral).applyQuaternion(qa);
      qb.setFromAxisAngle(tailAxis,clamp(roll,-.28,.28)*support);
      if(base.matrixAutoUpdate)base.quaternion.premultiply(qb);
      else{
        // During a partial reach the IK writes the joint directly.
        // Rotate that solved arc around its root, preserving its origin.
        p2.setFromMatrixPosition(base.matrix);
        base.matrix.setPosition(0,0,0).premultiply(segmentMatrix.makeRotationFromQuaternion(qb)).setPosition(p2);
        base.matrixWorldNeedsUpdate=true;
      }
    }
    function wristOverBar(toe){
      return smooth(.34,.53,toe.x)*(1-smooth(.598,.72,toe.z));
    }
    // Pick a contact on the flat part of Space, to one side of the
    // working pad. The shortest boards leave less room between the
    // modifier and the haunch. A spaniel has a lower, wider brush.
    function tailLandingOffset(x,bar,room,offset){
      const outer=bar+.126-.245*smooth(.52,.72,bar);
      if(x<outer)return room-(motion?mix(.055,.126,smooth(.59,.74,bar)):0);
      const brush=longHair?.008*smooth(.49,.62,bar):0;
      const hip=mix(.38,.451,smooth(.34,.40,bar))+brush-(motion?.043*(1-smooth(.4,.55,bar)):0);
      const clearance=motion?.404:mix(.354,.303,smooth(.593,.741,bar));
      return clamp(Math.max(hip,x-clearance)-bar,-room,offset);
    }
    function reachTail(target,weight,keyShare,underWrist,sweep,returning){
      // The spaniel sweeps a longer arc past a planted wrist. Delay the
      // inward turn slightly, then catch up before the tip takes weight.
      if(motion && underWrist)weight-=.08*underWrist*smooth(.57,.89,weight)*smooth(0,.096,1-weight);
      // Fold the last links under a planted paw. Relax the fold at
      // contact so the tip stays on the moving key, including release.
      // A cat reaching for the far corner passes the upper arm sooner.
      // Near the centre leave room for the plume to unfold first.
      const roll=motion?0:smooth(.91,1.18,limbs[1].goal.x);
      const fold=smooth(.47-.10*roll,.75-.055*roll,weight);
      const tuck=underWrist*fold*smooth(0,.158,1-weight);
      // Guide the middle links around the haunch as the hook comes
      // forward. The offset peaks one third of the way to the key,
      // then goes to zero with zero slope at contact.
      const clearance=sweep*keyShare*6.75*weight*(1-weight)**2;
      const last=tail.length;
      tailNodes.forEach((node,i)=>node.getWorldPosition(tailPoints[i]));
      if(weight<1)tail.forEach((node,i)=>node.getWorldQuaternion(tailStart[i]));
      tailOrigin.copy(tailPoints[0]);tailTarget.copy(target);
      tailArc[0].copy(tailOrigin);
      tailArc[last].copy(tailTarget);
      // The pat and the keystroke can overlap on waking. Start with the
      // desk arc, then open the same curve out over the keyboard lip.
      tailArc[1].set(.62,-.32,-.17).lerp(p1.set(.734,-.314,-.095),keyShare).add(tailOrigin);
      tailArc[2].set(.89,-.19,-.018).lerp(p1.set(.825,-.27,.37),keyShare).add(tailOrigin);
      tailArc[3].set(1.09,-.129,.195).add(tailOrigin);
      p1.set(.25,.111,-.337).add(tailTarget);
      p1.x=Math.max(p1.x,tailOrigin.x+.755);
      // Curve the distal links behind the wrist. Let the middle of the
      // plume pass outside the hock before it turns towards the key.
      const bend=underWrist*smooth(.51,.86,weight)*
        mix(.83,1,smooth(.408,.55,tailTarget.x))*(1-smooth(.80,.94,tailTarget.x));
      if(!motion){
        const flank=bend*(1-smooth(.41,.62,tailTarget.x));
        tailArc[2].x+=.087*flank;
        tailArc[1].x+=.072*flank;
      }
      p1.x=mix(p1.x,Math.max(tailTarget.x+.261,tailOrigin.x+.636),bend);
      p1.z-=.051*bend;
      tailArc[3].lerp(p1,keyShare);
      p1.set(.122-.041*bend,.17-.024*bend+(motion?.027*underWrist:0),-.098-.041*bend);
      tailArc[4].set(-.016,.148,-.085).lerp(p1.setLength(lengths[4]),keyShare).add(tailTarget);
      // Solve from contact to root and back, including the last short
      // segment. The same fixed lengths apply to Space and the desk tap.
      for(let pass=0;pass<24;pass++){
        tailArc[last].copy(tailTarget);
        for(let i=last-1;i>=0;i--){
          dir.subVectors(tailArc[i],tailArc[i+1]).normalize();
          tailArc[i].copy(tailArc[i+1]).addScaledVector(dir,lengths[i]);
        }
        tailArc[0].copy(tailOrigin);
        for(let i=0;i<last;i++){
          dir.subVectors(tailArc[i+1],tailArc[i]).normalize();
          tailArc[i+1].copy(tailArc[i]).addScaledVector(dir,lengths[i]);
        }
        if(tailArc[last].distanceToSquared(tailTarget)<.000001)break;
      }
      // Rotate each segment toward the contact arc, keeping the curl
      // round through the lift and the reversal.
      for(let i=0;i<last;i++){
        dir.subVectors(tailPoints[i+1],tailPoints[i]).normalize();
        p1.subVectors(tailArc[i+1],tailArc[i]);
        qa.setFromUnitVectors(dir,p1.normalize());
        dir.applyQuaternion(qb.identity().slerp(qa,weight));
        if(clearance && i>0 && i<4){
          dir.x+=(.48-.43*returning)*clearance;
          dir.z-=(.22+.158*returning)*clearance;
          dir.normalize();
        }
        // Lead with the base. The free end passes outside the hock on
        // both the approach and the return, without sliding the pad.
        if(keyShare && i>1){
          // Open the middle bend beside a planted wrist. Swinging the
          // tip out too would bring it back across the forearm.
          const lead=motion?.24:.32+(i===2?underWrist*(.09*roll+.233*(1-smooth(.71,.82,weight))):0);
          dir.x+=lead*keyShare*Math.sin(Math.PI*weight);
          if(i===2)dir.y-=(motion?.225:.393)*tuck;
          if(i===3)dir.z-=(motion?.638:.49)*tuck;
          if(i===4){
            dir.y+=(motion?.374:.535)*tuck;
            if(motion)dir.z-=.58*tuck;
          }
          dir.normalize();
        }
        tailTarget.copy(tailOrigin).addScaledVector(dir,lengths[i]);
        p1.subVectors(tailBind[i+1],tailBind[i]).normalize();
        qa.setFromUnitVectors(p1,dir).multiply(original.get(tail[i]).world);
        if(weight<1){
          // Carry the idle roll into the swing so the coat never flips
          // as the first joint leaves, or returns to, its resting pose.
          p1.subVectors(tailPoints[i+1],tailPoints[i]).normalize();
          qb.setFromUnitVectors(p1,dir).multiply(tailStart[i]);
          qa.slerp(qb,1-weight);
        }
        placeRigid(tail[i],tailOrigin,qa);
        tailOrigin.copy(tailTarget);
      }
    }
    // The GLB paints the tongue inside the lips. For grooming it must
    // extend beyond that seam, curve over the paw and follow the fur.
    const tongue=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),
      new THREE.MeshBasicMaterial({vertexColors:true}));
    tongue.name='Wash tongue';
    tongue.visible=false;
    head.add(tongue);
    const surface=tongue.geometry.attributes.position;
    const colors=new THREE.Float32BufferAttribute(new Float32Array(surface.count*3),3);
    for(let i=0;i<surface.count;i++){
      const x=surface.getX(i),y=surface.getY(i),z=(surface.getZ(i)+1)*.5;
      const groove=(1-smooth(.02,.19,Math.abs(x)))*(1-smooth(.5,.9,z));
      const light=.5+.3*y+.2*z-.28*groove;
      surface.setXYZ(i,x*(.45+.55*smooth(0,.63,z)),y-.21*Math.sin(Math.PI*z)-.08*groove,z);
      colors.setXYZ(i,.84+.16*light,.33+.30*light,.43+.25*light);
    }
    tongue.geometry.setAttribute('color',colors);
    if(!motion){
      // Curl the same tongue upward over the nose after closing the jaw.
      // The tip follows the bridge and the base stays tucked behind the lip.
      const curled=surface.clone();
      for(let i=0;i<surface.count;i++){
        const x=surface.getX(i),y=surface.getY(i),u=surface.getZ(i);
        const a=1.91*u-.26;
        const arc=Math.sin(Math.PI*u);
        curled.setXYZ(i,x,3.98*(1-Math.cos(a))+.80*y*Math.cos(a),
          .62*Math.sin(a)-.15*y*Math.sin(a)+.18*arc);
      }
      tongue.geometry.morphAttributes.position=[curled];
      tongue.material.morphTargets=true;
      tongue.updateMorphTargets();
    }
    const pawFur=req('Foreleg.L');
    // Lick the inside edge of the raised foot. Choose the end points
    // on the actual skin since the wrist and the toes share weights.
    function lickPoint(x,height,forward){
      const target=p1.set(x,height,forward).add(limbs[1].bind);
      const position=pawFur.geometry.attributes.position;
      let nearest=0,best=Infinity;
      for(let i=0;i<position.count;i++){
        const d=p2.fromBufferAttribute(position,i).applyMatrix4(pawFur.matrixWorld).distanceToSquared(target);
        if(d<best){nearest=i;best=d;}
      }
      return nearest;
    }
    const knuckle=motion?lickPoint(-.108,.070,.051):lickPoint(-.075,.024,.025);
    const toeBack=motion?lickPoint(-.108,.048,.101):lickPoint(-.075,.024,.075);
    const forwardTip=V(0,0,1);
    function lickNose(phase,amount){
      const up=smooth(.688,.788,phase);
      const reach=smooth(0,.83,amount);
      tongue.visible=true;
      mouth.getWorldPosition(p1);
      head.worldToLocal(p1);
      qa.copy(original.get(head).world).invert();
      tongue.position.set(0,-.019,.003).applyQuaternion(qa).add(p1);
      tongue.scale.set(.038*reach,.026*reach,.086*reach);
      tongue.morphTargetInfluences[0]=up;
      const drift=smooth(.69,.85,phase);
      qb.setFromEuler(angles.set(.18*(1-up),-.16+.32*drift,.21-.72*drift,'ZXY'));
      tongue.quaternion.copy(qa).multiply(qb);
    }
    function lapPaw(phase,lick,opening){
      if(!motion)tongue.morphTargetInfluences[0]=0;
      tongue.visible=lick>.02;
      if(!tongue.visible)return;
      const extend=smooth(.02,.70,lick);
      const stroke=smooth(-.027,.022,lickOffset(phase));
      pawFur.boneTransform(knuckle,p1);
      pawFur.boneTransform(toeBack,p2);
      p1.lerp(p2,stroke).applyMatrix4(pawFur.matrixWorld);
      head.worldToLocal(p1);
      mouth.getWorldPosition(p2);
      head.worldToLocal(p2);
      tongue.position.set(0,-.013-.041*opening,-.012).applyQuaternion(qa.copy(original.get(head).world).invert()).add(p2);
      dir.subVectors(p1,tongue.position);
      tongue.scale.set(.037*extend,.013*extend,dir.length()*extend);
      tongue.quaternion.setFromUnitVectors(forwardTip,dir.normalize());
    }
    // Fold closer to a short face once both wrists clear the whiskers.
    let pawCover=0;
    const shieldPitch=3.23;
    const shieldDepth=snout+(longHair?.231:.18+.056*smooth(.30,.34,eyePin.position.z));
    // Follow the same animated eye and mouth anchors, with different
    // timing for the cat's wet wipe and the spaniel's paw clean-up.
    const wipeAt=motion?.wipeAt ?? (u=>smooth(.38,.57,u)*(1-smooth(.60,.80,u)));
    const lickOffset=motion?.lickOffset ?? (u=>u-(u<.3175?.265:.37));
    const lickAt=u=>1-smooth(0,.051,Math.abs(lickOffset(u)));
    function washContact(out,phase){
      mouth.getWorldPosition(out);
      const wipe=wipeAt(phase);
      eyePin.getWorldPosition(ray);
      out.lerp(ray,.85*wipe);
      if(motion)return motion.groom(out,phase,wipe);
      // The target is the bottom of the pad. Keep the back of the
      // folded toes outside the muzzle even as the wrist rolls in.
      const wet=1-smooth(.395,.51,phase);
      // Lift outside the whisker fan and come down over the eye
      // toward the nose. The return stroke follows the wet inner edge.
      const sweep=smooth(.409,.546,phase)*(1-smooth(.58,.79,phase));
      const crook=smooth(.24,.37,phase)*(1-smooth(.58,.75,phase));
      const outward=Math.sin(Math.PI*smooth(.379,.565,phase));
      const inward=Math.sin(Math.PI*smooth(.56,.78,phase));
      out.x+=-.019+.199*wipe+.153*outward-.051*inward+.021*crook;
      out.y+=.134*wipe-.123*wet-.035*(1-wet)*(1-wipe);
      out.z+=.095+.093*smooth(.36,.45,phase)-.211*sweep;
      return true;
    }
    function prepareGoal(limb,f){
      const p=f.paws[limb.side];
      homePad(limb,limb.home);
      const broken=f.state.boardSlam!=null && !f.slamLift;
      if(broken){
        // The two moving halves replace the single visible mesh. Keep
        // the same resting lip as they rejoin, never drop to the floor.
        K.keyboard.rearLip(limb.home.x,limb.home);
        limb.home.z-=.032;
      }
      if(!initialized){limb.from.copy(limb.home);limb.last.copy(limb.home);limb.age=1;}
      // Only privacy and assistant gestures lift paws to the face.
      const link=f.link;
      // A pointer press can arrive during the short hold after unlock.
      // Unfold the mouse-side wrist before pulling it across the muzzle.
      const shield=smooth(0,1,pawCover);
      const shielding=p.onMouse ? Math.min(shield,Math.max(0,limb.shielding-5*f.dt)) : shield;
      const cover=shielding || link.peek || (limb.side==='L'?link.flag:0);
      const washing=limb.side==='R' && f.state.act?.kind==='groom' && !f.state.lying;
      const kneading=f.state.purr>.60 && !f.state.scene && !f.state.lying && f.t-f.state.lastKey>1.2;
      let mode='home';
      if(f.slamLift)mode='gesture';
      else if(p.down && p.key)mode='key';
      else if(p.onMouse && (!shielding || limb.padPitch>-1.55))mode='mouse';
      else if(cover>.001)mode='raise';
      else if(limb.side==='L' && (link.tap || link.pat))mode='tap';
      else if(link?.sway && limb.side==='R')mode='beat';
      else if(washing)mode='wash';
      else if(kneading)mode='knead';
      else if(f.acting && !f.state.lying || (limb.side==='L'?f.actingLeft:f.actingRight))mode='gesture';
      // The beat curls the toes forward on landing. Keep both the tapping
      // pad and its support on the narrow case lip, clear of the cap skirts.
      // Leave the authored grip, sleep and reach anchors unchanged.
      if((mode==='beat' || mode==='home') && K.keyboard.group.visible &&
          !broken && !f.state.lying && !f.turn && (link.listening || link.outro)){
        limb.home.z-=.057*(link.listening?1:link.outro);
      }
      // Keep a continuous hinge plane through the lift and back onto the desk.
      // The projected forearm length can shorten as the paw approaches the face.
      // A raised playing paw still has to clear the ribs on the way
      // down, even after a physical input has dismissed the toy.
      if(K.shopItems.playPose){
        limb.toyReach=K.shopItems.playPose.reach;
        limb.toyDecay=4*limb.toyReach;
      }else if(limb.toyReach){
        const lower=!motion && limb.side==='R' && (mode==='home'||mode==='key');
        limb.toyReach=lower?Math.max(0,limb.toyReach-limb.toyDecay*f.dt):0;
      }
      limb.shielding=shielding;
      // The other wrist stays up as the head turns into a stroke
      // or leans after the mouse. Clear the cheek until it returns.
      limb.cheekRoom=shielding && !motion ?
        .075*Math.max(f.state.rub,mouseSupport,shielding-limbs[0].shielding)*smooth(.32,.92,shielding) : 0;
      if(mode!=='home')limb.followedKey=mode==='key' && p.stroke?.gesture;
      if(mode==='raise')limb.cover=cover;
      const washPhase=washing?clamp((f.t-f.state.act.t0)/f.state.act.dur,0,1):0;
      // A withdrawal still needs the last amount of contact at the brow.
      if(washing)limb.wash=smooth(.03,.26,washPhase)*(1-smooth(motion?.80:.76,.98,washPhase));
      limb.quietReturn=mode==='home' && (limb.mode==='raise' || limb.mode==='wash' || limb.mode==='knead' || limb.mode==='beat' || limb.mode==='tap' || limb.freeReach || limb.quietReturn && limb.age<.45);
      limb.fromMouse=mode==='home' && (limb.mode==='mouse' || limb.fromMouse && limb.age<.45);
      limb.slamGrip=f.slamLift || broken;
      limb.hoist=motion?0:f.hoist||0;
      limb.gripTurn=(motion?24:10)*f.dt;
      if(mode!==limb.mode)limb.fromTap=!motion && mode==='home' && limb.mode==='key' && limb.freeReach;
      limb.freeReach=mode==='gesture' && !limb.slamGrip || mode==='key' && p.nudge;
      // If input interrupts a face rub, keep its elbow on the same
      // hinge plane until the palm is low enough to return to desk IK.
      if(mode==='home' && initialized){
        const spanielWash=motion && limb.mode==='wash';
        if((limb.mode==='wash'||limb.mode==='raise') && limb.last.y-limb.home.y>(spanielWash?.046:.18)){
          limb.foldPitch=limb.padPitch;
          limb.foldYaw=limb.padYaw;
          limb.foldSpan=.065+.05*smooth(.18,1.24,limb.last.y-limb.home.y);
          // A pet or pointer move leaves time for a soft return. A
          // queued key needs the paw clear for the next downstroke.
          if(limb.mode==='wash' && f.t-f.state.lastUserKey>.25)limb.foldSpan*=2.1;
          mode='fold';
        }else if(limb.mode==='fold' && limb.age<limb.foldSpan)mode='fold';
      }
      const started=mode!==limb.mode || mode==='key'&&(limb.key!==p.key || limb.strikeTime!==p.t0);
      if(started){
        limb.fromWash=mode==='key' && !motion && limb.mode==='fold' && !!limb.washPole;
        limb.fromWake=mode==='key' && limb.readyKey===p.key;
        limb.fromKey=mode==='key' && limb.mode==='key';
        limb.from.copy(limb.last);limb.age=0;limb.mode=mode;limb.key=p.key;limb.strikeTime=p.t0;
      }
      limb.age+=f.dt;
      const brace=limb.side==='R' && f.paws.L.onMouse && mode==='home';
      limb.brace=clamp(limb.brace+(brace?1:-1)*f.dt/.20,0,1);

      // The strike supplies its intended reach before the pad has travelled.
      // Unload more slowly so lifting the wrist leads the return of the chest.
      const target=limb.goal;
      let load=0;
      // Begin lifting the queued paw as the shoulders come up. The spring
      // slows near vertical, so use its square root for a steady reach.
      let ready=0;
      if(mode==='home' && p.riseKey && !f.turn){
        // The first paw back on the rim carries the chest until its
        // partner lands. Give that support more time over the keycaps.
        const start=limb.sign<0 ? .46 : f.state.lieAt==='board' ? .246 :
          chestDown ? .397 : mealShift<0 ? .314 : .32;
        ready=1-smooth(.073,start,Math.sqrt(f.lie));
      }
      limb.readyKey=ready?p.riseKey:null;
      if(mode==='key' || ready){
        K.keyboard.keyTop(limb.readyKey || p.key,target);
        load=smooth(.50,1.20,limb.sign*(target.x-limb.home.x));
        if(ready)load*=ready*(1-smooth(.31,.68,target.z));
        if(f.paws.L.onMouse && limb.sign>0)load*=smooth(0,1,limb.age/p.dur);
      }
      // Turn the toes toward the contact and lay the palm over the key
      // or mouse. Use the same wrist orientation in reach fitting and IK.
      const keyYaw=mode==='key'?clamp((target.x-limb.home.x)*.60,-.52,.52):0;

      // As the paw leaves its support the carpus flexes; it unfolds
      // before contact. Held contacts keep a steady pad orientation.
      const flight=mode==='mouse'?mouseReach(limb.age):
        mode==='key'?clamp((f.t-p.t0)/Math.max(.001,p.dur),0,1):1;
      // A voluntary tap takes much longer than a live keystroke. Move the
      // trunk just ahead of that wrist, without taking the full weight
      // on a shoulder while both paws are still together on the desk.
      limb.keyLead=!motion && mode==='key' && p.nudge ? smooth(.105,.915,flight) : 1;
      load*=limb.keyLead;
      limb.rising=limb.fromWake ? 1-flight : 0;
      const rollIn=smooth(.06,.29,flight);
      const release=mode==='fold'?smooth(0,limb.foldSpan,limb.age):0;
      // Keep the last washing elbow plane until the wrist has unfolded.
      if(mode!=='fold')limb.washPole=mode==='wash'?(motion?.43:.417+.19*wipeAt(washPhase))*limb.wash:0;
      // Align the gripping wrist with the mouse on an inward drag so the
      // opposite toes still have a clear landing on the number pad.
      const padYaw=mode==='mouse' ? mix(-.39,.39,smooth(-.048,.086,K.mouseProp.offset.x)) : keyYaw;
      // Square the forefeet before they land together on the narrow lip.
      const toeIn=shielding*smooth(.12,.60,shielding);
      let yawGoal=shielding ? limb.sign*(motion?1.28:.40)*toeIn : padYaw*rollIn;
      if(mode==='raise' && limb.sign<0 && link.flag)yawGoal=(motion?.04:.21)*link.flag;
      let facePitch=mode==='raise'?(shielding?shieldPitch:link.peek?-.15:motion?1.87:1.74)*cover:0;
      if(mode==='wash'){
        // A cat turns the pads toward the midline before its paw
        // reaches the mouth. Keep the wrist turned until the elbow
        // has lowered the paw past the chest, then unfold onto the desk.
        if(!motion){
          const wipe=wipeAt(washPhase);
          yawGoal=-(1.708+.148*wipe)*smooth(.031,.195,washPhase)*(1-smooth(.821,.970,washPhase));
          facePitch=(1.597+.268*wipe)*limb.wash;
        }else{
          yawGoal=motion.washYaw(washPhase);
          facePitch=motion.washPitch(washPhase)*limb.wash;
        }
      }
      // Keep both soles down through the transfer of support.
      limb.knead=mode==='knead' && !motion ? smooth(.60,.95,f.state.purr) : 0;
      let step=0;
      if(mode==='knead'){
        const phase=limb.sign*Math.sin(4*Math.PI*f.state.breath);
        step=Math.max(0,motion?phase:(phase-.17)/.83)**1.55;
      }
      let curl=flight<1?(mode==='mouse'?.65:.42)*Math.sin(Math.PI*flight):.39*step;
      if(mode==='beat')curl=.37*link.lift;
      // Let the hanging toes curl during inspection or a pounce. Open
      // them again before the fur meets the mug or ball.
      if(limb.freeReach && mode==='gesture'){
        const toy=limb.side==='R' && K.shopItems.playPose;
        if(toy)curl=.48*toy.gather+.21*Math.sin(Math.PI*toy.reach);
        else if(f.state.scene?.kind==='push')curl=.39*smooth(.24,.40,p.pos.y);
        else if(f.state.scene?.kind==='swat'){
          // Flex on lift-off and open the wrist on the outward stroke.
          const out=motion?0:smooth(.04,.68,limb.sign*(p.pos.x-limb.home.x));
          yawGoal=limb.sign*.54*out;
          curl=mix(.54,.07,out)*smooth(.21,.45,p.pos.y);
        }
      }
      // A rapid change of key starts on the previous cap. Carry its
      // wrist angle through lift-off, then unroll before landing. The
      // forearm and the tail share the job of making space for the paw.
      const destination=mode==='key'?target:limb.from;
      const previous=mode==='key' && limb.fromKey ? 1-smooth(.08,.91,flight) : 0;
      const pathX=Math.max(destination.x,mix(destination.x,limb.from.x,previous));
      const passing=limb.side==='R' && (mode==='key' || mode==='home') ? smooth(.365,.734,f.space) : 0;
      const crossing=passing*smooth(.30,.47,pathX);
      const curlOver=crossing*(mode==='key'?1:1-smooth(0,.224,limb.age))*(1-smooth(.55,.82,destination.z));
      limb.clearTail=curlOver*(1-smooth(.49,.68,destination.z))+
        .26*crossing*smooth(.58,.70,destination.z)*(1-smooth(.78,.89,destination.z));
      // Carry the wrist over a high plume, then flatten the pad
      // before it takes the weight of the stroke.
      const plumeReach=longHair && mode==='key' ? crossing*smooth(.59,.64,destination.z) : 0;
      const turn=(.684-.134*smooth(.45,.65,destination.z))*curlOver+.17*plumeReach*Math.sin(Math.PI*flight);
      const press=mode==='mouse'?.36:mode==='key'?.22:.22*curlOver*(1-smooth(.022,.09,limb.age));
      // When carrying the whole case hook the toes over its back edge.
      const pitchGoal=f.slamLift ? .50 : broken ? .50*(1-smooth(0,.27,limb.age)) :
        turn+curl*(1-.50*curlOver)-facePitch-press*rollIn;
      // Keep the middle toe on its target. Transfer weight onto the other
      // pad during kneading and uncurl in advance of the actual key landing.
      const bearing=mode==='knead'?Math.max(0,-limb.sign*Math.sin(4*Math.PI*f.state.breath+.28)):
        mode==='beat'?.45*link.sway*(1-link.lift):
        mode==='key'?.21*smooth(.88,1,flight):mode==='mouse'?.32*smooth(.7,1,flight):0;
      const flex=clamp(curl*2.25,0,1);
      limb.pressure+=(bearing-limb.pressure)*K.approach(24,f.dt);
      limb.flex+=(flex-limb.flex)*K.approach(mode==='key'?55:29,f.dt);
      const follow=K.approach(mode==='key'?42*(1+crossing):20,f.dt)*
        (previous && crossing ? smooth(0,.219,flight) : 1);
      limb.padYaw+=(yawGoal-limb.padYaw)*follow;
      limb.padPitch+=(pitchGoal-limb.padPitch)*follow;
      if(mode==='fold'){
        if(motion && limb.washPole){
          // Keep the inside of the paw toward the chest. Uncurl the
          // toes first and turn them forward only near the landing.
          limb.padPitch=limb.foldPitch*(1-release)**1.35;
          limb.padYaw=limb.foldYaw*(1-.073*smooth(0,.10,release)-.927*release**5.45);
        }else if(limb.washPole){
          // Uncurl the toes before letting the palm turn away from the cheek.
          limb.padPitch=limb.foldPitch*(1-release)**1.74;
          limb.padYaw=limb.foldYaw*(1-release**1.58);
        }else limb.padPitch=limb.foldPitch*(1-release);
      }
      if(!initialized)limb.keyLoad=0;
      if(limb.fromWake)load*=1-.55*limb.rising;
      limb.keyLoad+=(load-limb.keyLoad)*K.approach(load>limb.keyLoad?43:13,f.dt);
      if(mode==='key'){
        const u=clamp((f.t-p.t0)/Math.max(.001,p.dur),0,1);
        // Lead the traverse with a short wrist lift. A voluntary tap
        // spends longer suspended over the key before the downstroke.
        const longStroke=limb.fromWake || p.stroke?.demonstration || f.paws.L.onMouse;
        // A wrist already dropping from the brow needs no second lift.
        const dropping=limb.fromWash && limb.from.y>target.y+.27;
        const travel=smooth(0,1,dropping?u:u**(p.nudge?1.38:longStroke?1.08:1.85-.56*crossing));
        const overFrom=previous?passing*smooth(.30,.47,limb.from.x):0;
        const stepOver=Math.max(crossing,overFrom)*mix(.255,.142,smooth(.39,.75,target.z));
        const height=limb.fromWake || dropping?0:p.nudge?.19:clamp(.25*target.distanceTo(limb.from),.052,.12)*p.lift;
        // Lead with depth on the long reach. The cubic ease stays
        // between both keys and reaches the cap with the same timing.
        const lead=plumeReach*Math.max(0,target.z-limb.from.z);
        target.lerp(limb.from,1-travel);
        target.z+=lead*(1-travel)*travel*(2-travel);
        // Lift the wrist before the toes move sideways over a planted
        // tail. Hold that clearance until mid-flight, then land on the
        // original arc. The spaniel needs less lift over its lower brush.
        const over=Math.max(travel,Math.min(.5,travel**(motion?.69:.5)));
        target.y+=height*4*travel*(1-travel)+stepOver*4*over*(1-over);
      }else if(ready){
        // Arc around the other wrist on the way to a central switch.
        target.lerp(limb.home,1-(.855+.09*load)*ready*smooth(0,.09,ready));
        const across=smooth(0,.15,limb.sign*(limb.home.x-target.x));
        const arc=Math.sin(Math.PI*ready);
        target.x+=limb.sign*.146*across*arc;
        target.y+=(.071+.072*arc)*smooth(0,.14,ready);
      }else if(mode==='mouse'){
        K.mouseProp.top(target);
        target.lerp(limb.from,1-flight);
        // Lift over the keyboard lip before reaching across to the shell.
        target.y+=.20*Math.sin(Math.PI*flight)*(1.26-.52*flight);
      }else if(mode==='fold'){
        target.lerpVectors(limb.from,limb.home,release);
        const height=limb.from.y-limb.home.y;
        const spanielWash=motion && limb.washPole;
        const arc=Math.sin(Math.PI*release);
        if(!motion && limb.washPole){
          // Pass in front of the muzzle, then tuck back behind the caps.
          // A planted neighbour may still be pressing a central key.
          const room=Math.max(0,limbs[0].goal.x+.338-limb.home.x);
          target.x+=room*smooth(.49,.82,release)-.052*arc;
          target.z+=.32*arc*smooth(.20,1.27,height)*(1-smooth(.53,.95,release));
          target.z-=.057*arc*(1-smooth(.21,.94,height));
        }else target.z+=.32*(spanielWash?smooth(.046,.48,height):1)*arc;
        if(spanielWash){
          // Pass around the nose, then land outside the other wrist
          // when a central key on a compact board brings it across.
          const aside=smooth(1.28,1.83,height)*Math.sin(Math.PI*Math.sqrt(release));
          const room=Math.max(0,limbs[0].goal.x+.317-limb.home.x);
          const clearBy=.35+.33*smooth(.4,1.3,height);
          target.x+=.12*aside+room*smooth(0,clearBy,release);
          target.z+=.14*aside;
          // Take the same path past the muzzle as a full rub, even
          // when the back edge of a deep keyboard sits farther away.
          const tuck=smooth(.46,1.04,height)*smooth(.074,.365,release)*(1-smooth(.535,.758,release));
          target.x=mix(target.x,limb.home.x-.021,tuck);
          target.z+=(.20+.12*(1-smooth(.212,.27,limb.home.z)))*tuck;
        }
      }else if(mode==='wash' || mode==='raise'){
        limb.washPhase=washPhase;
        target.copy(limb.home);
      }else if(mode==='tap'){
        target.copy(link.hand);
      }else if(mode==='beat'){
        target.copy(limb.home);
        target.y+=.132*link.lift;
        target.z-=.034*link.lift;
        target.x+=.019*limb.sign*link.lift;
      }else if(mode==='knead'){
        // One pad presses the support while the opposite carpus lifts.
        target.copy(limb.home);
        // Keep the fleshy front of both paws clear of the raised caps.
        if(K.keyboard.group.visible)target.z-=.044;
        // Flex and draw the paw back on the way up. Bring it forward
        // before spreading the digits, keeping the opposite sole still.
        const arc=motion?0:limb.sign*Math.cos(4*Math.PI*f.state.breath);
        target.y+=(motion?.17:.148)*step;
        target.z+=((motion?-.045:.022)-.108*arc)*step;
        target.x+=(.026+.027*arc)*limb.sign*step;
        target.lerp(limb.from,1-smooth(0,.20,limb.age));
      }else if(mode==='gesture'){
        const toy=!f.slamLift && limb.side==='R' && K.shopItems.swat;
        const delay=limb.side==='R'?(p.onPad?.060:f.slamLift?.017:0):0;
        const arc=smooth(delay,delay+(p.onPad?.21:f.slamLift?.18:.12),limb.age);
        target.copy(toy || p.pos).lerp(limb.from,1-arc);
        if(toy && !motion){
          // Approach a high feather around the bib. Leave the final
          // approach and the actual contact point on the toy's path.
          const reach=K.shopItems.playPose.reach;
          target.x+=.072*smooth(.43,.62,toy.y)*Math.sin(Math.PI*smooth(.08,.93,reach));
        }
        if(f.slamLift)target.y+=.096*Math.sin(Math.PI*arc);
        if(p.onPad){
          // On a change of button, lift just clear of its neighbour.
          // The lateral spring speed falls back to zero at contact.
          const v=p.spring.v;
          const hop=smooth(.3,3.2,Math.hypot(v.x,v.z));
          target.y+=.135*Math.sin(Math.PI*arc)+.048*hop*arc;
        }
      }else{
        // Bring the playing paw home before the tail crosses its lane.
        const withdraw=limb.side==='R' ? smooth(.02,.43,f.space)*(limb.followedKey?.60:
          limb.quietReturn?smooth(.64,.9,limb.from.x):0) : 0;
        const u=initialized?smooth(0,limb.fromMouse?.34:.25-.082*withdraw,limb.age):1;
        target.copy(limb.home);
        const planted=smooth(.28,1,limb.brace);
        // Arc the unloaded elbow around the bib as it returns from the
        // far corner of the number pad during a sustained drag.
        const arc=Math.sin(Math.PI*planted);
        target.x-=.19*planted;target.y+=.065*arc;
        if(!motion)target.z+=.21*arc*(1-smooth(.16,.28,limb.age));
        const lift=broken?.075:limb.quietReturn?.14*smooth(.08,.60,target.distanceTo(limb.from)):.14;
        // Lift first, then pass over the tail before settling on the lip.
        const passing=crossing*(1-smooth(.08,.62,u));
        target.lerp(limb.from,1-u*(1-.86*passing));
        const overLip=limb.fromMouse?.09*(1-smooth(.10,.35,u)):0;
        target.y+=(lift+overLip+.196*crossing)*Math.sin(Math.PI*u**(1-.31*crossing));
        // Clear the rising plume later in the return than the keycap.
        const overTail=motion?0:crossing*Math.sin(Math.PI*u*u);
        target.x-=.101*overTail;
        target.y+=.108*overTail;
        const takeoff=motion?0:smooth(.003,.061,u)*(1-smooth(.10,.36,u));
        target.z+=crossing*(.136*Math.sin(Math.PI*u)+.094*takeoff)+.069*overTail;
        if(limb.toyReach){
          const high=smooth(.18,.36,limb.from.y-limb.home.y);
          target.x+=.125*smooth(0,.33,limb.toyReach)*high*Math.sin(Math.PI*u)*(1-smooth(.64,.86,u));
        }
        if(broken)target.y+=.065*smooth(.07,.23,limb.age)*(1-smooth(.43,.90,limb.age));
      }
    }
    const columns=[V(),V()];
    function separateGoals(){
      const [left,right]=limbs;
      // Let the resting paw yield to a nearby cap before the other wrist
      // passes it. A contacting paw remains on the exact key or mouse.
      for(const leg of limbs){
        const other=leg===left?right:left;
        if(leg.mode!=='home'||other.mode!=='key')continue;
        const separation=Math.hypot(leg.goal.y-other.goal.y,leg.goal.z-other.goal.z);
        const required=(motion?.31:.348)*(1-smooth(.21,.44,separation));
        const shift=required-leg.sign*(leg.goal.x-other.goal.x);
        if(required>0 && shift>0)leg.goal.x+=leg.sign*shift;
      }
      if(limbs.every(leg=>leg.mode==='home' || leg.mode==='gesture')){
        const a=left.goal,b=right.goal;
        const lifting=left.readyKey || right.readyKey;
        const clearance=(lifting?.4:.317)*(1-smooth(lifting?.235:.18,lifting?.38:.36,Math.hypot(a.y-b.y,a.z-b.z)));
        const overlap=clearance-(b.x-a.x);
        if(overlap>0 && clearance>0){
          const share=left.mode==='gesture'?1:right.mode==='gesture'?0:.5;
          a.x-=overlap*share;
          b.x+=overlap*(1-share);
        }
      }
      if(limbs.some(leg=>leg.mode==='gesture' || leg.mode==='wash' || leg.mode==='knead'))return;
      limbs.forEach((leg,i)=>columns[i].copy(leg.goal).project(K.camera));
      const stance=left.mode==='home' || right.mode==='home' ? .065 : .03;
      const gap=stance-(columns[1].x-columns[0].x);
      if(gap<=0)return;
      // A releasing foot yields its track to the working foot. During a
      // chord the planted contact has precedence over a newer stroke.
      const yieldLeft=right.mode==='mouse' || left.mode!=='mouse' &&
        (left.mode==='home' || right.mode!=='home' && left.strikeTime>right.strikeTime);
      const i=yieldLeft?0:1;
      columns[i].x+=yieldLeft?-gap:gap;
      limbs[i].goal.copy(columns[i].unproject(K.camera));
    }
    const pelvisRestInverse=original.get(pelvis).world.clone().invert();
    const hip=original.get(pelvis).at,pivot=V(),shift=V(),base=V(),turnCenter=V();
    // During weight transfer keep the hind soles at the seated stance. Each
    // stifle folds in its original outward/forward plane around the fixed hock.
    const heelGoal=V(),kneePole=V(),soleRotation=Q();
    const stride=Math.PI/6,stepStart=V(),stepEnd=V();
    // A longer stance gives the hind paw room to pass the forepaw.
    // Set back by the extra reach to keep the toes clear of the board.
    const stepBack=!motion && stance ? .43 : .38;
    // A full paw (and the coat behind the hock) is considerably larger than
    // the toe marker. Step off the keyboard before circling on the flat desk.
    function turnStep(out,home,side,hind,standing,hurry){
      const phase=yaw/stride,beat=Math.floor(phase);
      // Diagonal pairs alternate around the arc. Even a hurried return
      // only accelerates the swinging foot, never the planted one.
      const late=hind?side>0:side<0;
      const delay=.09-.085*hurry;
      const start=(late?.50:0)+(hind?delay:0);
      const swing=clamp((phase-beat-start)/(.50-delay),0,1);
      const u=mix(smooth(0,1,swing),swing,hurry);
      // Back up one side at a time, with the hind foot moving first to
      // clear its foreleg. Reverse the order when climbing back to the lip.
      const takeoff=(side>0?0:.41)+(hind?0:.18);
      const setup=smooth(takeoff,takeoff+.41,standing);
      stepStart.copy(home).sub(turnCenter);
      stepStart.x+=side*(hind?-.04:.052)*setup;
      const reach=!motion && stance ? (hind?-.228:.186) : (hind?-.112:.136);
      stepStart.z+=reach*setup;
      stepEnd.copy(stepStart).applyAxisAngle(upright,(beat+1)*stride);
      stepStart.applyAxisAngle(upright,beat*stride);
      out.lerpVectors(stepStart,stepEnd,u).add(turnCenter);
      out.z-=stepBack*setup;
      const floor=K.keyboard.group.visible?K.keyboard.group.position.y:.005;
      if(!hind)out.y=mix(home.y,floor,smooth(.29,1,setup));
      out.y+=(hind?.068:.095)*Math.sin(Math.PI*u)*(1-.58*hurry)
        +(hind?.062:.13)*Math.sin(Math.PI*setup);
      return (beat+u)*stride;
    }
    function plantHind(leg,amount,turning,stance,standing,hurry){
      const {paw}=leg;
      heelGoal.copy(original.get(paw).at).add(seat);
      let footYaw=0;
      if(turning){
        footYaw=turnStep(heelGoal,heelGoal,leg.side,true,standing,hurry);
      }else{
        // Stagger the two small hind steps as the pelvis moves over the
        // working foreleg. At full grip both pads stay at their landings.
        const step=leg.side<0?smooth(0,.48,stance):smooth(.48,1,stance);
        heelGoal.x-=.16*step;heelGoal.y+=.05*Math.sin(Math.PI*step);
      }
      solveHind(leg,amount,footYaw,1);
    }
    function solveHind(leg,amount,footYaw,soleBlend,roll=0){
      const {upper,lower,paw,a,b}=leg;
      paw.getWorldPosition(wrist).lerp(heelGoal,amount);
      upper.getWorldPosition(shoulder);
      dir.subVectors(wrist,shoulder);
      const d=clamp(dir.length(),Math.abs(a-b)+.0001,leg.maxSpan);
      dir.normalize();wrist.copy(shoulder).addScaledVector(dir,d);
      const along=(a*a-b*b+d*d)/(2*d);
      lower.getWorldPosition(kneePole).sub(shoulder);
      if(roll>0 && leg.side<0){
        // Open the lower knee outwards so the thigh rests on its side.
        kneePole.lerp(p1.set(-.46,0,-.22),roll*.58);
      }
      kneePole.addScaledVector(dir,-dir.dot(kneePole)).normalize();
      elbow.copy(shoulder).addScaledVector(dir,along).addScaledVector(kneePole,Math.sqrt(Math.max(0,a*a-along*along)));
      placeSegment(upper,shoulder,elbow,original.get(lower).at);
      placeSegment(lower,elbow,wrist,original.get(paw).at);
      lower.updateWorldMatrix(true,false);
      soleRotation.setFromAxisAngle(upright,footYaw).multiply(original.get(paw).world);
      paw.getWorldQuaternion(qb).slerp(soleRotation,soleBlend);
      segmentMatrix.compose(wrist,qb,scale);
      paw.matrix.copy(inverse.copy(lower.matrixWorld).invert()).multiply(segmentMatrix);
      paw.matrixAutoUpdate=false;paw.matrixWorldNeedsUpdate=true;
    }
    let chestDown=true, mealShift=0;
    let dip=0,stretching=0,anticipate=0,focus=0;
    let bodyLean=0,bodyForward=0,hindStance=0,mouseSupport=0,mouseLook=0,cupLook=0;
    let swatLook=0,swatDip=0;
    // Gather acts across all five body panels. Let the chest and hocks
    // take weight in sequence, then hand off to the fitted Blender keys.
    // Wider coats need a little outward travel (negative Gather) at rest.
    function foldCoat(nap,board){
      if(!nap)return 0;
      const girth=torso.morphTargetInfluences[torso.morphTargetDictionary.Girth];
      const spread=nap*(1-.32*board)*girth*(motion ? .144 : mix(.238,.116,stout));
      const load=smooth(.026,.173,nap)*(1-smooth(.18,.39,nap));
      const tuck=board ? .65*smooth(.015,.735,nap)*(1-smooth(.54,.97,nap))
        : smooth(0,.88,nap)*(1-smooth(.83,1,nap));
      const bend=tuck+.093*load-spread;
      const settle=smooth(.796,.90,nap)*(1-smooth(.927,.995,nap))*(1-board);
      if(motion){
        // The spaniel shifts over the forearm later than a cat.
        const shift=smooth(.27,.62,nap)*(1-smooth(.86,.992,nap));
        return bend+.186*shift*(1-.37*board)+.087*settle;
      }
      const crest=smooth(.36,.61,nap)*(1-smooth(.675,.795,nap));
      const sink=smooth(.22,.50,nap)*(1-smooth(board ? .60 : .735,.91,nap));
      const mantle=longHair ? .216-.032*board : .048*stout+.047*board;
      return bend+.128*settle+.044*crest-mantle*sink;
    }
    function pose(f,advance){
      const gesture=beginGestureFrame(f);
      for(const b of bones)restoreBone(b);
      const shape=look?.figureShape;
      if(shape){
        head.scale.setScalar(clamp(shape.head,.85,1.2));
        for(const ear of earBones)ear.scale.setScalar(clamp(shape.ears,.75,1.5));
      }
      if(advance){
        // Finish the spaniel's wash or rise before bringing the paws to
        // its face. A sleeping wrist still supports the lower jaw.
        const waiting=motion && !pawCover && f.link.cover && (f.turn || f.lie>.0003 ||
          limbs.some(leg=>leg.mode==='wash' || leg.mode==='fold' && leg.washPole ||
            leg.mode==='key' || leg.mode==='mouse' ||
            leg.mode==='home' && leg.age<.34 && leg.last.distanceToSquared(leg.home)>.001));
        pawCover=waiting ? 0 : motion ? Math.min(f.link.cover,pawCover+f.dt/.32) : f.link.cover;
        for(const leg of limbs)prepareGoal(leg,f);
      }
      // A queued chord can start while the wake spring is still settling.
      // Use the same threshold for the wrist spacing and the desk IK.
      const typing=!f.state.lying && f.lie<.05 && limbs.some(l=>l.mode==='key');
      if(advance){
        hindStance=clamp(hindStance+(limbs[0].mode==='mouse'?1:-1)*f.dt/.24,0,1);
        // Settle the ribs just before the last hind pad lands.
        mouseSupport=smooth(0,.88,hindStance);
        if(Math.abs(yaw)<.001 && (f.lie<.001 || typing || limbs.some(leg=>leg.readyKey || leg.fromWake)))separateGoals();
      }
      // A turn starts after the paws have risen. A tiny residual from the
      // resting spring would otherwise flip the elbow into its folded pose.
      let lie=f.turn || motion && pawCover && f.lie<.001 ? 0 : clamp(f.lie,0,1);
      if(advance){
        const rest=f.state.lying;
        // A sideways roll needs the flat desk. On the keyboard only the
        // front pads are supported, with the hindquarters behind the case.
        const nap=f.state.asleep && rest?.at==='desk' && rest.landed!=null && !rest.up && f.t-rest.landed>18;
        const onSide=nap || (f.state.scene?.kind==='sidelying' && rest?.landed!=null &&
          f.t-rest.landed>.12 && f.state.scene.t0+f.state.scene.dur-f.t>.92);
        const rollBack=rest?.resume ? .38 : .85;
        sideRoll=clamp(sideRoll+(onSide?f.dt/1.25:-f.dt/rollBack),0,1);
      }
      shift.set(0,0,0);
      let n=0;
      const mouseArm=limbs[0];
      // During a drag the planted paw supports the chest. The free
      // shoulder reaches from there without re-centering on each tap.
      const extended=mouseArm.mode==='mouse' || mouseArm.fromMouse;
      for(const leg of limbs){
        if(extended && leg!==mouseArm)continue;
        // For a long strike the chest starts moving toward the intended cap
        // as soon as the paw lifts, then finishes settling after contact.
        if(leg.mode==='beat' || leg.mode==='fold' || leg.mode==='wash' || leg.mode==='knead' || leg.mode==='raise' || leg.mode==='home' && leg.brace>0)continue;
        const aim=leg.mode==='key' && leg.keyLoad>.001 ?
          K.keyboard.keyTop(leg.key,p2).lerp(leg.goal,1-leg.keyLead) :
          leg.mode==='mouse' ? K.mouseProp.top(p2) : leg.fromMouse ? leg.from : leg.goal;
        const dx=aim.x-leg.home.x,dz=aim.z-leg.home.z;
        if(Math.abs(dx)+Math.abs(dz)<.025)continue;
        shift.x+=dx;shift.z+=dz;n++;
      }
      if(n>1)shift.multiplyScalar(1/n);
      const free=(1-lie)*(1-smooth(.02,.36,Math.abs(Math.sin(yaw/2))));
      const edge=smooth(.65,1.17,Math.abs(shift.x));
      if(advance){
        const carrying=Math.max(limbs[0].keyLoad,limbs[1].keyLoad)>.001;
        const blend=initialized && (extended || mouseSupport>0) ? K.approach(12,f.dt) :
          initialized && carrying ? K.approach(23,f.dt) : 1;
        // Measure the full mouse reach first. Scaling the target before
        // classifying it as a long reach made the shoulder lurch halfway
        // across. Start loading a little before the paw leaves the desk.
        const load=mouseArm.mode==='mouse' ? .74*smooth(-.046,.221,mouseArm.age) :
          mouseArm.fromMouse ? .74*(1-smooth(0,.27,mouseArm.age)) : 1;
        bodyLean+=(clamp(shift.x,-1.4,1.4)*(.15+.52*edge)*load-bodyLean)*blend;
        bodyForward+=(clamp(shift.z,0,1.4)*(.13+.37*edge)*load-bodyForward)*blend;
      }
      const lean=bodyLean*free,forward=bodyForward*free;
      const transfer=(limbs[1].keyLoad-limbs[0].keyLoad)*free;
      const carried=Math.abs(transfer);
      const mouseLoad=mouseSupport*free;
      // Eyes lead the wrist to the mouse. Once the pad has seated,
      // follow the cursor again without bobbing on successive clicks.
      if(advance && !motion){
        // When a fast cursor catches the eye, follow it even during
        // the reach. The automatic glance is for an ordinary pickup.
        const chasing=f.state.cursor && f.t<f.state.curiousUntil;
        mouseLook=mouseArm.mode==='mouse' && !chasing ?
          smooth(0,.10,mouseArm.age)*(1-smooth(.29,.69,mouseArm.age)) :
          Math.max(0,mouseLook-6*f.dt);
        // Follow the rim with the head after the eyes have found it.
        // A glance back at the viewer and a caught paw break the pursuit.
        const cup=f.state.scene?.kind==='push' ? smooth(.08,.70,-f.gaze[0]) : 0;
        cupLook+=(cup-cupLook)*K.approach(11,f.dt);
        // Acquisition starts in the eyes, followed by the neck and chest.
        // Retain the target while the wrist folds on the return stroke.
        const pat=f.state.scene?.kind==='swat';
        const follow=K.approach(pat?16:10,f.dt);
        swatLook+=clamp(((pat?f.gaze[0]:0)-swatLook)*follow,-7*f.dt,7*f.dt);
        swatDip+=((pat?f.gaze[1]:0)-swatDip)*follow;
      }
      const checkMouse=free*mouseLook;
      const cupWatch=free*cupLook;
      // Share the turn with the neck so the far eye stays visible during a swipe.
      const swipe=free*swatLook;
      const fallingCup=f.state.cupFall ? smooth(0,.34,f.t-f.state.cupFall.t0) : f.state.cupBackAt?1:0;
      const reach=Math.hypot(lean,forward);
      // Travel with deep, outer reaches. Short taps leave the ribcage
      // behind the opposite supporting forearm.
      // Keep the hips behind the supporting wrist on the deep outside
      // corner. The shoulder blade finishes the forward reach.
      const corner=!motion && !extended && (limbs[0].mode==='home' || f.slamLift) ?
        smooth(.26,.49,lean)*smooth(.09,.20,forward):0;
      const extension=carried*smooth(.11,.17,forward)*(1-.61*corner);
      const reachPitch=clamp(.31*forward+.11*carried,0,Math.PI/18)+.055*f.link.focus-.065*f.link.stretch;
      const reachYaw=clamp(.20*lean-.25*transfer,-Math.PI/12,Math.PI/12);
      // Rise off the haunches before swinging the first foot. The head leads,
      // then the chest catches up as the feet take shorter, staggered steps.
      const turnAge=f.turn?.age || 0;
      const standing=f.turn?.standing || 0, hurry=f.turn?.hurry || 0;
      const routine=f.state.scene;
      const rest=f.state.lying;
      const meal=routine?.floor && ['drink','snack','chew'].includes(routine.kind);
      const entry=rest && !rest.up?f.t-rest.t0:0;
      const left=routine?routine.dur-(f.t-routine.t0):0;
      // A quick preparatory crouch is followed by a pull with both
      // shoulders and a short compression when the keyboard hits the desk.
      const slamAge=f.t-(f.state.boardSlam??-100);
      const brace=smooth(0,.18,slamAge)*(1-smooth(.19,.33,slamAge));
      const hoist=f.hoist||0;
      const recoil=smooth(.445,.61,slamAge)*(1-smooth(.61,1,slamAge));
      const reachOut=routine?.kind==='stretch';
      const eating=meal && routine.readyAt!=null;
      sampleMeal(meal?routine:null,f.t);
      const {age:mealAge,swallow,contact,cheek}=mealBeat;
      const licking=routine?.kind==='drink'||routine?.food==='mousse';
      if(advance){
        // Glance down, gather the feet, then follow through with the chest.
        const notice=smooth(0,.31,entry)*(1-smooth(.15,.78,lie));
        anticipate=rest && !rest.up ? notice : anticipate*Math.exp(-11*f.dt);
        focus=meal?smooth(.04,.32,entry)*smooth(.05,.76,left):focus*Math.exp(-10*f.dt);
        const approach=eating?smooth(.05,.58,mealAge)*smooth(.08,.63,left):0;
        // Small bob on each lap, deeper bite on dry food. Keep the chin
        // almost still at the surface, then lift it between groups of sips.
        // A single biscuit comes up with the muzzle. A bowl stays put,
        // so the next mouthful requires another dip.
        const bite=mealAge-K.shopItems.firstBite;
        const carrying=meal && !licking && (!routine.food || routine.food==='boneBiscuit') ? smooth(0,.38,bite) : 0;
        const bend=licking?.927+.055*contact:.835+.16*contact-carrying*(.33+.095*contact);
        const target=approach*(bend-.23*swallow);
        dip=meal?target:dip*Math.exp(-9*f.dt);
        const hold=reachOut?smooth(.61,1.84,entry)*smooth(.10,1.29,left):0;
        stretching=reachOut?hold*(.96+.04*Math.cos(4.4*(entry-1.84))):stretching*Math.exp(-7*f.dt);
      }
      const toy=free && limbs[1].mode==='gesture'?K.shopItems?.playPose:null;
      const gather=(toy?.gather||0)*free,bat=(toy?.reach||0)*free;
      // Measure the toy from the seated head. Using the moving snout
      // would turn the eyes back as the shoulders move past the toy.
      const target=toy ? K.shopItems.gaze : null;
      let pan=0,drop=0;
      if(target){
        p1.copy(original.get(head).at).add(seat);
        const dx=target.x-p1.x,dy=p1.y-target.y,dz=target.z-p1.z;
        pan=motion?clamp(Math.atan2(dx,dy)-.09-.18*dz,0,1):
          clamp(1.30*Math.atan2(dx,dy)-.08-.40*dz,0,1.18);
        drop=clamp(.50+.27*dy-.04*dx,.58,.90);
      }
      if(advance){
        const follow=K.approach(8,f.dt);
        tracking+=((toy?1:0)-tracking)*follow;
        toyYaw+=clamp((pan-toyYaw)*follow,-4*f.dt,4*f.dt);
      }
      const hunt=motion?0:tracking;
      const rock=target && !motion ? .038*toy.rock : 0, land=target && !motion ? toy.cushion : 0;
      // A second, larger reach from a seated stance. Transfer weight off
      // the playing foreleg, then follow it with the chest, not the feet.
      if(advance && !motion)pounce=toy?toy.pounce*free:pounce*Math.exp(-14*f.dt);
      // Keep the same support plane on the way up even after an interrupted
      // meal or stretch has cleared the scene. A nap can roll onto one side.
      if(advance && !f.state.lying?.up){
        chestDown=!routine?.floor || routine.kind==='resting' || routine.kind==='sidelying';
        // Leave room for the whole saucer behind the keyboard. Keep the
        // same support plane during an interrupted rise, even after cleanup.
        if(meal){
          mealShift=Math.min(0,K.keyboard.rearLip(0,p1).z-1.107);
          servingPoint.set(.32,K.keyboard.group.position.y+.252,.642+mealShift);
        }else mealShift=0;
      }
      const frontRest=chestDown ? 1 : 0;
      const onBoard=f.state.lieAt==='board';
      const boardRest=onBoard?frontRest:0;
      // The board pose travels farther forward. Spread its turn over the
      // spring's slower upright end so the first keystroke can still wake
      // the cat promptly without snapping the silhouette back mid-rise.
      const settleLie=onBoard ? lie*(1+1.54*(1-lie)**2) : mix(smooth(0,1,lie),lie,.65);
      lie=mix(lie,settleLie,frontRest);
      // Keep both hocks on the desk. Only the forepaws bear the step up
      // to the keycaps. Keep the same tucked silhouette through the roll.
      const nap=frontRest*lie;
      settled=nap;
      const roll=smooth(0,1,sideRoll);
      const curl=roll*nap;
      const curlYaw=(motion?-.30:-.029)*curl;
      function restShape(mesh,weight){
        faceMorph(mesh,'Loaf',weight*(1-boardRest-roll));
        faceMorph(mesh,'SideRest',weight*roll);
        faceMorph(mesh,'BoardRest',weight*boardRest);
      }
      // A cat tucks its nose towards a raised knee, curling through
      // the shoulders as well as the hips. The spaniel rests along
      // the lower foreleg, leaving space for the long muzzle and ears.
      const nest=motion?0:curl;
      // Rub through the ribcage, keeping weight on the seated hips and planted paws.
      const rubLean=f.state.rubLean*free,rubLift=f.state.rubLift*free;
      // Shift onto the planted paw just ahead of the opposite wrist lift.
      // A longer cheek rub can continue above this alternating pressure.
      const knead=limbs.every(leg=>leg.mode==='knead')?smooth(.60,.95,f.state.purr):0;
      const weight=Math.sin(4*Math.PI*f.state.breath+.28)*knead;
      // In a bow the chest stays up while the hind legs unfold.
      // Keep the rear coat full as the weight passes onto the paws.
      const propped=lie-nap;
      // A custom broad waist already fills the space between the
      // lifted thigh and the first free rings of the tail.
      const strideFill=standing ? standing*(1-smooth(1.03,1.17,shape?.girth??1)) : 0;
      const coatSupport=motion
        ? propped*(mealShift ? .32*lie : .36-.081*stretching)
        : stout*(.177*strideFill+(mealShift ? .035 : .15+.051*stretching)*propped);
      // A head rub lifts the spaniel's ribs. Let the flanks draw
      // inward a little and relax them over a weight-bearing foreleg.
      const ribLift=motion ? 2.38*rubLift*(1-.78*knead)-.14*weight*weight : 0;
      const drawIn=foldCoat(nap,boardRest)-coatSupport+ribLift;
      faceMorph(torso,'TuckFur',smooth(0,1,K.cat.outfit.fit)*(1-.62*nap));
      for(const mesh of restingCoat){
        faceMorph(mesh,'Stand',.90*standing);
        if(mesh!==tailCoat)mesh.morphTargetInfluences[mesh.morphTargetDictionary.Gather]=drawIn;
        faceMorph(mesh,'Sit',1-lie-.86*standing);
        faceMorph(mesh,'Reach',!frontRest && !mealShift ? stretching : 0);
        faceMorph(mesh,'Crouch',mealShift ? lie : 0);
        if(mesh!==limbs[0].fur && mesh!==limbs[1].fur)restShape(mesh,nap);
      }
      const gatherHips=(.34-.105*boardRest)*nap*(onBoard?smooth(.53,.96,lie):smooth(.84,1,lie));
      // A three-quarter turn puts more of the spine along desk depth.
      // Set the hips farther back while keeping the toes on their own surface.
      const setback=onBoard ? .30 : .13*frontRest;
      const restDepth=(onBoard ? mix(.58,-.052,frontRest) : mix(-.54,-.876,frontRest)+mealShift)-setback;
      const lipClearance=.16*boardRest*Math.sin(Math.PI*lie);
      const pitch=(.96+.07*frontRest-.093*boardRest)*lie+.473*standing+.429*stretching+.08*gather+.075*bat;
      const atBowl=mealShift<0;
      const extending=!chestDown && !atBowl;
      const restYaw=chestDown?-.68:atBowl?-.28:-.235;
      rotation.setFromEuler(angles.set(pitch,yaw+restYaw*lie,-(.10+.064*mouseLoad)*lean+(.065+.11*smooth(.10,.17,forward))*transfer,'YXZ'));
      pivot.copy(hip);pivot.z+=.49*(1-lie);
      base.copy(seat).add(pivot);
      // At the desk edges the haunches scoot with the shoulder while the
      // opposite sole keeps its world-space contact. Central taps stay small.
      // Shift onto the hind foot that carries the diagonal step, even
      // when the local left/right axis is along the depth of the desk.
      const balance=(.039*standing*Math.sin(2*Math.PI*yaw/stride)
        -.035*Math.sin(2*Math.PI*standing))*(1-.84*hurry);
      base.x+=balance*Math.cos(yaw)+rock;
      base.z-=balance*Math.sin(yaw)+stepBack*standing;
      base.y-=6*balance*balance;
      base.x+=(.11+.17*edge+.08*mouseLoad)*lean+(chestDown?.39:atBowl?.36:.33)*lie+.025*transfer;
      // Crouch on the hindquarters before the bat, then transfer weight
      // forward as the playing paw clears the supporting paw.
      // Rotate about the space between all four pads. As the hindquarters
      // rise, the chest settles between the two supporting forelegs.
      base.y+=-.041*standing+.411*stretching-.115*gather-.025*bat-.055*reach+(.095-.038*frontRest+.025*boardRest)*lie-.066*Math.sin(Math.PI*lie)-.015*carried+f.breathe*(.34-.22*nap);
      base.z+=.035*bat-.06*gather+.17*forward+.39*extension+.025*carried+restDepth*lie-.043*stretching-lipClearance;
      base.y+=free*(.064*hoist-.043*brace-.07*recoil);
      base.z+=free*(.051*brace-.032*hoist+.08*recoil);
      // Keep the rolled haunch on the desk. A fuller flank needs
      // a higher pelvis, independently of the planted feet.
      const hipLift=.051*nap*(1-boardRest)*smooth(.55,.89,lie)+.070*curl+
        nest*((longHair?.034:.025)+.056*((shape?.girth??1)-1));
      base.y+=hipLift;
      // A low, full tail needs room outside the hock. Move the hips
      // across as the chest rises, then bring the weight back to centre.
      const plumed=motion?0:Math.max(0,-(character?.tailLift??0)-.035);
      const brushGrowth=motion?0:Math.max(0,(shape?.tail??1)-1);
      const flankGrowth=motion?0:Math.max(0,(shape?.girth??1)-1);
      const heavier=.20*brushGrowth+.17*flankGrowth;
      const balancePlume=(plumed+heavier)*frontRest*smooth(.042,.36,lie)*(1-smooth(.52,.95,lie));
      const shiftX=gatherHips*1.10+balancePlume+(motion?0:.037*nap+.055*curl);
      base.x-=shiftX;
      base.z+=gatherHips;
      // Settle onto the opposite hip just before the tip lands. Both
      // hind paws stay planted while the body moves over them.
      const braceSpace=smooth(0,.82,f.space);
      const seatBrace=motion?braceSpace:braceSpace*(1-smooth(.02,.29,limbs[1].keyLoad));
      base.x-=.04*seatBrace;
      base.z+=.03*seatBrace;
      base.sub(p1.copy(pivot).applyQuaternion(rotation));
      matrix.compose(base,rotation,scale);
      body.updateWorldMatrix(true,false);
      root.matrix.copy(inverse.copy(body.matrixWorld).invert()).multiply(matrix);
      root.matrixWorldNeedsUpdate=true;
      // Carry the ribcage sideways over the mouse-side paw. Letting the
      // thoracic joints supply the translation by twisting pinches the flank.
      // Let the shoulders follow a sustained gaze before the feet engage.
      const planted=limbs.every(leg=>leg.mode==='home');
      const watching=planted&&!gesture;
      const shield=smooth(0,1,pawCover);
      for(const mesh of restingCoat)faceMorph(mesh,'Shield',shield);
      let tapPressure=0;
      for(const [i,leg] of limbs.entries()){
        const other=limbs[1-i];
        let pressed=0;
        const releasing=other.mode==='home' && other.age<.32 && (!other.quietReturn || other.fromTap) && !other.fromMouse;
        if(leg.mode==='home' && (other.mode==='key' || releasing)){
          const reach=other.mode==='key'?K.keyboard.keyTop(other.key,p1).distanceTo(other.home):other.goal.distanceTo(other.home);
          pressed=smooth(.40,.95,reach)*free*(releasing?1:smooth(0,.03,other.age)*other.keyLead);
          // A second stroke may start while the first is still extended.
          if(!motion && !releasing)pressed=Math.max(pressed,smooth(.40,.95,other.goal.distanceTo(other.home))*free);
        }
        if(!motion && f.slamLift){
          const planted=1-smooth(.05,.29,leg.goal.distanceTo(leg.home));
          pressed=planted*smooth(.40,.95,other.goal.distanceTo(other.home))*free;
        }
        if(i===1 && limbs[0].mode==='mouse'){
          // The free elbow comes close to the bib on a diagonal return.
          pressed=Math.max(pressed,smooth(.03,.53,leg.brace)*smooth(.005,.105,leg.age));
        }
        faceMorph(torso,i?'Brace.L':'Brace.R',pressed);
        if(other.fromTap || other.mode==='key' && other.freeReach)tapPressure=Math.max(tapPressure,pressed);
      }
      const yawn=clamp(f.yawn,0,1)*free*(1-shield);
      const stretch=watching ? yawn : 0;
      if(advance)K.stepNeckGesture(response,f,!initialized);
      const expressive=free*(1-standing)*(1-shield)*(1-f.space);
      if(advance)character?.step(f,planted && expressive>.94,
        limbs[0].mode==='mouse'?limbs[0].age:null,carried);
      // Transfer weight to the planted leg before tipping toward the raised paw.
      const washingWeight=limbs[1].mode==='wash'?limbs[1].wash*(motion?.65:1):0;
      const watchLean=-.060*washingWeight+(watching ? .065*f.headYaw*free : 0)+(response.shift+(character?.lean||0))*expressive;
      // Let the chest rise slightly forward on an inhale. The planted
      // pads stay on the desk and the hips carry much less of the breath.
      // During a strike both shoulder sockets belong to the contact
      // solver. Wait for the returning elbow to clear the other arm.
      const quiet=smooth(.48,1.1,f.t-Math.max(f.state.lastKey,f.state.lastMouse));
      const inhaleLift=f.breathe*free*quiet*(1-carried)*(1-mouseLoad);
      // The hips stop travelling near the edge of a long reach. Let the
      // shoulder follow the remaining mouse travel over the planted pads.
      const drag=(.18*lean+.126*K.mouseProp.offset.x)*mouseLoad;
      // Unfold the spine above a planted pelvis, keeping the face and
      // collar on their joints. Release the lift before a full crouch and
      // leave the working shoulder free to follow a key, toy or wet paw.
      const uprightSeat=stance ? (1-smooth(.01,.76,lie))*(1-standing) : 0;
      const rise=uprightSeat*(1-shield)*(1-.64*Math.max(washingWeight,mouseLoad,
        smooth(.01,.29,forward),smooth(0,.69,Math.abs(lean)),hunt));
      if(stance){
        // The coat fills out as the ribs drop. Follow actual shoulder
        // load through interrupted gestures and soften the arch as the
        // cat stretches up against the hand. On a keyboard the narrow
        // coats already get most of their support from the keycaps.
        const load=(uprightSeat*(1-shield)-rise)*.88-.67*pounce+.53*land;
        const floor=(lie-nap)*(mealShift?.18:.14+.58*stout+.25*stretching);
        // Leave space along the folded thigh until the cheek rolls
        // onto the wrist or the keyboard takes some of the load.
        const recline=(.30*stout+(.20+.30*stout)*roll+(.72*stout-.255)*boardRest)*nap;
        // Stand already carries the coat across the raised hips.
        // On a deliberate tap the planted elbow compresses the bib
        // for several beats. Carry that coat over the ribs until release.
        const carry=load+floor+recline+.32*tapPressure+.42*weight*weight-4.8*rubLift*(1-.78*knead);
        for(const mesh of restingCoat)profileMorph(mesh,'Mantle',carry);
      }
      spine.position.add(p1.set(watchLean+rubLean*(1-.76*knead)-.023*f.link.lean-(motion?.08:.102)*weight+drag,
        rubLift*(1-.78*knead)-(motion?.046:.061)*weight*weight+.01*f.link.beat+.046*stretch+.58*inhaleLift+.073*f.link.stretch,
        .065*knead+(motion?0:.055*weight*weight)+.056*stretch+.42*inhaleLift+.034*washingWeight).applyQuaternion(pelvisRestInverse));
      if(pounce || land || rock)spine.position.add(p1.set(.128*pounce-.81*rock+.020*land,
        .109*pounce-.083*land,.052*pounce).applyQuaternion(pelvisRestInverse));
      const chestShare=.55*(1-mouseLoad);
      // Look over the shoulder from a low stance. A large head carries
      // more weight forward while the forefeet stay on their landings.
      const facingAway=standing*(1-Math.cos(yaw))*.5;
      const turnLean=.042*facingAway+(motion ? .49 : .65)*standing*Math.max(0,head.scale.x-1);
      rotateBone(spine,(1-chestShare)*reachPitch+turnLean-(.085+.018*frontRest)*lie,
        (1-chestShare)*reachYaw,-lean*.18*(1-mouseLoad)-.10*transfer);
      rotateBone(chest,chestShare*reachPitch+(.015*frontRest+.046*boardRest)*lie,
        chestShare*reachYaw+(.18-.12*frontRest)*lie+.14*lead+.10*toyYaw+.095*swipe+(motion?0:.095*weight),
        -lean*.11*(1-mouseLoad)+(motion?0:.109*weight));
      // Share the turn toward the paws across the spine and ribcage.
      if(nap>0){
        const rollAxis=dir.set(0,1,0).applyAxisAngle(p1.set(1,0,0),-pitch);
        for(const [joint,amount] of restTwist){
          const rest=original.get(joint).world;
          qa.setFromAxisAngle(rollAxis,amount*nap);
          qb.copy(rest).invert().multiply(qa).multiply(rest);
          joint.quaternion.multiply(qb);
        }
      }
      // During quiet breathing let the ribs move under a still, supported head.
      // The tucked forearm needs room under a wide chest on the way down.
      // A long undercoat also holds the sternum up once it settles.
      const foldLift=motion?0:(.016*stout*stout+.092*flankGrowth)*drawIn;
      const belly=(longHair ? .019*smooth(.66,.95,nap) : foldLift)*(1-boardRest)*(1-curl);
      const ribRise=.68*nap*f.breathe+belly;
      if(ribRise){
        pelvis.getWorldQuaternion(qa);
        spine.position.add(p1.set(0,ribRise,0).applyQuaternion(qa.invert()));
        chest.getWorldQuaternion(qa);
        neck.position.sub(p1.set(0,ribRise,0).applyQuaternion(qa.invert()));
      }
      if(shiftX || gatherHips || hipLift){
        // Bring the hocks up under the belly while the rib cage and chin
        // remain above the planted paws.
        p1.set(shiftX,-hipLift,-gatherHips);
        pelvis.getWorldQuaternion(qa);
        spine.position.add(p2.copy(p1).applyQuaternion(qa.invert()).multiplyScalar(.37));
        spine.getWorldQuaternion(qa);
        chest.position.add(p1.applyQuaternion(qa.invert()).multiplyScalar(.63));
      }
      // Let the paws land first. As the neck relaxes, the cheek settles
      // on one wrist and the collar stops following the roll of the face.
      // On a wake cue first lift the cheek from its support. The shoulder
      // spring can then extend without tossing the head along with it.
      const wakeAge=rest?.wakeAt!=null ? f.t-rest.wakeAt : -1;
      const rouse=motion?0:smooth(0,.125,wakeAge)*(1-smooth(.15,.34,wakeAge));
      const pillow=Math.max(smooth(.28,.73,f.sleep)*(1-.61*rouse),smooth(.1,.86,sideRoll));
      // Rest awake above the paws. The same support yields gradually as
      // the eyes close or the cat rolls onto the outside of the wrist.
      const alert=nap*(1-boardRest)*(1-pillow);
      // The ears locate the sound, then the eyes track across the desk.
      // More watchful cats turn sooner and hold the chin higher.
      const restTime=(f.t-(rest?.t0??f.t))*(character?.rate??1);
      const interest=character?.attention??0;
      const glanceSide=character?.glanceSide??1;
      const cheekRoll=character?.cheekRoll??0;
      const attentive=rest?.calm ? 0 : alert*smooth(.928,1,lie);
      const ask=attentive*smooth(1.5,2.36,restTime)*(1-smooth(3.15,4.36,restTime))*(f.state.nag?1:0);
      const attentiveEar=motion?0:attentive*smooth(1.19,1.48,restTime)*(1-smooth(1.55,2.28,restTime));
      const glance=smooth(1.55,2.45,restTime)*(1-smooth(3.28,4.81,restTime))*attentive;
      const chinLift=(onBoard ? .065 : .196)*(1-pillow);
      if(rise){
        // The blades slide along the rising ribs. Keep the sockets in
        // reach of the same desk landmarks and the arm lengths constant.
        pelvis.getWorldQuaternion(qa);
        spine.position.add(p1.set(0,stance.ribs*rise,0).applyQuaternion(qa.invert()));
        chest.getWorldQuaternion(qa);
        neck.position.add(p1.set(0,stance.neck*rise,0).applyQuaternion(qa.invert()));
        p1.set(0,stance.ribs*rise,0).applyQuaternion(qa);
        for(const leg of limbs)leg.scapula.position.addScaledVector(p1,-.63);
      }
      if(alert || hunt>.001){
        chest.getWorldQuaternion(qa);
        neck.position.add(p1.set(.02*toyYaw,.119*alert+.008*glance+.055*hunt,-.028*alert-.03*hunt).applyQuaternion(qa.invert()));
      }
      // As the chest drops, leave room for the jaw and whiskers between
      // the reaching forelegs, including with a larger custom head.
      const stretchingCat=extending && !motion;
      if(stretchingCat && lie>.64){
        const height=.186+.52*Math.max(-.05,head.scale.x-1);
        chest.getWorldQuaternion(qa);
        neck.position.add(p1.set(-.036,height,0).multiplyScalar(smooth(.64,.975,lie)).applyQuaternion(qa.invert()));
      }
      // Desk paws sit lower than the keyboard and need more neck flexion.
      const deskDip=(.026-.085*boardRest)*pillow;
      const neckDip=mix(-.30+.30*f.sleep-(stretchingCat?.097:0),.09+deskDip-chinLift-.145*curl,frontRest);
      rotateBone(neck,(f.turn?.pitch||0)+.086*facingAway+free*(.14*brace-.09*hoist+.19*recoil)+.14*anticipate+.58*dip-.123*standing-.23*forward+neckDip*lie-.18*carried+response.pitch*expressive,
        (.31-.15*frontRest)*lie+.18*transfer+response.yaw*expressive+.30*toyYaw+.16*swipe+.655*nest,
        lean*mix(.26,.02,mouseLoad)+.036*f.link.lean+.12*transfer+response.roll*expressive);
      const dressAge=f.t-(f.state.dressAt??-100);
      dressing=1-smooth(0,.48,dressAge);
      const settle=free*smooth(.04,.32,dressAge)*(1-smooth(.38,.89,dressAge));
      // Dip with each lick and lean into the wrist as it crosses the brow.
      const wipingPaw=limbs[1],cleaning=wipingPaw.mode==='wash';
      const interrupted=wipingPaw.mode==='fold' && wipingPaw.washPole>0;
      const releaseWash=interrupted?1-smooth(0,wipingPaw.foldSpan,wipingPaw.age):0;
      const wash=wipingPaw.wash*(cleaning?1:releaseWash);
      const wipe=wash*wipeAt(wipingPaw.washPhase);
      const lick=cleaning?wash*lickAt(wipingPaw.washPhase):0;
      const nod=f.state.act?.kind==='nod'?clamp((f.t-f.state.act.t0)/f.state.act.dur,0,1):0;
      // A quick dip and smaller recovery, with the eyes back on the viewer
      // before the chin has fully risen.
      const saveNod=.204*smooth(0,.30,nod)*(1-smooth(.30,.68,nod))
        -.051*smooth(.42,.71,nod)*(1-smooth(.71,1,nod));
      // The gaze leads. Pitch the skull a little later, in the same direction
      // as the pupils. The neck already supplies most of the descent.
      const attending=Math.max(focus,anticipate);
      const watch=free*(1-shield)*(1-wash)*(1-yawn);
      if(!initialized)chinFollow.set(0);
      const overKeys=f.t-f.state.lastKey<.6 || f.space>.05 || f.t<f.state.friendTapUntil || f.state.act?.kind==='oops' ||
        routine?.kind==='nudge' || f.state.boardSlam!=null;
      const keyFocus=overKeys && !motion && f.state.boardSlam==null && routine?.kind!=='nudge' &&
        f.t>=f.state.friendTapUntil && !f.state.act && !f.paws.L.onMouse;
      const lookDown=keyFocus ? .666 : overKeys ? .39 :
        gesture && f.state.act?.kind==='inkpawLift' ? (motion?.39:.318) : .10;
      if(advance)chinFollow.step(lookDown*f.gaze[1],f.dt);
      const turnYawn=f.turn?.jaw||0;
      const breath=f.state.yawn ? clamp((f.t-f.state.yawn.t0)/f.state.yawn.dur,0,1) : 0;
      const inhale=smooth(0,.08,breath)*(1-smooth(.08,.24,breath));
      const release=smooth(.73,.87,breath)*(1-smooth(.87,1,breath));
      // A short, two-part trill introduces idle chatter. Yield to a touch
      // or a key, even if the text stays on screen a little longer.
      const speaking=watching && !f.state.act && !f.state.scene && !f.state.petting && !f.turn ? f.speakAge??-1 : -1;
      const greeting=watch*(1-f.cross)*smooth(.02,.24,speaking)*(1-smooth(.63,1.14,speaking));
      // The nose travels up after the jaw starts to open. The chin
      // returns toward the chest only once the lips are almost together.
      const liftJaw=!motion && breath ? smooth(.104,.471,breath)*(1-smooth(.655,.898,breath))*free*(1-shield) : yawn;
      const up=.28*liftJaw+.13*turnYawn+.54*rubLift+.067*greeting;
      const dipChin=.08*anticipate+.04*inhale+(motion?.058:.153)*release+.05*swallow;
      const hiss=Math.max(0,f.open-yawn-turnYawn);
      const bow=(motion?.15:.402)*wash+.063*lick+.24*wipe;
      const mousePitch=motion?0:.29*checkMouse+.098*mouseLoad;
      const boardLook=motion?0:smooth(0,.17,slamAge)*(1-smooth(.69,1.06,slamAge));
      const observe=(.52+.22*fallingCup)*cupWatch+(motion?0:.363*knead+.039*weight*weight)+
        (motion?.54:.334)*swatDip*free+.158*boardLook;
      const desiredPitch=dipChin-up+bow+observe+saveNod+mousePitch+.17*settle+(motion?.55*tracking+.063*gather-.081*(toy?.cushion||0):drop);
      // A key can interrupt a face wash or a yawn at peak flexion.
      // Preserve the head's arc while the working paw starts its reach.
      if(!initialized)expressionPitch=desiredPitch;
      if(advance)expressionPitch+=clamp(desiredPitch-expressionPitch,-2.3*f.dt,2.3*f.dt);
      // Keep the nod with the paws, even if a resting pose delayed them.
      const coverPitch=motion && pawCover<f.link.cover ? .23*shield : f.link.pitch;
      rotateBone(head,-.30+.080*uprightSeat*(1-wash)*(1-shield)+coverPitch+expressionPitch+(character?.nod||0)*expressive
          +watch*(chinFollow.x*(1-hunt)-.65*f.breathe)-.14*lie+.14*f.sleep+.16*hiss,
        f.headYaw*.60*(1-attending)*(1-hunt)-.16*shield-.19*checkMouse-.54*cupWatch+(motion?.337:.125)*swipe+(motion?.39:.60)*toyYaw+lead+.046*washingWeight-.063*(motion?0:wipe)+.40*lie+(character?.turn||0)*expressive,
        K.cat.head.rotation.z*.72+(motion?0:.062*swipe)-.09*hunt+(character?.roll||0)*expressive+.085*settle-(motion?.18:.292)*wipe+lean*mix(.23,.08,mouseLoad));
      if(lie>0){
        // Keep a little of the body yaw when the head comes to rest.
        head.parent.getWorldQuaternion(qa).invert();
        const nod=mix(-.12+.27*f.sleep,.064+(motion?.17:.13)*pillow-(.145+.061*interest)*alert-.045*glance,frontRest);
        const sniff=meal?smooth(.64,.98,lie)*(1-smooth(0,.49,mealAge)) : 0;
        qb.setFromEuler(angles.set(
          nod+.194*nest+.64*dip+.13*sniff-.04*swallow+.03*f.open,
          yaw-mix(.06,.10+.09*pillow,frontRest)+(.144+.038*interest)*glance*glanceSide+.073*cheek+.907*nest,
          -.045-.083*cheek+(.16+.113*pillow)*frontRest+.21*curl+.644*nest-.08*alert
            -.053*glance*glanceSide-.132*ask+cheekRoll*pillow*frontRest,'YXZ'));
        qa.multiply(qb).multiply(original.get(head).world);
        head.quaternion.slerp(qa,lie);
      }
      motion?.prepare?.(f,{lie,pillow,wash,wipe,lick,yawn,advance,stretching,shield});
      for(const [i,ear] of earBones.entries()){
        const control=f.ears[i].group.rotation;
        const pin=.19*shield+.23*yawn+.09*turnYawn+.10*nap*pillow+.08*stretching+.045*focus+
          .18*f.cross+.17*recoil+(motion?0:i?.14:.032)*wipe;
        const side=i?1:-1;
        let swivel=.10*toyYaw-side*.08*hunt,perk=(.066+.052*gather)*hunt;
        // On a visual scan the nearer ear follows the eyes before the
        // skull finishes the turn. Keep the far ear listening out.
        if(!motion && f.state.act?.kind==='look'){
          const eye=f.gaze[0],near=side*eye>0;
          swivel+=eye*(near?.18:.042);
          if(near)perk+=.068*Math.abs(eye);
        }
        if(f.state.act?.kind==='ear'){
          const u=(f.t-f.state.act.t0)/f.state.act.dur;
          const lead=smooth(0,.16,u)*(1-smooth(.17,.43,u));
          const follow=smooth(.24,.56,u)*(1-smooth(.61,.97,u));
          const near=f.state.act.side===side;
          swivel=f.state.act.side*(near?.48*lead+.27*follow:.12*follow);
          perk=near?.16*lead-.09*follow:.065*follow;
        }
        if(!motion){
          // The nearer pinna turns first, including the folded ears of
          // InkPaw. Keep the opposite ear free to listen behind the head.
          const locate=attentiveEar*(side===glanceSide?.21:.06);
          const twitch=(character?.perk||0)*(side===Math.sign(character?.roll||0)?.52:1);
          swivel+=glanceSide*locate-side*twitch;
          perk+=.46*locate+.53*twitch+(side<0?.16:.075)*rouse;
        }
        rotateBone(ear,control.x*.7+.44*lie-pin+perk,swivel-.16*glance*glanceSide,control.z+side*(f.ears[i].tilt-.20*lie-pin));
      }
      for(const [i,s] of ['R','L'].entries()){
        const sign=i?1:-1;
        rotateBone(req('HindUpper.'+s),-.48*lie,sign*.07*lie,sign*.15*lie);
        rotateBone(req('HindLower.'+s),.72*lie,0,0);
        rotateBone(req('HindPaw.'+s),-.55*lie,0,0);
      }
      const phase=(f.t*Math.sqrt(character?.rate??1)%6.1)/2.5;
      const sweep=phase<1 ? Math.sin(Math.PI*phase)**2*lie*f.sleep : 0;
      const sweeping=motion?f.state.act:tailAct;
      const followThrough=tailReleased===null ? 1 : 1-smooth(0,tailFade,f.t-tailReleased);
      const flickPhase=sweeping?.kind==='tail'?clamp((f.t-sweeping.t0)/sweeping.dur,0,1):0;
      // A companion's tap is followed by one small ripple toward the
      // tip. A hand on the cheek keeps the end raised through the rub.
      const replyAge=routine?.kind==='nudge' ? f.t-routine.t0 : f.t-(f.state.friendTapUntil??-100)+.85;
      // Finish pushing off the desk before thumping after a sudden wake.
      // Spread the uncurl across the approach to the first impact (.80).
      // Drive the seated curl, the joints and the contact shape from one
      // phase. Stacking three eases here snapped the tip back to the hip.
      const beat=f.state.thumpPhase;
      const extent=clamp(beat/.78,0,1);
      const approachTap=mix(smooth(0,1,extent),extent,.70);
      const thump=Math.min(approachTap,motion?f.thump:f.thump*(1-smooth(.02,.49,lie)));
      // A wide brush needs to open earlier to clear the hock. Preserve
      // room for the wrist when a key takes over partway through the tap.
      const toSpace=smooth(.01,.24,f.space);
      const unbend=mix(thump,smooth(0,.58,thump),longHair?1:toSpace);
      const receptive=free*(1-standing)*(1-thump)*(1-f.space);
      const socketLift=standing && stance ? (longHair?.259-.74*heavier:.305-.42*heavier) : 0;
      const fullness=tailCoat.morphTargetInfluences[tailCoat.morphTargetDictionary.Plume];
      // On rising from the bowl the long tip passes the lifted hock.
      // Quieten the free wag while a broad curl turns clear at mid-rise.
      const clearBowl=longHair && atBowl ? smooth(.45,1,fullness)*Math.sin(Math.PI*lie)**2 : 0;
      for(const [i,b] of tail.entries()){
        const echo=replyAge-.047*i;
        const answer=smooth(.08,.28,echo)*(1-smooth(.36,.65,echo));
        const perk=(answer+.56*f.state.rub+.42*gather*hunt-.17*land)*receptive*(i/4)**2;
        const rate=character?.rate??1;
        const wave=Math.sin(f.t*1.7*rate-i*.46/rate)*(1-.91*lie)*(1-thump)*(character?.tip??1)*(1-.82*clearBowl);
        const lift=(character?.lift??0)*receptive;
        const counter=(brace+.42*hoist-.75*recoil)*free;
        const flickBeat=clamp((flickPhase-.035*i)/.80,0,1);
        // Spread a heavy plume's flick across the last few joints.
        // A sharp bend at the last one pinches its inner arc.
        const flickWeight=longHair?.75-.12*i:.46;
        const tipFlick=followThrough*(i/4)**2*Math.sin(2*Math.PI*flickBeat)*Math.sin(Math.PI*flickBeat);
        // Trail the turn from the root towards the tip, then damp the
        // counter-swing during the pause facing away from the keyboard.
        const behind=turnAge-.09*i;
        const trail=standing>0?standing*Math.abs(Math.sin(Math.PI*K.turnProgress(behind))):0;
        rotateBone(b,.045*wave-.076*counter+.035*f.lift*(i/4)*thump+(i===1?-.05:0)*lie,
          (.075-.028*receptive)*wave+.17*perk+(i>1?-.09:.08)*lie+.13*sweep*(i/4)-.105*trail+.075*stretching*(i>1?-1:1),
          -.04*wave-.30*perk+lift*(i===2?.46:i===3?-.17:0)+.12*(f.link?.beat||0)*(i/4)**2+flickWeight*tipFlick+(i>1?-.05:-.06)*lie-(i===0?.13:0)*trail);
      }
      // Keep each breed's curl in free motion. Moving the bones while
      // fading into the short bind shape used to shorten the visible arc
      // by a quarter halfway through a wag or a turn.
      const waving=sweeping?.kind==='inkpawTail' && (!motion || !!gesture);
      const curlAge=waving?f.t-sweeping.t0:0;
      const relax=followThrough*smooth(0,.45,curlAge)*(1-smooth(1.58,2.26,curlAge));
      const arch=!motion && !frontRest && !mealShift ? Math.max(stretching,lie*.89) : 0;
      if(arch)faceMorph(tailCoat,'Reach',arch);
      const coil=motion?1-Math.max(smooth(0,.58,lie),unbend):
        (1-(frontRest || mealShift ? lie : arch))*(1-unbend);
      // Release before the quickest stretch of a Space stroke.
      const seated=(character?.seated??0)*Math.max(0,1-4*f.space)**2;
      const compress=smooth(.015,.32,Math.max(f.space,thump));
      // Let the soft extra coat yield only where a stroke lands.
      faceMorph(tailCoat,'Press',fullness*compress);
      faceMorph(tailCoat,'Coil',coil*(1-uncoil)*(1-smooth(.12,.88,f.space)));
      if(coil>0){
        tail[0].parent.getWorldQuaternion(qa);
        dir.set(0,1,0).applyQuaternion(qa.invert());
        const open=coil*(1-f.space)*(1-.83*standing);
        // Swing outside the hock on the way out and back, especially
        // when a letter key draws the other paw across a short spacebar.
        const around=motion?0:.157*Math.sin(Math.PI*f.space);
        tail[0].quaternion.premultiply(qb.setFromAxisAngle(dir,(.215+around+tuck*seated)*open));
        tail[2].parent.getWorldQuaternion(qb);
        // The long plume curls back over the hip on the rear hold.
        // Open the middle joint as the hind feet rise, keeping the root
        // planted and allowing a wider brush to pass outside the flank.
        const flare=longHair ? (.20+.90*Math.max(0,(shape?.girth??1)-1))*standing : 0;
        qa.setFromEuler(angles.set((motion?-.535:-.50+bend*seated)*open,flare,
          (motion?-.27:-.18+hook*seated)*open,'XYZ'));
        tail[2].quaternion.premultiply(qa.multiply(qb).premultiply(qb.invert()));
      }
      // Swing the base clear before the first hock steps back, then
      // keep the tail outside the turning thigh until both heels settle.
      if(standing>0){
        tail[0].parent.getWorldQuaternion(qa);
        dir.set(0,1,0).applyQuaternion(qa.invert());
        tail[0].quaternion.premultiply(qb.setFromAxisAngle(dir,.30*smooth(0,.34,standing)));
        if(!motion){
          // Carry the curl higher as the paws take the load. Lift
          // about the transverse axis of the tail in the animal's frame.
          dir.set(1,0,1).normalize().applyAxisAngle(upright,yaw).applyQuaternion(qa);
          tail[0].quaternion.premultiply(qb.setFromAxisAngle(dir,(.68+.18*(character?.tailLift??0))*standing));
          if(stance){
            // Lift the socket with the rising loin. The first sections
            // also carry pelvis weights, handled by the coat solver.
            tail[0].position.add(p1.set(0,socketLift*standing,0).applyQuaternion(qa));
            // Gather the outer arc as the trailing hind foot
            // comes around. Bank about the root, preserving the arc.
            const bank=(longHair?.062+.85*heavier:.032+.76*heavier)*standing*smooth(.15,.83,-Math.sin(yaw));
            if(bank){
              dir.set(0,0,1).applyQuaternion(qa);
              tail[0].quaternion.premultiply(qb.setFromAxisAngle(dir,bank));
            }
            // Open the middle of the hook in the cat's own frame. A
            // world-space tilt pushes the tip back into the raised loin
            // when the cat faces away. Keep the raised root and lengths intact.
            tail[2].parent.getWorldQuaternion(qa);
            qb.setFromAxisAngle(upright,yaw).invert().multiply(qa);
            const liftHook=.172+.28*heavier;
            qa.setFromEuler(angles.set(-liftHook*standing,.318*standing,0,'XYZ'));
            tail[2].quaternion.premultiply(qa.multiply(qb).premultiply(qb.invert()));
          }
        }
      }
      // Leave space behind the hock before curling the tip back inward.
      if(waving || flickPhase>0){
        const clear=smooth(.07,.46,curlAge)*(1-smooth(.96,1.34,curlAge));
        tail[0].parent.getWorldQuaternion(qa);
        dir.set(0,1,0).applyQuaternion(qa.invert());
        tail[0].quaternion.premultiply(qb.setFromAxisAngle(dir,followThrough*(flickPhase>0?.21*Math.sin(Math.PI*flickPhase):.54*clear)));
      }
      if(lie>0){
        // Follow the lowered rump and keep the curl behind the keycaps.
        // A wake-up tap reaches out before the hips have settled. Keep
        // the root closer to the hip as the end of the tail opens out.
        const tucking=motion?0:smooth(.02,.39,thump);
        const arc=(motion ? .185 : .145-.126*tucking)*Math.sin(Math.PI*nap);
        // A wide hip can meet the inside of a fine tail. A broad plume
        // also needs room at the far end, close to the folded forearm.
        const extra=longHair ? Math.max(.20*brushGrowth+.42*flankGrowth,.115*brushGrowth+.70*flankGrowth)
          : .165*brushGrowth+.43*flankGrowth;
        // While rolling onto the cheek the flank spreads against
        // the floor. Sweep the tail behind it, then settle in place.
        const sweepBack=motion?0:.016*Math.sin(Math.PI*roll);
        p1.set((.183-.16*boardRest+extra*(1-boardRest))*nap-.045*curl+arc,
          -.353*nap-hipLift-.043*boardRest*nap,-(.108+sweepBack)*nap);
        if(atBowl)p1.set(-plumed*(.24+(longHair?5.62:1.15)*heavier),-.211,-.135).multiplyScalar(smooth(0,1,lie));
        tail[0].position.add(p1.applyQuaternion(qa.copy(rotation).invert()).applyQuaternion(pelvisRestInverse));
        const bend=tail[1];
        bend.parent.getWorldQuaternion(qa);
        dir.set(Math.cos(yaw),0,-Math.sin(yaw)).applyQuaternion(qa.invert());
        bend.quaternion.premultiply(qb.setFromAxisAngle(dir,(.79-.072*frontRest)*lie));
        if(clearBowl){
          tail[4].parent.getWorldQuaternion(qa);
          dir.set(0,1,0).applyQuaternion(qa.invert());
          tail[4].quaternion.premultiply(qb.setFromAxisAngle(dir,.478*clearBowl));
        }
      }
      if(nap>0){
        for(let j=0;j<tail.length;j++){
          tail[j].parent.getWorldQuaternion(qa);
          dir.set(0,1,0).applyQuaternion(qa.invert());
          // With the forepaws on the keyboard the hip sits farther
          // forward. Sweep the tail behind the hocks instead of over them.
          let angle=tailCurl[j]*nap;
          if(j===0)angle+=2.36*boardRest*nap;
          if(j===1)angle+=.083*nap-.19*curl;
          tail[j].quaternion.premultiply(qb.setFromAxisAngle(dir,angle));
        }
      }
      const turning=standing>.0001 || Math.abs(Math.sin(yaw/2))>.0001;turnCenter.copy(pivot).add(seat);
      const atDesk=!turning && (lie<.001 || typing);
      if(atDesk)fitContacts(f);
      if(curl>0){
        // Roll across the spine onto the right hip. Keep the shoulders
        // and the tail in contact while the upper knee comes forward.
        const axis=dir.copy(alongBack).applyQuaternion(pelvisRestInverse);
        qb.setFromAxisAngle(axis,.39*curl+.094*nest);
        pelvis.quaternion.multiply(qb);
        qb.invert();
        for(const joint of [spine,tail[0]]){
          joint.position.applyQuaternion(qb);
          joint.quaternion.premultiply(qb);
        }
      }
      if(lie>=.001){
        for(const leg of hindLimbs){
          // Footfalls are in desk space. Interpolating the heel from
          // the rotated pelvis makes *both* soles leave the floor.
          const near=leg.side<0;
          const first=near?smooth(.01,.29,lie):smooth(.225,.478,lie);
          const second=near?smooth(.47,.79,lie):smooth(.60,.90,lie);
          // On the floor the near foot retreats a full body length. Let
          // it travel with the hips for longer. Parking it halfway down
          // leaves a square fold in the hock as the pelvis passes over it.
          const tuck=!motion && chestDown && !onBoard;
          const stride=atBowl?.53*first+.47*second:
            near?smooth(.015,tuck?.644:.49,lie):smooth(tuck?.533:.48,.955,lie);
          const home=original.get(leg.paw).at;
          heelGoal.copy(home).add(seat);
          const x=atBowl?(near?.16:.25):extending?(near?.30:.27):
            onBoard?(near?.217:-.08):(near?.107:-.175);
          const z=atBowl?(near?-.595:-.32)+mealShift:extending?(near?-.735:-.51):
            onBoard?(near?-.462:-.084):(near?-1.036:-.65);
          // The outer hock arcs around the descending elbow.
          const arc=motion?.hockArc??(.184+.31*nest);
          heelGoal.x+=x*stride+(!near && chestDown ? arc*Math.sin(Math.PI*stride) : 0);
          heelGoal.z+=z*stride;
          const folded=smooth(.62,.94,lie);
          heelGoal.x+=((near?.062:-.106)*curl-(near?0:.087)*nest)*folded;
          heelGoal.z+=((near?.083:.112)*curl+(near?0:.126)*nest)*folded;
          const lift=Math.sin(Math.PI*(atBowl?first+second:stride));
          heelGoal.y=K.keyboard.group.position.y+home.y+.081*lift*lift+(near?0:.119)*curl;
          solveHind(leg,1,yaw+restYaw*stride,1,curl);
        }
      }else if(!gesture){
        const weight=turning?1:clamp(Math.max(gather,bat,hunt,mouseSupport/.88,reach*12,braceSpace*10),0,1);
        if(weight>0.001)for(const leg of hindLimbs)plantHind(leg,weight,turning,hindStance,standing,hurry);
      }
      // The keyboard is farther forward than the desk rest spot. Release
      // seated support earlier there, before the wrists move over the keys.
      const lowering=f.state.lieAt==='board'?2*lie:lie;
      const unseat=smooth(0,.42,Math.max(lowering,standing,Math.abs(Math.sin(yaw/2))));
      for(const [i,leg] of limbs.entries()){
        const goal=p3.copy(leg.goal);
        if(leg.mode==='wash' || leg.mode==='raise'){
          // Target the current head, after the nod and chest have settled.
          const washing=leg.mode==='wash',u=washing?leg.wash:leg.cover;
          if(washing)washContact(p2,leg.washPhase);
          else if(f.link?.cover){
            eyePin.getWorldPosition(p2);
            const extra=Math.max(0,head.scale.x-1);
            p2.x+=((motion?.25:.169)+.16*extra)*leg.sign;
            p2.y+=motion?.095:.132;
            // The palm rolls a little later than the paw rises. Keep
            // the wrist ahead of the muzzle until the pad folds.
            const fold=Math.min(u,-leg.padPitch/shieldPitch);
            const forward=motion || longHair ? .365 : .286;
            p2.z+=leg.cheekRoom+.44*extra+mix(forward,motion?.176:shieldDepth,smooth(.88,1,fold));
          }else if(f.link.peek){
            eyePin.getWorldPosition(p2);
            // Relax the toe pads around the lip, one paw above the
            // other in the edge lens. The spaniel has a longer muzzle.
            p2.x+=leg.sign*(motion?.59:.561);
            p2.y+=(motion?.23:.202)-.07*leg.sign*f.link.edge-.17*f.link.leanOut;
            p2.z+=motion?.283:.258;
          }else{
            eyePin.getWorldPosition(p2);
            p2.x-=.784+.044*f.link.wave;
            p2.y-=.53+.036*Math.abs(f.link.wave);
            p2.z+=.07;
          }
          goal.lerpVectors(leg.home,p2,u);
          if(leg.shielding){
            const arc=Math.sin(Math.PI*u);
            // Curve the spaniel's wrists around the nose before folding
            // the toes inward against the brow.
            goal.x+=(motion?.38:.122)*leg.sign*arc;
            goal.z+=.48*arc;
          }else goal.z+=.23*Math.sin(Math.PI*u);
        }
        // The two bind poses have a small common yaw bias.
        const toeIn=mix(restYaw-leg.sign*.14,.164-leg.sign*(.27-.05*(1-boardRest)*(1-pillow)*smooth(.62,.995,lie)),frontRest);
        let footYaw=mix(leg.padYaw,toeIn,lie),turnPad=lie;
        // Open the wrists a little as the two paws meet on a chord.
        if(atDesk && !motion && limbs.every(l=>l.mode==='key')){
          const near=1-smooth(.20,.41,limbs[0].goal.distanceTo(limbs[1].goal));
          footYaw-=leg.sign*.27*near;
        }
        if(lie>.0001){
          // Plant each foot in desk space. The chin follows the paws,
          // so a moving muzzle cannot drag a loaded wrist sideways.
          const padDepth=leg.home.z+(onBoard?.729:-.113)-setback+leg.sign*(.016-.008*frontRest);
          const landing=seat.x-(onBoard?.328:.387)+leg.sign*(stance?.138:.135);
          p2.set(landing,0,padDepth);
          if(chestDown && !onBoard && leg.sign>0 && (motion || longHair)){
            // Round the bib with the last wrist, then bring it back
            // underneath the cheek as the elbow folds onto the desk.
            p2.z+=(motion?.038:.032)*smooth(.46,.77,lie)*(1-smooth(.81,.968,lie));
          }
          if(onBoard){
            // The keyboard is higher. Curl the two wrists under the jaw
            // only after both soles have crossed the back row.
            mouth.getWorldPosition(p2);
            p2.x=mix(landing,p2.x+.135*leg.sign+.012+.028*pillow,smooth(.89,.998,lie));
            p2.z=padDepth;
          }else if(curl){
            // The whole rig turns after IK. Undo that turn on the desk
            // anchors first, so the cheek can roll over two planted paws.
            p2.sub(rollPivot).applyAxisAngle(upright,-curlYaw).add(rollPivot);
            // Pivot the wrists under the load. The spaniel turns farther
            // through the shoulders and its inside elbow stays folded.
            footYaw+=motion?-(leg.sign>0?.80:.50)*curlYaw:(leg.sign>0?-.09:.04)*curl;
          }
          p2.y=K.keyboard.surfaceAt(p2.x,p2.z)+.039;
          if(atBowl){
            // Leave the muzzle a clear path to the rim, with the elbows
            // folded beside the ribs and the feet just behind the saucer.
            footYaw=mix(leg.padYaw,leg.sign*.08,lie);
            p2.copy(servingPoint);
            p2.x+=leg.sign*(motion?.37:.405)-.035;
            p2.z-=(motion?.225:.135)+.032*leg.sign;
            p2.y=K.keyboard.group.position.y+(motion?.008:.022);
          }else if(extending){
            // The feet do not follow the muzzle back as the rump rises.
            // Weight transfers through the straightening forearms.
            p2.x=.15+leg.sign*(motion ? .425 : .393);
            p2.z=leg.home.z+.453+leg.sign*.067;
            p2.y=K.keyboard.surfaceAt(p2.x,p2.z)+.023;
            footYaw=mix(leg.padYaw,restYaw+.061*leg.sign,lie);
          }
          // Hand the load to one forepaw before lifting the other.
          // Stepping forward onto the keycaps takes less time than
          // backing down off the lip. Run the same arcs in reverse on
          // rising, even if an input interrupts the middle of a step.
          const ontoKeys=boardRest || extending;
          // Prioritise the supporting wrist if its partner already
          // has to reach a queued key as soon as the chest is up.
          const settle=f.paws.R.riseKey ? (ontoKeys?.093:.049) : .017;
          const step=leg.sign<0?smooth(settle,ontoKeys?.435:.49,lie)
            :smooth(ontoKeys?.33:.407,ontoKeys?.84:.915,lie);
          const lift=Math.sin(Math.PI*step);
          const release=smooth(0,.38,step);
          if(motion && curl>0 && leg.sign>0){
            // Roll the spaniel upright with the trailing wrist still
            // behind the keycaps. Step forward after the shoulder turns.
            const clearance=smooth(.04,.19,curl)*(1-smooth(0,.16,step));
            goal.z-=clearance*.029;
          }
          turnPad=lie*release;
          footYaw=mix(leg.padYaw,footYaw,release);
          goal.lerp(p2,step);
          goal.y+=.077*lift*(atBowl?1.19-.47*step:1);
          if(ontoKeys)goal.y+=.051*smooth(0,.07,step)*(1-smooth(.11,.45,step));
          goal.x+=leg.sign*(stretchingCat?.112:.045)*lift*lift;
          // Keep the first step inside the ear as a side sleeper rises.
          if(motion && f.link.cover && leg.sign<0)goal.x+=.043*lift*lift;
        }
        // A planted paw still carries weight as the chest lowers.
        // Fold its toes with its own wrist once it clears the case.
        restShape(leg.fur,frontRest*turnPad);
        if(turning)footYaw=turnStep(goal,leg.home,leg.sign,false,standing,hurry);
        solveLeg(leg,goal,footYaw,atDesk,lie,unseat,atBowl?1:frontRest,boardRest*smooth(.38,.95,lie),turnPad);
        if(!motion && (leg.mode==='wash' || leg.mode==='fold' && leg.washPole))fitWash(leg);
        if(advance)leg.toe.getWorldPosition(leg.last);
      }
      const tailLift=extending?Math.max(stretching,.58*smooth(.1,.78,lie)):0;
      if(atBowl || tailLift>.001){
        // Rest the tail behind the hock when feeding. On a stretch
        // lift from the base, letting just the tip fall back over.
        // Rotate, never lengthen, the five articulated segments.
        // Let a full plume clear the hock before it rolls forward over
        // the raised hips. The heavy tip trails the turn at the root.
        const brush=longHair && !atBowl ? smooth(.18,.90,tailLift) : 0;
        for(const [j,joint] of tail.entries()){
          joint.getWorldPosition(p1);
          tailNodes[j+1].getWorldPosition(dir).sub(p1).normalize();
          if(atBowl){
            p2.copy(mealDirs[j]);
            if(!motion && (j===2 || j===3))p2.applyAxisAngle(upright,j===2?-.167-.22*plumed:-.051);
          }
          else {
            p2.copy(stretchDirs[j]);
            if(brush)p2.applyAxisAngle(p1.set(1,0,0),(.74-.08*j)*brush);
            p2.applyAxisAngle(upright,restYaw-.25*brush);
          }
          qa.setFromUnitVectors(dir,p2);
          joint.parent.getWorldQuaternion(qb);
          qa.multiply(qb).premultiply(qb.invert());
          joint.quaternion.slerp(qa.multiply(joint.quaternion),atBowl?smooth(.12,1,lie):tailLift);
        }
      }
      motion?.tail?.(f,{lie,yaw,curl,boardRest,stretching,standing,atBowl});
      // Set the outgoing curl first so reachTail starts from the visible
      // pose and still owns the endpoint on every pressed frame.
      if(!motion && waving)applyGesture(gestures.get('inkpawTail'),sweeping,f.t,followThrough);
      const tap=smooth(0,.85,f.space);
      let compact=0,underWrist=0;
      if(f.space>0){
        // Swing out around the haunch as the shoulder reaches across.
        // The spaniel has a lower, rearward socket and its own tap sculpt.
        if(motion)p1.set(-.009,-.107,-.113);
        else p1.set(.14+(longHair?-.31:.475)*heavier,-.065,-.082);
        p1.multiplyScalar(braceSpace);
        tail[0].position.add(p1.applyQuaternion(qa.copy(rotation).invert()).applyQuaternion(pelvisRestInverse));
        const spaceKey=K.keyboard.resolve('Space');
        K.keyboard.keyTop(spaceKey,p3);
        // Blend continuously between the 108-key and 61-key cap centres.
        compact=clamp((.766-p3.x)/.42,0,1);
        // On compact layouts the resting front paw covers the middle
        // of the bar. Keep the tip within the bevel on the free side.
        // Include the flared lock behind the contact. Its outside edge
        // otherwise catches the raised bevel of the adjacent modifier.
        const room=.0525*spaceKey.w-.085-(motion?.021*compact:0);
        const offset=clamp(.696-p3.x,0,room);
        const right=limbs[1],working=right.mode==='key';
        const renewed=working && right.fromKey && wristOverBar(right.from)>.25;
        // Blend directly between two contacts. Returning to the centre
        // between letters can put the tip through a still planted paw.
        const phase=working?(f.t-right.strikeTime)/Math.max(.001,f.paws.R.dur):0;
        const reach=working?smooth(0,renewed?1:.84,phase):
          right.mode==='home'?1-smooth(.065,.145,right.age):0;
        const paw=working?K.keyboard.keyTop(right.key,p2):right.from;
        const next=reach*wristOverBar(paw);
        const last=renewed?(1-reach)*wristOverBar(right.from):0;
        underWrist=next+last;
        const inset=smooth(.40,.94,f.space)*(
          next*(offset-tailLandingOffset(paw.x,p3.x,room,offset))+
          last*(offset-tailLandingOffset(right.from.x,p3.x,room,offset)));
        const arc=Math.sin(Math.PI*f.space);
        // Leave room behind the thigh when the cat leans out over
        // the far corner, without leaving the bevel of a shorter bar.
        const far=motion?.94*smooth(1.15,1.34,right.goal.x)*smooth(.43,.575,right.goal.z):
          smooth(1.06,1.26,right.goal.x)*smooth(.355,.66,right.goal.z);
        p3.x+=Math.min(room,offset+(motion?.106:mix(.080,.106,smooth(.54,.66,p3.x)))*far)+.21*arc-inset;
        p3.z-=mix(.032*smooth(.14,.25,offset+.21*arc),motion?.014:.042,underWrist);
        p3.y+=(motion?.0053:.00375)+(.065+(motion?.024:.012)*underWrist)*arc;
      }
      // A small Space weight must not replace a fully planted desk tap
      // with a nearly idle curl. Transfer that contact over a lifting arc.
      const deskTap=mix(thump,smooth(0,.85,thump),toSpace);
      const strength=Math.min(1,deskTap+f.space);
      if(strength>.0001){
        const keyShare=f.space/strength;
        if(deskTap){
          tail[0].getWorldPosition(p2);
          // Uncurl forward before sweeping out to the side. Rebound less
          // on the second tap, retaining the face track's contact timing.
          const sway=Math.PI*beat,opening=Math.max(0,1-beat);
          p2.x+=motion?1.223+.065*Math.cos(sway):
            1.219+.125*Math.cos(sway-.11)+.017*Math.sin(.5*sway)-.20*opening*f.lift;
          // When woken on the keyboard the hips are still retreating.
          // Unfold the brush forwards until it clears the hindquarters.
          const waking=motion?0:boardRest*lie*(1-deskTap);
          p2.z+=.47+(motion?.060:.095+.24*opening)*Math.sin(sway)+1.45*waking;
          const index=Math.floor(beat)%4;
          const reach=motion?.21:index===0?.18:index===1?.104:.142;
          p2.y=K.keyboard.surfaceAt(p2.x,p2.z)+.005+reach*f.lift;
          if(!keyShare)p3.copy(p2);
          else{
            p3.lerp(p2,1-keyShare);
            p3.y+=.208*Math.sin(Math.PI*keyShare);
            if(!motion){
              // A simultaneous outer key stroke leaves a smaller passage
              // below the wrist. Keep both end contacts fixed.
              const under=underWrist*smooth(.98,1.28,limbs[1].goal.x)*Math.sin(Math.PI*keyShare);
              // A long brush must round the hock on the outside before
              // it can duck under a paw on the far corner.
              p3.x+=(longHair?.12:-.094)*under;
              p3.z-=.116*under;
              p3.y-=.071*under;
            }
          }
        }
        const raised=!motion && limbs[1].mode==='key' ?
          smooth(.57,.71,limbs[1].goal.z)*(1-smooth(.76,.89,limbs[1].goal.z)) : 0;
        // Spread the extra travel from an outward sweep across the
        // approach. Preserve the timing and position at both contacts.
        const flick=followThrough*Math.sin(Math.PI*flickPhase);
        const swing=motion ? 0 : Math.max(relax,flick);
        // The shorter flick turns less of the tail behind the leg.
        // Allow extra clearance for a wide coat or a fuller custom tail.
        const brush=Math.min(1,(longHair ? .55 : .16)+4.55*heavier);
        const outward=(flickPhase>0 ? .70 : 1)*swing*brush;
        const shift=keyShare*strength*(1-strength)*(swing*(.30-strength)+.23*outward);
        // As the free tip turns back over the hock it has already
        // travelled outwards. Guide a heavy brush behind it instead.
        const returning=longHair ? smooth(.93,1.265,curlAge)*smooth(.03,.115,heavier) : 0;
        reachTail(p3,strength+shift,keyShare,Math.max(underWrist,.13*raised),outward,returning);
      }
      // The two contact sculpts are full surfaces, including the bend
      // around the hip and the rounded knuckle above the active switch.
      const patShape=motion?0:.97*deskTap*(1-tap);
      faceMorph(tailCoat,'Tap',tap*(1-compact)+patShape);
      faceMorph(tailCoat,'ShortTap',tap*compact);
      if(shapeTail){
        const {mode,age}=limbs[1];
        const cover=mode==='key'?smooth(0,.048,age+.017):1-smooth(.185,.271,age);
        const crossing=longHair ? underWrist*smooth(.025,.089,deskTap)*smooth(.5,.76,f.space) : 0;
        const fan=Math.max(smooth(.005,.36,f.space),smooth(.005,longHair?.19:.36,thump));
        shapeTail(fan,tap,patShape,fullness,cover,beat,crossing,standing,socketLift);
      }
      if(gesture || outgoing.size){
        if(gesture && (motion || f.state.act.kind!=='inkpawTail'))applyGesture(gesture,f.state.act,f.t);
        if(outgoing.size)releaseGesture(f.t);
        if(advance)for(const leg of limbs)leg.toe.getWorldPosition(leg.last);
      }
      // Correct the final surface. An additive tail clip can otherwise
      // rotate an already planted curl through the tabletop on its first beat.
      if(!motion){
        const clear=(1-smooth(0,.48,f.space))*(1-smooth(0,.44,thump));
        const unload=1-Math.max(0,1-Math.max(standing,lie)/.28)**3;
        const release=Math.max(unload,relax,smooth(0,.18,strength));
        // Once the curl points away from the keyboard, its lever in x
        // vanishes. Transfer support to the depth solve before that turn.
        const lateral=1-boardRest*smooth(.62,.90,lie);
        if(coil>0 && lateral>0)restOnDesk(coil*clear*lateral,0,release,longHair?.45*relax:0);
        if(nap || atBowl)restOnDesk(smooth(.31,.59,lie)*clear,atBowl?0:boardRest?-1:1,1);
      }
      for(const leg of limbs){
        leg.toe.getWorldPosition(p1);
        const height=p1.y-K.keyboard.surfaceAt(p1.x,p1.z);
        const lifted=smooth(.036,.148,height);
        const inspecting=gesture && f.state.act?.kind==='inkpawLift' && leg.side==='R';
        const grip=inspecting ? .64 : leg.sign<0 ? .96*f.link.flag : 0;
        const flex=Math.max(leg.flex,grip,turning?.44:0)*lifted;
        if(stance){
          const batting=routine?.kind==='swat' && leg.side===routine.paw;
          // Give the other forearm room when it crosses over a held mouse on the number pad.
          const gripRoom=leg===mouseArm && mouseLoad ? mouseLoad*smooth(.57,.86,p1.distanceTo(limbs[1].last)) : 0;
          const reach=batting ? lifted : inspecting ? .75*lifted : .48*gripRoom;
          faceMorph(leg.fur,'Carpus',reach);
          faceMorph(leg.fur,'Cuff',uprightSeat*(1-smooth(.025,.165,p1.distanceTo(leg.home))));
        }
        faceMorph(leg.fur,'ToeCurl',flex*(1-lie)*(1-shield));
        faceMorph(leg.fur,'Splay',Math.max(.78*stretching,leg.pressure*(1-lie))*(1-lifted));
      }
      const atKeys=K.keyboard.group.visible && atDesk && !f.turn && !f.state.lying &&
        !atBowl && !K.shopItems.playPose && !f.slamLift && !f.state.boardSlam && !f.link.listening && !f.link.outro;
      // Support the free paw when the other one leaves a key for the mouse
      // or comes back over the case after batting a toy.
      const braced=atKeys && !f.state.scene && !f.state.petting &&
        limbs.every(leg=>leg.mode==='key' || leg.mode==='home' || leg.mode==='mouse' || interrupted && leg===wipingPaw);
      const tapping=routine?.kind==='nudge' || f.t<f.state.friendTapUntil+.48;
      const boardNap=boardRest && lie>0 && K.keyboard.group.visible;
      const reaching=extending && lie>0 || boardNap;
      // Match Blender's half-rotation deform bone before sampling the
      // braced forearm. It shares the lower arm's rest frame.
      for(const {fold,lower} of limbs){
        if(lower.matrixAutoUpdate)lower.updateMatrix();
        lower.matrix.decompose(fold.position,qb,p1);
        fold.quaternion.copy(original.get(fold).q).slerp(qb,.5);
        if(reaching)fold.updateMatrixWorld(true);
      }
      for(const leg of limbs){
        const onBoard=braced && (leg.mode!=='mouse' || leg.age<.24);
        // On a dog the paw rolls before the shoulder lifts. Follow the
        // actual height for the first and last frames of a wipe.
        const wiping=motion && K.keyboard.group.visible && leg===wipingPaw &&
          (cleaning || interrupted || leg.quietReturn && f.state.petting);
        fitSole(leg,leg.slamGrip || reaching || wiping || leg.readyKey || atKeys && (onBoard || tapping || leg.mode==='key'),
          reaching && (!boardNap || leg.mode==='home'),boardNap);
      }
      const doze=smooth(3.2,3.81,restTime)*(1-smooth(4.1,4.86,restTime))*attentive;
      // The spaniel's russet freckles absorb much of the pink at small
      // desk sizes. Keep it legible on the muzzle without tinting the ears.
      cheekStrength.value=Math.max((motion?.72:.65)*f.blush,.42*f.link.smile);
      const attentionDown=Math.max(anticipate,focus,stretching);
      const peek=attentive*glanceSide*smooth(1.36,1.65,restTime)*(1-smooth(2.25,2.83,restTime));
      // The lids follow the exhale after the jaw has shut. Carry the
      // closure smoothly through the tongue's pass over the nose.
      const yawnLids=motion?0:smooth(.036,.26,breath)*(1-smooth(.60,.934,breath));
      const softEyes=(motion?.22:.43)*wash+(motion?.12:.20)*lick+.63*wipe;
      for(let i=0;i<2;i++){
        const eye=f.eyes[i];
        // The late-night proxy also narrows its whole eye group. During a
        // refused stroke the authored lid has already opened for the reaction.
        // The painted proxy also carries the preset's eye size. Only
        // its aperture belongs to Blink. The model has its own eye shape.
        const squint=f.state.petting && f.state.petRefused ? 0 :
          1-eye.group.scale.y/K.cat.proportions.eyes;
        const closed=clamp(Math.max(f.blink,f.sleep,yawnLids,smooth(.1,.55,Math.max(yawn,turnYawn)),
          softEyes, .24*focus+.54*swallow,.79*stretching,(.16+.84*doze)*nap,eye.closure||0,squint,
          f.state.scene?.kind==='sidelying'?smooth(.60,.96,sideRoll):0),0,1);
        // Retain the curved lash over black fur through every eye closure.
        lids[i].material.opacity=smooth(.76,.967,closed);
        faceMorph(lids[i],'Doze',nap);
        lids[i].material.color.copy(lashSamples[i].ink).lerp(lashSamples[i].sleep,nap);
        lids[i].visible=lids[i].material.opacity>.002;
        eyes[i].visible=irises[i].visible=closed<.98;
        const radius=eye.round ? .068 : eye.softEye ? .071 : .044;
        const dilation=(eye.pupil.scale.x/radius-1+.14*gather*hunt+(motion?0:.24*Math.abs(swipe)))*(1-closed);
        let glanceX=mix(f.gaze[0]+.56*peek-(motion?.41:.52)*swipe,-.73,checkMouse);
        let glanceY=mix(f.gaze[1]-.22*ask-(motion?.21:.46)*swatDip,.82,checkMouse);
        glanceY=mix(glanceY,-.86,f.link.lookUp);
        if(target){
          // The eyes acquire the toy first and recenter as the head turns.
          const follow=Math.min(1,2*tracking);
          glanceX=mix(glanceX,.22+.23*pan+.55*(pan-toyYaw),follow);
          glanceY=mix(glanceY,.96*drop+.25*(drop-expressionPitch),follow);
        }
        const x=mix(glanceX,-.15*focus,attentionDown)*(1-closed);
        const y=-mix(glanceY,.86-.32*dip,attentionDown)*(1-closed);
        // Preserve a strip of iris under each eyelid as size, diagonal
        // gaze and dilation blend. The sum stays inside the scaled aperture.
        const need=Math.abs(x)+Math.abs(y)+Math.abs(dilation);
        const fit=rig.userData.breedPalette ? Math.min(1,.96*(shape?.eyes??1)*(1-closed)**2/Math.max(.0001,need)) : 1;
        // Ease out the size delta as the closed lids take over.
        const size=((shape?.eyes??1)-1)/.3*(1-closed);
        if(id==='siamese'){
          // The rim sinks most of the way through its arc before full size.
          faceMorph(eyes[i],'Temple',Math.max(-.5*size,2.75*size));
          faceMorph(irises[i],'Temple',Math.abs(size));
        }
        for(const layer of [eyes[i],irises[i]]){
          profileMorph(layer,'EyeSize',size);
          faceMorph(layer,'Blink',closed);
          faceMorph(layer,'LookLeft',-x*fit);faceMorph(layer,'LookRight',x*fit);
          faceMorph(layer,'LookUp',y*fit);faceMorph(layer,'LookDown',-y*fit);
          faceMorph(layer,'Dilate',dilation*fit);faceMorph(layer,'Constrict',-dilation*fit);
        }
      }
      // Interrupted licks and hisses need a few frames to close the jaw.
      // The meal has its own tongue contact clock, so leave that intact.
      const trill=.31*(1-smooth(0,.15,Math.abs(speaking-.24)))+.21*(1-smooth(0,.13,Math.abs(speaking-.56)));
      // The invitation follows the key landing. Close on the last part
      // of the little questioning tilt, well before the bubble disappears.
      const mew=routine?.kind==='nudge' && routine.said ?
        .40*smooth(.78,.936,replyAge)*(1-smooth(.958,1.22,replyAge)) : 0;
      const lipLick=!motion && !wash && !meal && !turnYawn ?
        free*smooth(.667,.761,breath)*(1-smooth(.78,.849,breath)) : 0;
      const jawGoal=Math.max(f.open,wash?.53*lick:.45*f.lick,trill*greeting,mew,.165*lipLick,.32*f.link.smile);
      if(!initialized)mouthCue=jawGoal;
      if(advance)mouthCue=Math.max(jawGoal,mouthCue-5.8*f.dt);
      const opening=Math.max(mouthCue,contact*(licking?.29:.46));
      faceMorph(jaw,'Open',opening);
      faceMorph(skull,'Open',opening);
      if(!motion){
        const gape=Math.max(yawn,turnYawn);
        if(!initialized)yawnCue=gape;
        if(advance)yawnCue=Math.max(gape,yawnCue-5.8*f.dt);
        const wide=Math.min(yawnCue,opening);
        faceMorph(jaw,'Yawn',wide);
        faceMorph(skull,'Yawn',wide);
        faceMorph(jaw,'LipArc',4*wide*(1-wide));
        // Follow the prey with the whisker pads before shifting weight.
        // Let the far fan relax slightly during a turn. The roots stay
        // planted on the muzzle while the shafts swing forward.
        const look=Math.max(hunt,.78*swatDip,.59*cupWatch,.55*(f.curious||0)*quiet);
        const side=clamp(toyYaw+swipe-cupWatch,-1,1);
        const fan=free*(1-wash)*(1-shield)*(.78+.22*pounce)*look;
        faceMorph(feelers[0],'Focus',Math.max(.53*wide,fan*(1-.24*side)));
        faceMorph(feelers[1],'Focus',Math.max(.53*wide,fan*(1+.24*side)));
      }
      updateMeal(f);
      lapPaw(limbs[1].washPhase,lick,opening);
      if(lipLick>.04 && !tongue.visible)lickNose(breath,lipLick);
      if(curl){
        // Keep the cheek on the wrist as the whole curl turns on the desk.
        matrix.makeRotationY(curlYaw);
        p2.copy(rollPivot).applyMatrix4(matrix);
        matrix.setPosition(p1.subVectors(rollPivot,p2));
        matrix.multiply(body.matrixWorld).multiply(root.matrix);
        root.matrix.copy(inverse.copy(body.matrixWorld).invert()).multiply(matrix);
        root.matrixWorldNeedsUpdate=true;
        root.updateWorldMatrix(false,true);
      }
      if(!motion){
        const awake=(.226+.064*interest+.012*glance)*(1-boardRest)+.073*boardRest;
        supportCheek(f,nap,pillow,awake,advance);
      }
      motion?.finish?.(f,{lie,pillow,wash,wipe,lick,yawn,advance,stretching,shield,opening,mealBeat,tongue});
      wear(lie,frontRest,boardRest,pillow,advance?f.dt:0,rise);
      deskShade.update();
      initialized=true;
    }

    function bounds(){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      root.updateWorldMatrix(true,true);
      for(const mesh of surfaces)if(mesh.visible){
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          // A dormant preview may not have run the WebGL matrix update.
          // Read the same morphed world-space surface used for contacts.
          if(mesh.isSkinnedMesh)posedPoint.call(mesh,i,p1);
          else p1.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
          p1.project(K.camera);
          const x=(1+p1.x)*innerWidth*.5,y=(1-p1.y)*innerHeight*.5;
          left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
      }
      return {left,right,top,bottom};
    }
    // The forehead marker follows the upper silhouette. The spaniel's long
    // ears drape to the floor, so only their roots contribute to head size.
    const headSamples = [];
    for(const bone of [head,...earBones]){
      const mesh = surfaces.find(part=>part.name===bone.name+' Mesh');
      const positions=mesh.geometry.attributes.position;
      const supports=new Set();
      for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
        if(!x && !y && !z)continue;
        let best=-Infinity,index=0;
        for(let i=0;i<positions.count;i++){
          if(motion && bone!==head && positions.getY(i)<1.56)continue;
          const dot=x*positions.getX(i)+y*positions.getY(i)+z*positions.getZ(i);
          if(dot>best){best=dot;index=i;}
        }
        if(best>-Infinity)supports.add(index);
      }
      for(const i of supports)headSamples.push({mesh,i});
    }
    function angerScreenBounds(){
      // Overlay placement precedes the render. Read the current ears even
      // when several animation steps fall between two displayed frames.
      const aim=crown.getWorldPosition(p1).project(K.camera).x;
      for(const ear of earBones)ear.updateWorldMatrix(false,true);
      let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity,forehead=-Infinity;
      for(const {mesh,i} of headSamples){
        posedPoint.call(mesh,i,p1).project(K.camera);
        left=Math.min(left,p1.x);right=Math.max(right,p1.x);
        top=Math.max(top,p1.y);bottom=Math.min(bottom,p1.y);
        // A speech pointer can sit between upright ears. During a turn
        // an ear can cross the crown, so include any lock in its path.
        const overhang=mesh===skull?0:Math.max(0,Math.abs(p1.x-aim)-.10);
        forehead=Math.max(forehead,p1.y-overhang);
      }
      eyePin.getWorldPosition(p1).applyMatrix4(K.camera.matrixWorldInverse);
      return {left,right,top,bottom,forehead,depth:-p1.z};
    }
    function speechTailRoom(inset,aspect){
      // Largest caption that fits in the top left as the tail comes
      // around. Keep the plate above the sample, or clear its corner
      // on the diagonal to allow for the fur between sampled points.
      let height=Infinity;
      tail[0].updateWorldMatrix(true,true);
      for(const i of plume){
        posedPoint.call(tailCoat,i,p1).project(K.camera);
        const x=(1+p1.x)*innerWidth*.5-inset,y=(1-p1.y)*innerHeight*.5-inset;
        height=Math.min(height,Math.max(y,(x+y)/(1+aspect)));
      }
      return height;
    }
    function resetMotion(){
      character?.reset();
      motion?.reset?.();
      chestDown=true;mealShift=dip=stretching=anticipate=focus=0;mealScene=null;
      toyYaw=pounce=tracking=yaw=lead=sideRoll=hindStance=mouseSupport=mouseLook=cupLook=bodyLean=bodyForward=0;
      swatLook=swatDip=0;
      initialized=false;pillowHeight=pawCover=0;
      lastFrame=previousGesture=tailAct=null;
      tailReleased=null;
      outgoing.clear();
      for(const limb of limbs)Object.assign(limb,limbRest);
    }
    function setTurn(angle,headLead){
      if(Math.abs(angle-2*Math.PI)<.00001)angle=0;
      if(yaw===angle&&lead===headLead)return false;
      yaw=angle;lead=headLead;
      return true;
    }
    return {
      fitPhones(group){
        const h=head.scale.x,ears=clamp(look?.figureShape?.ears??1,.75,1.5);
        placed(group,eyePin,mountOffset.set(0,-.092,-.218).multiplyScalar(h),neutral,h);
        const headset=group.userData;
        if(headset.coat===id && headset.ears===ears)return;
        // Sample the rounded cushion's contact patch, not the outermost
        // cheek tufts. Work in the headset's frame so a nod cannot alter the fit.
        group.updateWorldMatrix(true,false);
        inverse.copy(group.matrixWorld).invert();
        let width=0,height=0;
        for(let i=0;i<skull.geometry.attributes.position.count;i++){
          posedPoint.call(skull,i,p1).applyMatrix4(inverse);
          height=Math.max(height,p1.y);
          width=Math.max(width,Math.abs(p1.x)-2.2*((p1.y-.062)**2+(p1.z+.052)**2));
        }
        headset.fit(id,width+.052,height+.027,ears);
      },
      get dish(){return dish;},
      resetMotion,root,surfaces,attachmentAnchors,eyewearMount,fitHeadwear,gestureDuration:name=>gestures.get(name)?.duration,attach(){
        neck.add(neckWear);
        collar.traverse(part=>part.layers.disable(0));
        body.add(root);root.matrixAutoUpdate=false;root.matrix.makeTranslation(seat.x,seat.y,seat.z);initialized=false;},
      detach(){
        for(const p of K.keyboard.shadePaws)p.set(0,12,0);
        if(neckWear.parent){
          neck.remove(neckWear);
          wrap?.dispose();wrap=null;
          collar.traverse(part=>part.layers.enable(0));
        }
        root.parent?.remove(root);
        for(const {node,p,q,s} of hatHomes){node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s);}
        collar.position.copy(collarHome.p);collar.quaternion.copy(collarHome.q);collar.scale.copy(collarHome.s);
        resetMotion();
      },
      colors(state,pigments){
        look=state;recolorCoat(look,pigments);
        const shape=look?.figureShape,plush=look?.plush||0;
        for(const mesh of restingCoat)profileMorph(mesh,'Girth',((shape?.girth??1)-1)/.18+plush*.22);
        profileMorph(tailCoat,'Plume',((shape?.tail??1)-1)/.5+plush*.42);
        for(let i=0;i<2;i++)irises[i].material.color.copy(look?.retint?.[i]?look.eyes[i]:illustratedEyes[i]);
      },
      animate(frame){
        if(frame.turn)setTurn(frame.turn.yaw,frame.turn.lead);
        lastFrame=frame;
        pose(frame,true);
      },
      // Direct camera reviews and interrupted turns can also re-pose a frozen frame.
      turnFrame(angle,headLead){
        if(!setTurn(angle,headLead))return;
        if(lastFrame)pose(lastFrame,false);
        if(K.shopItems?.outfitAnchor.children.length)this.fitGarment(K.shopItems.outfitAnchor);
      },
      outerKeyLoad(key,side){const leg=limbs[side==='L'?0:1];return smooth(.50,1.20,Math.abs(K.keyboard.keyTop(key,p1).x-leg.home.x));},
      fitGarment(group){
        const item=group.children[0];
        if(!item)return false;
        if(item.name==='shop-postalBrooch'){
          clothing().brooch(group,dressing,collarRest,pendantSwing,lastFrame?.t??0);
          return true;
        }
        // As the ribs turn down, carry the bib mount under the chin.
        mountOffset.set(0,-.21+.13*dressing,.05+.12*settled);
        placed(group,bib,mountOffset,neutral,1);
        if(!garments.has(item)){
          const cloth=item.name==='shop-sweater' || item.name==='shop-raincoat'
            ? K.createFullOutfit(req,rig.userData.coatTiles,item,motion,surfaces)
            : K.createFittedCloth(torso,item.name==='shop-sailor',item);
          item.children[0].visible=false;
          item.add(cloth.mesh);
          garments.set(item,cloth);
        }
        garments.get(item).step(lastFrame?.t??0,dressing);
        return true;
      },
      foldingPaw(side){
        const leg=limbs[side==='L'?0:1];
        // At low frame rates the next pose can already clear the muzzle.
        // Let the last part of a wash return become the downstroke.
        if(!motion && leg.mode==='fold' && leg.washPole &&
           leg.age+lastFrame.dt>=.86*leg.foldSpan)return false;
        return initialized && (leg.mode==='wash'||leg.mode==='raise'||leg.mode==='fold') &&
          leg.last.y-leg.home.y>.18;
      },
      playPad(side,out){return position(limbs[side==='L'?0:1].toe,out);},
      fitFlag,
      seatedPad(side,out){homePad(limbs[side==='L'?0:1],out);return true;},
      mouthPosition:out=>position(mouth,out),eyeCenter:out=>position(eyePin,out),
      groomContact(out){
        const act=lastFrame?.state.act;
        return washContact(out,act?.kind==='groom'?(lastFrame.t-act.t0)/act.dur:0);
      },
      speechAnchor:out=>position(crown,out),speechTailRoom,tailImpact:out=>position(tailTip,out),
      angerScreenBounds,get rolling(){return sideRoll;},
      screenBounds:bounds,
      hitRegion(hit){
        // The iris sits in front of the eye and can be the nearest ray hit.
        return /head|face|eye|iris|mouth|muzzle|nose|ear|whisk/i.test(hit.object.name)?'pet':'drag';
      },
      dispose(){
        motion?.dispose?.();
        for(const [item,cloth] of garments){
          cloth.dispose();item.children[0].visible=true;
        }
        garments.clear();
        for(const lid of lids){lid.geometry.dispose();lid.material.dispose();}
        tongue.geometry.dispose();tongue.material.dispose();
        if(dish){K.scene.remove(dish);meal.dispose();}
        fullStrap.geometry.dispose();collarInk.dispose();pendantInk.forEach(m=>m.dispose());
        this.detach();
        deskShade.dispose();
        disposeOutline();
        for(const mat of new Set(surfaces.flatMap(m=>[].concat(m.material))))mat.dispose();
        for(const geo of new Set(surfaces.map(m=>m.geometry)))geo.dispose();
        for(const tex of textures)tex.dispose();
        for(const sk of new Set(surfaces.map(m=>m.skeleton).filter(Boolean)))sk.dispose();
      }
    };
  }

  K.createPetFigure=(body,hats,collar,onVisible)=>{
    const deskZ=K.keyboard.group.position.z, originalNear=K.camera.near, cupX=K.cup.home.x;
    function setCupHome(x){
      const cup=K.cup;
      if(cup.group.position.x===cup.home.x)cup.group.position.x=x;
      cup.home.x=x;
    }
    function restoreDesk(){
      setCupHome(cupX);
      K.keyboard.group.position.z=deskZ;
      K.camera.near=originalNear;
      K.camera.updateProjectionMatrix();
    }
    let active='',wanted='',disposed=false,figure=null,load=null,request=null,look=null,error=null;
    let pigments=null;
    function configureDesk(){
      // The working foreleg crosses the back-left desk corner during a grip.
      // Seat the cup just inside that reach, behind the keyboard's left edge.
      setCupHome(cupX+.19);
      K.keyboard.group.position.z=deskZ-.36;
      // A desk-scale near plane resolves the small separation between the
      // eyelid, iris and socket, including in 16-bit depth capture buffers.
      const deskDistance=K.camera.position.distanceTo(K.keyboard.group.getWorldPosition(V()));
      K.camera.near=Math.max(originalNear,Math.min(1.2,deskDistance*.08));
      K.camera.updateProjectionMatrix();
    }
    function clear(){
      if(!figure)return;
      onVisible(null);
      figure.dispose();
      figure=null;active='';pigments=null;
      // Three r128 keeps the last render list until another rendered frame.
      K.renderer.renderLists?.dispose();
    }
    function select(id,state){
      if(disposed)return;
      if(!Object.hasOwn(CatProfiles.names,id))id='inkpaw';
      look=state;
      const repaint=figure && active===id;
      const needsMask=()=>K.catCoatArt.profiles[id] && K.profilePalette(look.profileCoat);
      // Keep one request for repeated selections, except when an editor
      // preview is undone before its optional pigment layer has arrived.
      if(id===wanted && load && (!repaint || needsMask()))return;
      wanted=id;error=null;
      request?.abort();
      request=null;load=null;
      const painting=repaint && needsMask();
      if(repaint && !painting)pigments=null;
      if(repaint && (pigments || !painting)){
        figure.colors(look,pigments);
        onVisible(figure.attachmentAnchors);
        return;
      }
      const job=request=new AbortController();
      load=(async()=>{
        let scene=repaint?null:await loadFigure(id,job.signal);
        try{
          if(job.signal.aborted || disposed)return;
          // Read the edit layer only when a native pigment changes. The
          // selected pet owns it, so a normal wardrobe visit allocates none.
          const mask=needsMask()?await loadPigments(id,job.signal):null;
          if(job.signal.aborted || disposed)return;
          if(!repaint){
            // GLTFLoader can finish a scene even if its embedded PNG
            // failed to decode. Keep the visible pet until the new face
            // has a usable atlas, including when changing species.
            const face=id==='deepseekChan'?'Face':'Head';
            let painted=false;
            scene.traverse(part=>{
              if(part.isMesh && (part.userData.name||part.name)===face && part.material.map?.image?.width)painted=true;
            });
            if(!painted)throw new Error('Missing face texture for '+id);
            clear();
            configureDesk();
            figure=id==='deepseekChan'?K.buildBlueFigure(scene,body,hats,collar)
              :buildFigure(scene,body,hats,collar,id);
            scene=null;
            figure.attach();
          }
          pigments=mask && needsMask() ? mask : null;
          figure.colors(look,pigments);
          active=id;
          onVisible(figure.attachmentAnchors);
        }catch(reason){
          if(!scene && !repaint && figure)clear();
          throw reason;
        }finally{
          if(scene)disposeScene(scene);
        }
        window.dispatchEvent(new Event('inkpaw-desk-art'));
      })().catch(reason=>{
        if(job.signal.aborted || disposed)return;
        error=reason;
        console.error('加载桌宠模型失败',id,reason);
        if(!figure)restoreDesk();
      }).finally(()=>{
        if(request===job){request=null;load=null;}
      });
    }
    // The view owns ornaments and desk objects independently of its
    // current GLB. Release those only when the whole preview retires.
    const finalizers=new Set();
    const api={select,
      get disposed(){return disposed;},
      onDispose(fn){if(disposed)fn();else finalizers.add(fn);},
      dispose(){
        if(disposed)return;
        disposed=true;request?.abort();request=null;load=null;
        clear();restoreDesk();
        for(const release of finalizers)release();
        finalizers.clear();
        look=pigments=error=null;
        K.renderer.renderLists?.dispose();
      },
      get mesh(){return figure?.root;},
      get id(){return active || wanted;},
      get fullFigure(){return !!(figure||load);},
      get pending(){return load;},
      get error(){return error;},
      get hasFloorPose(){return !!(figure||load);},
      get hasSidePose(){return !!(figure||load);},
      prepareRest(){return load;},
      prepareSide(){return load;},
      get rolling(){return figure?.rolling || 0;},
      get waterVisible(){return !!figure?.dish?.visible && figure.dish.userData.kind==='water';},
      get hitMeshes(){return figure?.surfaces || [];},
      get eyewearMount(){return figure?.eyewearMount;},
      get attachmentAnchors(){return figure?.attachmentAnchors;}
    };
    for(const name of ['animate','outerKeyLoad','fitGarment','foldingPaw','playPad','fitFlag','mouthPosition','restPaw',
      'turnFrame','eyeCenter','groomContact','tailImpact','speechAnchor','speechTailRoom','angerLandmarks','screenBounds','hitRegion',
      'fitPhones','resetMotion','fitHeadwear','gestureDuration','angerScreenBounds','seatedPad'])
      api[name]=(...args)=>figure?.[name]?.(...args);
    return api;
  };
})();
