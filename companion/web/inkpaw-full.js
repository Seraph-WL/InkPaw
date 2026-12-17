// Full-volume Blender character, shared by the panel, wardrobe preview and capture views.
'use strict';
(() => {
  const {V,clamp,smooth,mix} = K;
  const Q = () => new THREE.Quaternion();
  const m4 = () => new THREE.Matrix4();
  const upright = V(0,1,0);
  async function loadFigure() {
    const url = window.inkPawModelURL || 'pet-art/inkpaw-full.glb';
    const bytes = await new Promise((resolve,reject)=>{
      // Read the binary directly. Chromium's isolated file fixtures use local XHR.
      const request = new XMLHttpRequest();
      request.open('GET', url);
      request.responseType = 'arraybuffer';
      request.onload = ()=>request.response?.byteLength && (request.status === 0 || request.status === 200)
        ? resolve(request.response) : reject(new Error('InkPaw GLB status '+request.status));
      request.onerror = ()=>reject(new Error('Could not read '+url));
      request.send();
    });
    const loader = new THREE.GLTFLoader();
    // The atlas is an embedded PNG. Image elements can read its local blob under
    // the panel's img-src policy, including on WebKit versions without ImageBitmap.
    loader.register(parser => {
      parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
      return {name:'InkPawEmbeddedAtlas'};
    });
    return new Promise((resolve,reject)=>loader.parse(bytes,'',gltf=>resolve(gltf.scene),reject));
  }

  function buildFigure(scene,body,hats,collar) {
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
    const disposeOutline=K.figureOutline(rig,surfaces);
    const gestures=new Map(Object.entries(rig.userData.inkpawActions||{}).map(([name,clip])=>[
      name,{duration:clip.duration,tracks:Object.entries(clip.tracks).map(([joint,track])=>({
        bone:req(joint),axis:V().fromArray(track.axis),angle:track.angle,beats:track.beats
      }))}
    ]));
    const gestureStart=Q(),gestureEnd=Q(),gestureRotation=Q(),gestureScale=V();
    let previousGesture=null;
    const outgoing=new Map();
    function beginGestureFrame(f){
      const act=f.state.act;
      const clip=gestures.get(act?.kind);
      if(!clip || f.paws.L.down || f.paws.R.down || f.state.mouseDown || f.lie>=.03){
        previousGesture=null;outgoing.clear();return null;
      }
      if(act!==previousGesture && previousGesture){
        // Capture the displayed pose before resetting the rig. A second switch
        // during this fade includes the joints still returning from the first.
        for(const {bone} of gestures.get(previousGesture.kind).tracks){
          if(!outgoing.has(bone))outgoing.set(bone,{position:V(),rotation:Q()});
        }
        for(const [bone,from] of outgoing){
          if(bone.matrixAutoUpdate)bone.updateMatrix();
          bone.matrix.decompose(from.position,from.rotation,gestureScale);
        }
      }
      previousGesture=act;
      return clip;
    }
    function applyGesture(clip,act,t){
      const age=t-act.t0;
      const weight=smooth(0,.15,age)*smooth(0,.15,clip.duration-age);
      for(const {bone,axis,angle,beats} of clip.tracks){
        let i=0;
        while(i+4<beats.length && age>beats[i+2])i+=2;
        const u=smooth(beats[i],beats[i+2],age);
        gestureStart.setFromAxisAngle(axis,angle*beats[i+1]);
        gestureEnd.setFromAxisAngle(axis,angle*beats[i+3]);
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
      }
      // Rotating both elbow and shoulder moves the raised paw fastest
      // early in the return. Ease into that long arc before settling.
      const phase=clamp(age/.20,0,1);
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
    const tail=Array.from({length:5},(_,i)=>req('Tail.0'+(i+1))),tailTip=req('TailContact');
    const limbRest={keyLoad:0,padYaw:0,padPitch:0,brace:0,key:null,strikeTime:-Infinity,
      mode:'home',age:0,quietReturn:false,toy:false,cover:0,shielding:0,wash:0,washPhase:0};
    const limbs=['R','L'].map((side,i)=>{
      const upper=req('ForeUpper.'+side),lower=req('ForeLower.'+side),paw=req('ForePaw.'+side),toe=req('ToeContact.'+side);
      const sole=toe.getWorldPosition(V()),p=original.get(paw).at;
      return {side:i?'R':'L',sign:i?1:-1,scapula:req('Scapula.'+side),fold:req('ElbowFold.'+side),upper,lower,paw,toe,bind:sole,offset:sole.clone().sub(p),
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
    const zero=V(),p1=V(),p2=V(),p3=V(),dir=V(),pole=V(),elbow=V(),wrist=V(),shoulder=V();
    const qa=Q(),qb=Q(),angles=new THREE.Euler(),matrix=m4(),inverse=m4(),rotation=Q(),scale=V(1,1,1);
    const bindC=V().lerpVectors(limbs[0].bind,limbs[1].bind,.5);
    // Pose-space correction for the seated coat. The back and the two
    // thighs share vertices along the flank, so use a single continuous
    // displacement in the rig's bind space. Fade out into the shoulders
    // and belly. Build it once and let the GPU blend it like an eyelid.
    const restingCoat=surfaces.filter(m=>/^(Torso|Tail|Haunch\.[LR]|Foreleg\.[LR])$/.test(m.name));
    const dorsal=V(0,.55,-.835).normalize();
    const alongBack=V(0,.835,.55).normalize();
    for(const mesh of restingCoat){
      const g=mesh.geometry, pos=g.attributes.position;
      const tailRoot=mesh.name==='Tail' ? mesh.skeleton.bones.indexOf(pelvis) : -1;
      const localUp=dorsal.clone().transformDirection(inverse.copy(mesh.matrixWorld).invert());
      const forwardAxis=alongBack.clone().transformDirection(inverse);
      const foreleg=mesh.name.startsWith('Foreleg.'),right=mesh.name==='Foreleg.R';
      const offset=new THREE.Float32BufferAttribute(new Float32Array(pos.count*3),3);
      for(let i=0;i<pos.count;i++){
        p1.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).sub(original.get(pelvis).at);
        const height=p1.dot(dorsal), forward=.835*p1.y+.55*p1.z;
        // Only the root follows the coat. The free tail is already lowered by its bones.
        let follow=1;
        if(tailRoot>=0){
          const {skinIndex,skinWeight}=g.attributes;
          follow=0;
          for(let j=4*i;j<4*i+4;j++)if(skinIndex.array[j]===tailRoot)follow+=skinWeight.array[j];
        }
        const amount=.314*follow*smooth(-.35,.50,height)*(1-smooth(.6,1.4,forward));
        p2.copy(localUp).multiplyScalar(-amount);
        // Draw the tucked haunches under the spine without breaking the
        // shared seam. Leave the loose end of the tail free to curl.
        const y=pos.getY(i);
        if(!foreleg || y>.66){
          const coat=foreleg ? smooth(.66,.84,y) : follow;
          const rear=1-smooth(-.55,.55,forward);
          p2.addScaledVector(forwardAxis,.155*rear*coat);
          const flank=smooth(.13,.33,Math.abs(p1.x))*(1-smooth(.54,1.02,forward));
          p2.x+=.076*flank*Math.sign(p1.x)*coat;
          const waist=smooth(-.30,.18,height)*(1-smooth(.19,.36,height))*(1-smooth(.27,.72,forward));
          p2.addScaledVector(localUp,-.012*waist*coat);
          p2.addScaledVector(localUp,-.035*flank*coat);
          const bib=smooth(.24,.47,pos.getZ(i))*smooth(.98,1.25,y)*(1-smooth(1.34,1.65,y));
          p2.y-=.14*bib;
          p2.z+=.016*bib;
          const rump=(1-smooth(-.23,.26,forward))*smooth(-.18,.22,height);
          p2.addScaledVector(forwardAxis,.05*rump*coat);
          const arch=smooth(-.39,.09,forward)*(1-smooth(.55,1.08,forward));
          p2.addScaledVector(localUp,.151*smooth(.06,.43,height)*arch*coat);
        }else{
          // The bent forearm rolls onto its side. Compress the soft fur
          // on top of the wrist where the cheek rests, keeping the sole flat.
          const x=pos.getX(i),z=pos.getZ(i);
          const palm=1-smooth(.13,.30,y);
          const wrist=smooth(.14,.30,y)*(1-smooth(.45,.66,y));
          // Both wrists turn +X up. Keep a fuller cushion on the right.
          const top=right ? smooth(-.31,-.11,x) : smooth(.10,.31,x);
          p2.x-=(right ? .026 : .053)*wrist*top;
          const cuff=smooth(.075,.192,y)*(1-smooth(.38,.58,y));
          // The fur spreads inwards over the tucked wrist.
          const inside=right ? .23-z : z-.23;
          p2.z+=(right?-1:1)*cuff*(.108*smooth(0,.075,inside)-.028*smooth(0,.085,-inside));
          p2.y+=palm*(.033-.053*smooth(.24,.54,z));
          p2.x+=(x-(right?-.195:.164))*.18*palm*smooth(-.005,.083,right?-.195-x:x-.164);
        }
        offset.setXYZ(i,p2.x,p2.y,p2.z);
      }
      offset.name='Settle';
      g.morphAttributes.position ||= [];
      g.morphAttributes.position.push(offset);
      g.morphTargetsRelative=true;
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
      mesh.updateMorphTargets();
      mesh.material=mesh.material.clone();
      mesh.material.morphTargets=true;
    }
    const torso=req('Torso');
    // Three r128's CPU boneTransform skips shape keys. Both the garment
    // solver and the projected bounds need the same surface as the GPU.
    // Limit the adapter to this rig's torso and keep the stock seated path.
    const skinTorso=torso.boneTransform.bind(torso);
    const bent=V(),displacement=V(),boneMatrix=m4();
    torso.boneTransform=function(i,out){
      const weights=this.morphTargetInfluences;
      const {attributes,morphAttributes}=this.geometry;
      let moved=false;
      for(let k=0;k<weights.length;k++){
        if(!weights[k])continue;
        if(!moved)bent.fromBufferAttribute(attributes.position,i);
        moved=true;
        bent.addScaledVector(displacement.fromBufferAttribute(morphAttributes.position[k],i),weights[k]);
      }
      if(!moved)return skinTorso(i,out);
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
      return out.applyMatrix4(this.bindMatrixInverse);
    };
    const restTwist=[[spine,.095],[chest,.175]];
    const tailCurl=[-.57,-.015,-.03,.17,.06];
    const seat=V(.23-bindC.x,.022-bindC.y,.18-bindC.z);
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
    // Fit the red/blue/etc. strap to the full neck circumference. The sculpt's
    // open front band and its other outfits keep their own geometry and mounts.
    const [strap, bell] = collar.children;
    const neckWear = new THREE.Group();
    neckWear.name = 'InkPaw neckwear';
    neckWear.quaternion.copy(original.get(neck).world).invert();
    // Match the sculpted neckline at the sternum and nape in bind space.
    const strapDepth=-.078,strapRadius=.38;
    const loop = new THREE.CatmullRomCurve3(Array.from({length:40}, (_,i)=>{
      const a = i/40 * Math.PI*2;
      return V(.467*Math.sin(a),-.05-.027*Math.cos(a),strapDepth+strapRadius*Math.cos(a));
    }),true);
    const fullStrap = new THREE.Mesh(new THREE.TubeGeometry(loop,64,.023,10,true),strap.material);
    const fullBell = bell.clone();
    fullBell.visible=true;
    neckWear.add(fullStrap,fullBell);
    const dozeInk=new THREE.Color(0x806261);
    const earBones=['R','L'].map(s=>req('Ear.'+s));
    const eyes=['R','L'].map(s=>req('Eye.'+s)), jaw=req('Mouth'), skull=req('Head Mesh');
    // Apply blush in bind coordinates so it follows the cheeks through every pose.
    // The depth gate keeps the same marks from appearing on the back of the head.
    const cheekStrength={value:0};
    skull.material=skull.material.clone();
    skull.material.onBeforeCompile=shader=>{
      shader.uniforms.cheekStrength=cheekStrength;
      shader.vertexShader='varying vec3 cheekPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\ncheekPosition=position;');
      shader.fragmentShader='varying vec3 cheekPosition;\nuniform float cheekStrength;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
          vec2 cheek=(vec2(abs(cheekPosition.x-.01),cheekPosition.y)-vec2(.27,1.78))/vec2(.113,.053);
          float pigment=(1.-smoothstep(.42,1.,length(cheek)))*smoothstep(.08,.22,cheekPosition.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.51,.53),pigment*cheekStrength);`);
    };
    const irises=['R','L'].map(s=>req('Iris.'+s));
    irises[1].material=irises[1].material.clone();
    // The closed-eye keys collapse the irises to subpixel curves. Trace the
    // folded lids on the same head surface so they remain legible on black fur.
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
    // The forelegs share the coat atlas. Weight the tint by the paw bone so
    // changing gloves preserves the ink and leaves the upper legs untouched.
    let gloveMeshes,gloveColor;
    function recolorPaws(color){
      if(color===gloveColor)return;
      gloveColor=color;
      gloveMeshes ??= surfaces.filter(m=>/^(Foreleg|HindPaw)\./.test(m.name)).map(mesh=>{
        const geo=mesh.geometry, count=geo.attributes.position.count;
        const weights=new Float32Array(count),indices=new THREE.Vector4(),values=new THREE.Vector4();
        if(mesh.name.startsWith('HindPaw'))weights.fill(1);
        else{
          const bone=mesh.skeleton.bones.indexOf(req('ForePaw.'+mesh.name.slice(-1)));
          for(let i=0;i<count;i++){
            indices.fromBufferAttribute(geo.attributes.skinIndex,i);
            values.fromBufferAttribute(geo.attributes.skinWeight,i);
            for(let j=0;j<4;j++)if(indices.getComponent(j)===bone)weights[i]+=values.getComponent(j);
            // Skin weights extend up the forearm to flex the carpus. End
            // the glove at the wrist instead of tinting that whole span.
            weights[i]=smooth(.40,.96,weights[i]);
          }
        }
        const colors=new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
        geo.setAttribute('color',colors);
        mesh.material=mesh.material.clone();mesh.material.vertexColors=true;
        return {colors,weights};
      });
      const tint=new THREE.Color(color || 0xffffff);
      for(const {weights,colors} of gloveMeshes){
        for(let i=0;i<weights.length;i++){
          const w=weights[i];
          colors.setXYZ(i,1+w*(tint.r-1),1+w*(tint.g-1),1+w*(tint.b-1));
        }
        colors.needsUpdate=true;
      }
    }

    // Repaint only surfaces covered in fur. Eyelids, pupils, and mouth use
    // other tiles of the same atlas and retain the illustrator's ink.
    const coatSurfaces=surfaces.filter(m=>/^(Torso|Tail|Head Mesh|Ear\.[LR] Mesh|Foreleg\.[LR]|Haunch\.[LR]|HindPaw\.[LR]( Mesh)?)$/.test(m.name));
    const atlas=skull.material.map;
    let tintTexture,tintColor;
    function recolorCoat(state){
      const color=state?.fur!==state?.baseFur?state?.fur:null;
      if(color===tintColor)return;
      tintColor=color;
      if(!color && !tintTexture)return;
      if(color && !tintTexture){
        const shared=surfaces.filter(m=>!coatSurfaces.includes(m)).map(m=>m.material);
        const copies=new Map();
        for(const m of coatSurfaces)if(shared.includes(m.material)){
          if(!copies.has(m.material))copies.set(m.material,m.material.clone());
          m.material=copies.get(m.material);
        }
        tintTexture=atlas.clone();
        tintTexture.image=document.createElement('canvas');
        tintTexture.image.width=atlas.image.width;tintTexture.image.height=atlas.image.height;
        textures.add(tintTexture);
      }
      if(color){
        const g=tintTexture.image.getContext('2d',{willReadFrequently:true});
        g.drawImage(atlas.image,0,0);
        const image=g.getImageData(0,0,atlas.image.width,atlas.image.height),pixels=image.data;
        const rgb=hex=>new THREE.Color(hex).toArray().map(c=>c*255);
        const from=rgb(state.baseFur),to=rgb(color);
        for(let i=0;i<pixels.length;i+=4){
          const d=Math.hypot(pixels[i]-from[0],pixels[i+1]-from[1],pixels[i+2]-from[2]);
          const w=1-smooth(28,79,d);
          for(let j=0;j<3;j++)pixels[i+j]+=w*(to[j]-from[j]);
        }
        g.putImageData(image,0,0);tintTexture.needsUpdate=true;
      }
      for(const m of coatSurfaces)m.material.map=color?tintTexture:atlas;
    }

    // Place the dish once when the cat arrives, then lap or bite over it.
    let dish,meal,mealScene;
    // Keep the contents still while the chin rises between bouts. Sample
    // absolute time so a skipped frame cannot skip a bite or debit twice.
    const bites=[0,.41,.82,1.23,1.64,2.05];
    const licks=[0,.39,1.18,1.57,1.96];
    const sips=[0,.27,.55,1.09,1.37,1.64,1.91,2.19,2.73,3.01,3.28,3.55];
    function updateMeal(f){
      const sc=f.state.scene;
      if(!sc?.floor || sc.readyAt==null || !['drink','snack'].includes(sc.kind)){
        if(dish)dish.visible=false;
        return 0;
      }
      if(!dish){
        dish=new THREE.Group();dish.name='mealProp';K.scene.add(dish);
        meal=K.shopItems.tableware(dish);
      }
      if(mealScene!==sc){
        mealScene=sc;
        mouth.getWorldPosition(dish.position);
        dish.position.x+=.035;
        dish.position.z=Math.min(dish.position.z,K.keyboard.rearLip(dish.position.x,p1).z-.44);
        dish.position.y=K.keyboard.group.position.y+.252;
      }
      const age=f.t-sc.readyAt,strength=smooth(0,.48,age)*(1-smooth(sc.dur-.73,sc.dur,f.t-sc.t0));
      const kind=sc.kind==='drink'?'water':sc.food==='chickenKibble'?'grain':sc.food==='mousse'?'mousse':sc.food==='kibble'?'fishBowl':'fish';
      const lap=kind==='water'||kind==='mousse';
      const times=kind==='water'?sips:lap?licks:bites;
      const elapsed=age-K.shopItems.firstBite;
      const span=lap?.118:.18;
      let contact=0,progress=0;
      for(const peak of times){
        const delta=elapsed-peak;
        contact=Math.max(contact,1-smooth(0,span,Math.abs(delta)));
        progress+=smooth(0,span,delta);
      }
      contact*=strength;
      dish.visible=strength>.02;dish.rotation.z=0;
      mouth.getWorldPosition(p1);dish.worldToLocal(p1);
      meal.serve(kind,age,strength,contact,p1,progress/times.length);
      return contact*(lap?.29:.46);
    }

    const illustratedGold=irises[0].material.color.clone().convertLinearToSRGB();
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
    let dressing=0,tracking=0;
    function fitHeadwear(){
      for(const {node,p,q} of hatHomes)if(node.visible){
        mountOffset.set(p.x,p.y-.40+.24*dressing,p.z);
        placed(node,crown,mountOffset,q,.90);
      }
    }
    function wear(lie,frontRest,boardRest,pillow){
      neckWear.quaternion.copy(original.get(neck).world).invert();
      neckWear.position.set(0,0,0);
      if(lie>0){
        const headDelta=head.getWorldQuaternion(qa).multiply(qb.copy(original.get(head).world).invert());
        mouth.getWorldPosition(p1).add(mountOffset.set(.055-.04*frontRest,-.15+.136*frontRest,-.515-.028*frontRest).applyQuaternion(headDelta));
        neckWear.position.copy(neck.worldToLocal(p1)).multiplyScalar(lie);
        // The keycaps raise the forepaws. Slide the strap up the neck
        // with the fold so the breathing cycle clears the near wrist.
        neckWear.position.y+=.014*lie*boardRest;
        neck.getWorldQuaternion(qb).invert().multiply(headDelta);
        neckWear.quaternion.slerp(qb,lie);
        // The strap follows the neck, not the full roll of the cheek.
        neckWear.rotateZ(-.204*frontRest*lie*pillow);
      }
      neckWear.scale.set(1-.21*lie,1,1+.03*lie);
      const angle=.14+(.07-.26*frontRest)*lie;
      fullBell.position.set(.476*Math.sin(angle),-.133+.018*frontRest*lie,strapDepth+.01+.045*frontRest*lie+(strapRadius+.015)*Math.cos(angle));
      fitHeadwear();
      // The sailor collar closes over the existing neck strap and bell.
      neckWear.visible = collar.visible && strap.visible && K.shopItems?.outfitAnchor.children[0]?.name!=='shop-sailor';
      if(collar.visible)placed(collar,band,zero,neutral,.87);
    }
    // World-space segments keep the foreleg rigid even under an animated
    // parent. Only the tail spline uses a longitudinal scale.
    const segmentMatrix=m4(),segmentScale=V(),restDir=V(),newDir=V();
    function placeSegment(bone,start,end,restEnd,stretch=false){
      const rest=original.get(bone);
      restDir.subVectors(restEnd,rest.at);
      newDir.subVectors(end,start);
      segmentScale.set(1,stretch?newDir.length()/restDir.length():1,1);
      // A world-space shortest arc drops the axial twist of a limb when
      // the pelvis turns away. Swing from the body's rotated bind axis so
      // that the coat follows the body even on the far side of a turn.
      if(!stretch)restDir.applyQuaternion(rotation);
      qa.setFromUnitVectors(restDir.normalize(),newDir.normalize());
      if(!stretch)qa.multiply(rotation);
      qa.multiply(rest.world);
      segmentMatrix.compose(start,qa,segmentScale);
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
    const scapulaTravel=leg=>leg.mode==='mouse' && limbs[1].mode==='key'?.33:.23;
    // Long reaches along camera depth need the chest and shoulder behind the
    // wrist before an elbow swivel alone can preserve its visible span.
    const forelegDepth=.53;
    // A paw bearing weight on the mouse needs a bent elbow, even while
    // the other paw types. Let the torso and scapula cover the extra reach.
    function maxSpan(limb){
      const support=limb.mode==='mouse'?.47*smooth(.055,.265,limb.age):
        limb.mode==='key'?.32*smooth(0,.040,limb.age):0;
      // On deep keys the upper arm can follow through instead of pulling
      // the elbow sideways to preserve the projected forearm length.
      const deep=limb.mode==='key'?smooth(.48,.74,limb.goal.z-limb.home.z):0;
      return (.97-mix(.095,.022,deep)*Math.max(limb.keyLoad,support))*(limb.lenA+limb.lenB);
    }
    const carry=V(),flat=V(),offsets=limbs.map(()=>V());
    function fitContacts(f) {
      let leadIn=1;
      const floor=limbs[0].mode==='mouse' && limbs[1].mode==='key'?-.28:-.19;
      carry.set(0,0,0);
      for(const [i,limb] of limbs.entries()){
        limb.upper.getWorldPosition(shoulder);
        const aim=limb.mode==='key'?K.keyboard.keyTop(limb.key,p2):limb.goal;
        p1.copy(limb.offset).applyQuaternion(orientPad(limb.padYaw,limb.padPitch));
        offsets[i].copy(aim).sub(p1).sub(shoulder);
        if(limb.mode!=='fold' && limb.mode!=='gesture' && limb.mode!=='wash' && limb.mode!=='knead')carry.z=Math.max(carry.z,limb.goal.z-p1.z-shoulder.z-forelegDepth-scapulaTravel(limb));
        if(limb.mode==='key' && limbs[1-i].mode==='home')leadIn=Math.min(leadIn,clamp((f.t-limb.strikeTime)/f.paws[limb.side].dur,0,1));
      }
      // Both hands share one torso. Alternating projections find the nearest
      // stance inside both reach envelopes when holding a mouse and a key.
      for(let pass=0;pass<16;pass++){
        let adjusted=false;
        for(const [i,limb] of limbs.entries()){
          if(!['home','mouse','key'].includes(limb.mode))continue;
          dir.copy(offsets[i]).sub(carry);
          const limit=maxSpan(limb)+scapulaTravel(limb)-.005;
          if(dir.lengthSq()<=limit*limit+.000001)continue;
          const drop=Math.max(floor-carry.y,Math.min(0,dir.y*(1-limit/dir.length())));
          carry.y+=drop;
          flat.set(dir.x,0,dir.z);
          const radius=Math.sqrt(Math.max(0,limit*limit-(dir.y-drop)**2));
          if(flat.length()>radius)carry.addScaledVector(flat,1-radius/flat.length());
          adjusted=true;
        }
        if(!adjusted)break;
      }
      if(carry.lengthSq()>0){
        base.addScaledVector(carry,leadIn);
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
    function fitVisibleForearm(limb,radius,settled){
      // The elbow can swivel on a circle without moving either contact or
      // changing either bone. Measure spans in the camera's image plane.
      const restWrist=ray.copy(original.get(limb.paw).at).add(seat);
      const restDepth=-restWrist.applyMatrix4(K.camera.matrixWorldInverse).z;
      const span=.975*limb.lenB/restDepth;
      screenRay(wrist,pWrist);screenRay(shoulder,pShoulder);
      const sx=pWrist.x-pShoulder.x,sy=pWrist.y-pShoulder.y;
      const axisLengthSq=sx*sx+sy*sy+1e-10;
      tangent.crossVectors(dir,pole);
      const gripping=limbs[0].mode==='mouse' && limbs[1].mode==='home';
      let best=Infinity;
      for(const [c,s] of elbowSamples){
        // Keep the elbow on the caudal side during mouse pickup. The
        // other arc can match the same silhouette but flips through the leg.
        if(gripping && c<.3)continue;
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
        const error=Math.max(0,Math.abs(length/span-1)-.007);
        const working=error+5*Math.max(0,error-.005)+(.11+.22*limb.keyLoad)*flare+.045*inward+.009*(1-c);
        const score=mix(working,1-c,settled);
        if(score<best){best=score;elbow.copy(candidate);}
        if(best===0)break;
      }
    }
    // Slide each socket medially in the unloaded pose. Use a fixed offset,
    // independent of the moving wrist, so the chest can lead a mouse pickup.
    const seatedInset=.052;
    const bladeOrigin=V(), restingShoulder=V();
    function solveLeg(limb,goal,yawAngle=0,atDesk=false,tuck=0,unseat=1,frontRest=0,boardNap=0){
      const fold=frontRest*smooth(.3,mealShift<0 ? .97 : .91,tuck);
      const {upper,lower,paw}=limb;
      orientPad(yawAngle,mix(limb.padPitch,mealShift<0?-.65:-1+.465*fold,tuck));
      upper.getWorldPosition(shoulder);
      restingShoulder.copy(shoulder);
      wrist.copy(goal).sub(p1.copy(limb.offset).applyQuaternion(padRotation));
      dir.subVectors(wrist,shoulder);
      let distance=Math.max(.0001,dir.length());dir.divideScalar(distance);
      const a=limb.lenA,b=limb.lenB;
      const max=maxSpan(limb), min=Math.sqrt(a*a+b*b-2*a*b*Math.cos(Math.PI/6));
      const glide=clamp(distance-max,0,scapulaTravel(limb));
      shoulder.addScaledVector(dir,glide);
      let settled=0;
      const supportY=wrist.y+.95*a+.79*b;
      const supportZ=wrist.z+.30*a-.60*b;
      if(atDesk){
        const travel=scapulaTravel(limb)-glide;
        const reach=Math.max(limbs[0].goal.distanceTo(limbs[0].home),
                             limbs[1].goal.distanceTo(limbs[1].home));
        const load=smooth(.06,.40,reach);
        if(K.shopItems.playPose)settled=1-smooth(.0,.21,K.shopItems.playPose.reach);
        else if(limb.mode==='fold')settled=smooth(0,limb.foldSpan,limb.age);
        else if(limb.mode==='wash')settled=1-limb.wash;
        else if(limb.mode==='knead' || limb.mode==='beat' || limb.mode==='home' && limbs[1].mode==='beat')settled=1;
        else if(limb.mode==='raise')settled=1-limb.cover;
        else if(limb.mode==='home' && (limb.quietReturn || limbs.some(leg=>leg.mode==='raise' || leg.mode==='wash' || leg.quietReturn)))settled=1;
        else if(limbs[0].mode==='mouse' && limbs[1].mode==='home'){
          // Keep the supporting elbow close until the mouse paw actually lifts.
          settled=1-smooth(.025,.13,limbs[0].age);
        }else if(limbs.every(leg=>leg.mode==='home')){
          settled=(1-load)*smooth(.25,.45,Math.min(limbs[0].age,limbs[1].age));
        }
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
        if(limb.mode==='home' && other.mode==='mouse'){
          // As the other pad leaves the desk, settle this shoulder back.
          p1.z-=.03*smooth(.03,.13,other.age);
        }
        if(limb.shielding)p1.lerp(p2.set(-limb.sign*.05,.14,.15),limb.shielding);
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
      // The elbow stays behind the case even when the pad lands on a key.
      // Sample the desk plane directly so crossing the lip cannot lift it twice.
      const foldedSupport=fold>0 ? (mealShift<0 ? K.keyboard.surfaceAt(wrist.x,wrist.z-.42)+.11 :
        K.keyboard.group.position.y+.108+boardNap*.135) : 0;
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
        shoulder.addScaledVector(p1.clampLength(0,.37+.65*nap-glide),fold);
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
      if(K.shopItems.playPose && atDesk)pole.x+=limb.sign*.56*K.shopItems.playPose.reach;
      if(freePaw && atDesk){
        pole.set(1,0,0).cross(dir);
        if(limb.mode==='raise')pole.x+=limb.sign*.23*limb.shielding;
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
        const support=mix(underElbow+.11,foldedSupport,fold);
        const height=clamp((support-elbowCenter.y)/(radius*up.y),-1,1);
        const lateral=limb.sign*Math.sqrt(1-height*height);
        pole.lerp(up.multiplyScalar(height).addScaledVector(sideways,lateral),tuck).normalize();
      }
      // As the sternum descends, keep the hinge in the fore-aft plane
      // until the elbow reaches the surface and needs lateral clearance.
      if(tuck>0 && tuck<1 && frontRest>0){
        const sagittal=p1.set(0,-dir.z,dir.y).normalize();
        const clearance=elbowCenter.y+radius*sagittal.y-K.keyboard.surfaceAt(elbowCenter.x,elbowCenter.z);
        const hinge=smooth(.08,.32,clearance)*(1-smooth(.78,.98,tuck));
        pole.lerp(sagittal,hinge*frontRest).normalize();
      }
      elbow.copy(elbowCenter).addScaledVector(pole,radius);
      if(atDesk && settled<1 && !freePaw && !K.shopItems.playPose)fitVisibleForearm(limb,radius,settled);
      // The scapula slides over the ribs while its socket follows the paw.
      // Its upper edge travels less, allowing the blade to rotate under the coat.
      const blade=limb.scapula;
      blade.getWorldPosition(bladeOrigin);
      bladeOrigin.addScaledVector(p1.subVectors(shoulder,restingShoulder),.42);
      placeSegment(blade,bladeOrigin,shoulder,original.get(upper).at);
      placeSegment(upper,shoulder,elbow,original.get(lower).at);
      placeSegment(lower,elbow,wrist,original.get(paw).at);
      lower.updateWorldMatrix(true,false);
      segmentMatrix.compose(wrist,padRotation.multiply(original.get(paw).world),scale);
      paw.matrix.copy(inverse.copy(lower.matrixWorld).invert()).multiply(segmentMatrix);
      paw.matrixAutoUpdate=false;paw.matrixWorldNeedsUpdate=true;
    }
    const tailNodes=[...tail,tailTip],tailPoints=tailNodes.map(()=>V());
    const tailBind=tailNodes.map(node=>node.getWorldPosition(V()));
    const lengths=tail.map((_,i)=>tailBind[i].distanceTo(tailBind[i+1]));
    const tailLength=lengths.reduce((a,b)=>a+b),tailTarget=V(),tailOrigin=V();
    function reachTail(target,weight,allowStretch=true){
      const last=tail.length;
      tailNodes.forEach((node,i)=>node.getWorldPosition(tailPoints[i]));
      tailOrigin.copy(tailPoints[0]);tailTarget.lerpVectors(tailPoints[last],target,weight);
      const distance=tailOrigin.distanceTo(tailTarget);
      const stretch=allowStretch?Math.max(1,(distance/.97-lengths[last-1])/(tailLength-lengths[last-1])):1;
      const length=i=>lengths[i]*(i===last-1?1:stretch);
      for(let pass=0;pass<16;pass++){
        tailPoints[last].copy(tailTarget);
        for(let i=last-1;i>=0;i--){
          dir.subVectors(tailPoints[i],tailPoints[i+1]).normalize();
          tailPoints[i].copy(tailPoints[i+1]).addScaledVector(dir,length(i));
        }
        tailPoints[0].copy(tailOrigin);
        for(let i=0;i<last;i++){
          dir.subVectors(tailPoints[i+1],tailPoints[i]).normalize();
          tailPoints[i+1].copy(tailPoints[i]).addScaledVector(dir,length(i));
        }
        if(tailPoints[last].distanceToSquared(tailTarget)<.000001)break;
      }
      for(let i=0;i<last;i++)
        placeSegment(tail[i],tailPoints[i],tailPoints[i+1],tailBind[i+1],true);
    }
    const wipeAt=u=>smooth(.38,.57,u)*(1-smooth(.60,.80,u));
    // Show the back of the paw to the tongue first. Turn the sole
    // outward only after the toes have cleared the muzzle.
    const rollAt=u=>smooth(.405,.555,u)*(1-smooth(.64,.745,u));
    const lickAt=u=>Math.max(1-smooth(0,.051,Math.abs(u-.265)),
                             1-smooth(0,.051,Math.abs(u-.37)));
    function washContact(out,phase){
      // Wet the paw at the muzzle, sweep along the near cheek, then return
      // to the mouth. The eye and muzzle anchors follow the animated skull.
      mouth.getWorldPosition(out);
      const wipe=wipeAt(phase);
      eyePin.getWorldPosition(ray);
      out.lerp(ray,.85*wipe);
      // The target is the bottom of the pad. Keep the back of the
      // folded toes outside the muzzle even as the wrist rolls in.
      out.x+=.026+.295*wipe;
      out.y-=.009+.013*wipe+.012*lickAt(phase);
      out.z+=.134+.158*smooth(0,.52,wipe)-.062*wipe;
      return true;
    }
    function prepareGoal(limb,f){
      const p=f.paws[limb.side];
      homePad(limb,limb.home);
      if(!initialized){limb.from.copy(limb.home);limb.last.copy(limb.home);limb.age=1;}
      // Only privacy and assistant gestures lift paws to the face.
      const link=f.link;
      const shielding=smooth(0,1,link.cover);
      const cover=shielding || (limb.side==='R'?Math.max(link.think,link.ring):0);
      const washing=limb.side==='R' && f.state.act?.kind==='groom' && !f.state.lying;
      const kneading=f.state.purr>.60 && !f.state.scene && !f.state.lying && f.t-f.state.lastKey>1.2;
      let mode='home';
      if(p.down && p.key)mode='key';
      else if(p.onMouse)mode='mouse';
      else if(cover>.001)mode='raise';
      else if(link?.sway && limb.side==='R')mode='beat';
      else if(washing)mode='wash';
      else if(kneading)mode='knead';
      else if(f.acting && !f.state.lying || (limb.side==='L'?f.actingLeft:f.actingRight))mode='gesture';
      // Keep a continuous hinge plane through the lift and back onto the desk.
      // The projected forearm length can shorten as the paw approaches the face.
      limb.shielding=shielding;
      if(mode==='raise')limb.cover=cover;
      const washPhase=washing?clamp((f.t-f.state.act.t0)/f.state.act.dur,0,1):0;
      limb.wash= washing?smooth(.03,.26,washPhase)*(1-smooth(.76,.98,washPhase)):0;
      limb.quietReturn=mode==='home' && (limb.mode==='raise' || limb.mode==='wash' || limb.mode==='knead' || limb.toy || limb.quietReturn && limb.age<.45);
      limb.toy=mode==='gesture' && !!K.shopItems.playPose;
      // If input interrupts a face rub, keep its elbow on the same
      // hinge plane until the palm is low enough to return to desk IK.
      if(mode==='home' && initialized){
        if((limb.mode==='wash'||limb.mode==='raise') && limb.last.y-limb.home.y>.18){
          limb.foldPitch=limb.padPitch;
          limb.foldSpan=.065+.05*smooth(.18,1.24,limb.last.y-limb.home.y);
          mode='fold';
        }else if(limb.mode==='fold' && limb.age<limb.foldSpan)mode='fold';
      }
      const started=mode!==limb.mode || mode==='key'&&(limb.key!==p.key || limb.strikeTime!==p.t0);
      if(started){
        limb.from.copy(limb.last);limb.age=0;limb.mode=mode;limb.key=p.key;limb.strikeTime=p.t0;
      }
      limb.age+=f.dt;
      const brace=limb.side==='R' && f.paws.L.onMouse && mode==='home';
      limb.brace=clamp(limb.brace+(brace?1:-1)*f.dt/.20,0,1);

      // The strike supplies its intended reach before the pad has travelled.
      // Unload more slowly so lifting the wrist leads the return of the chest.
      const target=limb.goal;
      let load=0;
      if(mode==='key'){
        K.keyboard.keyTop(p.key,target);
        load=smooth(.50,1.20,limb.sign*(target.x-limb.home.x));
      }
      // Turn the toes toward the contact and lay the palm over the key
      // or mouse. Use the same wrist orientation in reach fitting and IK.
      const keyYaw=mode==='key'?clamp((target.x-limb.home.x)*.60,-.52,.52):0;

      // As the paw leaves its support the carpus flexes; it unfolds
      // before contact. Held contacts keep a steady pad orientation.
      const flight=mode==='mouse'?smooth(.055,.265,limb.age):
        mode==='key'?clamp((f.t-p.t0)/Math.max(.001,p.dur),0,1):1;
      const rollIn=smooth(.06,.29,flight);
      const release=mode==='fold'?smooth(0,limb.foldSpan,limb.age):0;
      const yawGoal=shielding ? limb.sign*.40*shielding : (mode==='mouse'?-.60:keyYaw)*rollIn;
      const curl=flight<1?(mode==='mouse'?.65:.42)*Math.sin(Math.PI*flight):0;
      // World orientation of the pad, including the rotation of the entire
      // lifted forelimb. The wrist inherits the forearm rotation in solveLeg.
      const facePitch=mode==='raise'?(shielding?3.23:1.74)*cover:mode==='wash'?(3.04-1.57*rollAt(washPhase))*limb.wash:0;
      const pitchGoal=curl-facePitch-(mode==='mouse'?.36:mode==='key'?.22:0)*rollIn;
      const follow=K.approach(mode==='key'?42:20,f.dt);
      limb.padYaw+=(yawGoal-limb.padYaw)*follow;
      limb.padPitch+=(pitchGoal-limb.padPitch)*follow;
      if(mode==='fold')limb.padPitch=limb.foldPitch*(1-release);
      if(!initialized)limb.keyLoad=0;
      limb.keyLoad+=(load-limb.keyLoad)*K.approach(load>limb.keyLoad?43:13,f.dt);
      if(mode==='key'){
        const u=clamp((f.t-p.t0)/Math.max(.001,p.dur),0,1);
        const travel=smooth(0,1,u**1.85);
        target.lerp(limb.from,1-travel);
        target.y+=.12*4*travel*(1-travel);
      }else if(mode==='mouse'){
        K.mouseProp.top(target);
        target.lerp(limb.from,1-flight);target.y+=.088*Math.sin(Math.PI*flight);
      }else if(mode==='fold'){
        target.lerpVectors(limb.from,limb.home,release);
        target.z+=.32*Math.sin(Math.PI*release);
      }else if(mode==='wash' || mode==='raise'){
        limb.washPhase=washPhase;
        target.copy(limb.home);
      }else if(mode==='beat'){
        target.copy(limb.home);
        target.y+=.13*link.sway*(.5+.5*link.beat);
        target.z+=.05*link.sway;
      }else if(mode==='knead'){
        // One pad presses the support while the opposite carpus lifts.
        const beat=Math.max(0,limb.sign*Math.sin(4*Math.PI*f.state.breath));
        target.copy(limb.home);
        target.y+=.115*beat;target.z-=.035*beat;
        target.lerp(limb.from,1-smooth(0,.20,limb.age));
      }else if(mode==='gesture'){
        const toy=limb.side==='R' && K.shopItems.swat;
        target.copy(toy || p.pos).lerp(limb.from,1-smooth(0,.12,limb.age));
      }else{
        const u=initialized?smooth(0,.25,limb.age):1;
        target.copy(limb.home);
        const planted=smooth(.28,1,limb.brace);
        target.x-=.19*planted;target.y+=.065*Math.sin(Math.PI*planted);
        const lift=limb.quietReturn?.14*smooth(.08,.60,target.distanceTo(limb.from)):.14;
        target.lerp(limb.from,1-u);target.y+=lift*Math.sin(Math.PI*u);
      }
    }
    const columns=[V(),V()];
    function separateGoals(){
      const [left,right]=limbs;
      // Give two returning palms separate lanes. Do not nudge an active
      // key or mouse target, even when the opposite pad is very close.
      if(limbs.every(leg=>leg.mode==='home' || leg.mode==='gesture')){
        const a=left.goal,b=right.goal;
        const clearance=.317*(1-smooth(.18,.36,Math.hypot(a.y-b.y,a.z-b.z)));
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
    const stride=Math.PI/6;
    function turnStep(late,hind=false){
      const phase=yaw/stride,beat=Math.floor(phase);
      const start=(late?.50:0)+(hind?.11:0);
      return smooth(start,start+.36,phase-beat);
    }
    function plantHind(leg,amount,turning,stance){
      const {paw}=leg;
      let footYaw=0,lift=0;
      if(turning){
        const u=turnStep(leg.side>0,true);
        footYaw=(Math.floor(yaw/stride)+u)*stride;
        lift=.075*Math.sin(Math.PI*u);
      }
      heelGoal.copy(original.get(paw).at).add(seat);
      if(turning)heelGoal.z-=.17*smooth(0,.4,Math.min(yaw,2*Math.PI-yaw));
      heelGoal.sub(turnCenter)
        .applyAxisAngle(upright,footYaw).add(turnCenter);
      if(turning && K.keyboard.group.visible)
        heelGoal.y+=K.keyboard.surfaceAt(heelGoal.x,heelGoal.z)-K.keyboard.group.position.y;
      if(!turning){
        // Stagger the two small hind steps as the pelvis moves over the
        // working foreleg. At full grip both pads stay at their landings.
        const step=leg.side<0?smooth(0,.48,stance):smooth(.48,1,stance);
        heelGoal.x-=.16*step;lift+=.05*Math.sin(Math.PI*step);
      }
      heelGoal.y+=lift;
      solveHind(leg,amount,footYaw,1);
    }
    function solveHind(leg,amount,footYaw,soleBlend){
      const {upper,lower,paw,a,b}=leg;
      paw.getWorldPosition(wrist).lerp(heelGoal,amount);
      upper.getWorldPosition(shoulder);
      dir.subVectors(wrist,shoulder);
      const d=clamp(dir.length(),Math.abs(a-b)+.0001,leg.maxSpan);
      dir.normalize();wrist.copy(shoulder).addScaledVector(dir,d);
      const along=(a*a-b*b+d*d)/(2*d);
      lower.getWorldPosition(kneePole).sub(shoulder);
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
    let bodyLean=0,bodyForward=0,hindStance=0,mouseSupport=0;
    function pose(f,advance){
      const gesture=beginGestureFrame(f);
      for(const b of bones)restoreBone(b);
      if(advance){
        for(const leg of limbs)prepareGoal(leg,f);
        mouseSupport+=((limbs[0].mode==='mouse'?1:0)-mouseSupport)*K.approach(20,f.dt);
        hindStance=clamp(hindStance+(limbs[0].mode==='mouse'?1:-1)*f.dt/.24,0,1);
        if(f.lie<.001 && Math.abs(yaw)<.001)separateGoals();
      }
      let lie=smooth(0,1,f.lie);
      if(advance){
        const rest=f.state.lying;
        // A sideways roll needs the flat desk. On the keyboard only the
        // front pads are supported, with the hindquarters behind the case.
        const nap=f.state.asleep && rest?.at==='desk' && rest.landed!=null && !rest.up && f.t-rest.landed>18;
        const onSide=nap || f.state.scene?.kind==='sidelying';
        const rollBack=rest?.resume ? .38 : .85;
        sideRoll=clamp(sideRoll+(onSide?f.dt/1.25:-f.dt/rollBack),0,1);
      }
      shift.set(0,0,0);
      let n=0;
      for(const leg of limbs){
        // For a long strike the chest starts moving toward the intended cap
        // as soon as the paw lifts, then finishes settling after contact.
        if(leg.mode==='beat' || leg.mode==='fold' || leg.mode==='wash' || leg.mode==='knead' || leg.mode==='raise' || leg.mode==='home' && leg.brace>0)continue;
        const aim=leg.mode==='key' && leg.keyLoad>.001 ? K.keyboard.keyTop(leg.key,p2) :
          leg.mode==='mouse' ? K.mouseProp.top(p2).lerp(leg.home,1-smooth(0,.18,leg.age+.018)) : leg.goal;
        const dx=aim.x-leg.home.x,dz=aim.z-leg.home.z;
        if(Math.abs(dx)+Math.abs(dz)<.025)continue;
        shift.x+=dx;shift.z+=dz;n++;
      }
      if(n>1)shift.multiplyScalar(1/n);
      const free=(1-lie)*(1-smooth(.02,.36,Math.abs(Math.sin(yaw/2))));
      const edge=smooth(.65,1.17,Math.abs(shift.x));
      if(advance){
        const carrying=Math.max(limbs[0].keyLoad,limbs[1].keyLoad)>.001;
        const blend=carrying && initialized ? K.approach(23,f.dt) :
          initialized && mouseSupport>.01 ? K.approach(10,f.dt) : 1;
        bodyLean+=(clamp(shift.x,-1.4,1.4)*(.15+.52*edge)-bodyLean)*blend;
        bodyForward+=(clamp(shift.z,0,1.4)*(.13+.37*edge)-bodyForward)*blend;
      }
      const lean=bodyLean*free,forward=bodyForward*free;
      const transfer=(limbs[1].keyLoad-limbs[0].keyLoad)*free;
      const carried=Math.abs(transfer);
      const mouseLoad=mouseSupport*free;
      const reach=Math.hypot(lean,forward);
      // Travel with deep, outer reaches. Short taps leave the ribcage
      // behind the opposite supporting forearm.
      const extension=carried*smooth(.11,.17,forward);
      const reachPitch=clamp(.31*forward+.11*carried,0,Math.PI/18);
      const reachYaw=clamp(.20*lean-.25*transfer,-Math.PI/12,Math.PI/12);
      // Rise off the haunches before swinging the first foot. The head leads,
      // then the chest catches up as the feet take shorter, staggered steps.
      const turnAge=f.state.turnAt==null?0:f.t-f.state.turnAt;
      const standing=smooth(0,.55,turnAge)*(1-smooth(7.42,7.98,turnAge));
      const routine=f.state.scene;
      const stretchAge=routine?.kind==='stretch'?f.t-routine.t0:0;
      const stretching=stretchAge>0?lie*smooth(.30,1.35,stretchAge)*(1-smooth(routine.dur-.9,routine.dur,stretchAge)):0;
      // Lower the neck toward the fixed bowl; leave the supporting wrists and
      // folded hindquarters in their settled positions while lapping.
      const meal=routine?.floor && ['drink','snack','chew'].includes(routine.kind);
      const eating=meal && routine.readyAt!=null;
      const mealAge=eating?f.t-routine.readyAt:0;
      const mealWeight=eating?lie*smooth(0,.55,mealAge)*(1-smooth(routine.dur-.7,routine.dur,f.t-routine.t0)):0;
      const licking=routine?.kind==='drink'||routine?.food==='mousse';
      const swallow=licking?smooth(1.1,1.36,mealAge%1.62)*(1-smooth(1.36,1.62,mealAge%1.62)):0;
      const dip=mealWeight*(.90-.10*Math.cos(mealAge*(licking?12:7))-.17*swallow);
      const toy=free && limbs[1].mode==='gesture'?K.shopItems?.playPose:null;
      const gather=(toy?.gather||0)*free,bat=(toy?.reach||0)*free;
      // Keep the same support plane on the way up even after an interrupted
      // meal or stretch has cleared the scene. A nap can roll onto one side.
      if(advance && !f.state.lying?.up){
        chestDown=!routine?.floor || routine.kind==='resting' || routine.kind==='sidelying';
        // Leave room for the whole saucer behind the keyboard. Keep the
        // same support plane during an interrupted rise, even after cleanup.
        mealShift=meal?Math.min(0,K.keyboard.rearLip(0,p1).z-1.285):0;
      }
      const frontRest=chestDown ? 1 : 0;
      const onBoard=f.state.lieAt==='board';
      const boardRest=onBoard?frontRest:0;
      // The board pose travels farther forward. Spread its turn over the
      // spring's slower upright end so the first keystroke can still wake
      // the cat promptly without snapping the silhouette back mid-rise.
      const settleLie=onBoard ? f.lie*(1+1.54*(1-f.lie)**2) : mix(lie,f.lie,.40);
      lie=mix(lie,settleLie,frontRest);
      // Keep both hocks on the desk. Only the forepaws bear the step up
      // to the keycaps. Keep the same tucked silhouette through the roll.
      const nap=frontRest*lie;
      for(const mesh of restingCoat)faceMorph(mesh,'Settle',nap);
      const curl=smooth(0,1,sideRoll)*nap;
      const gatherHips=(.34-.105*boardRest)*nap*(onBoard?smooth(.53,.96,lie):smooth(.84,1,lie));
      // A three-quarter turn puts more of the spine along desk depth.
      // Set the hips farther back while keeping the toes on their own surface.
      const setback=onBoard ? .30 : .13*frontRest;
      const restDepth=(onBoard ? mix(.58,-.052,frontRest) : mix(-.54,-.876,frontRest)+mealShift)-setback;
      const lipClearance=.16*boardRest*Math.sin(Math.PI*lie);
      const pitch=(.96+.07*frontRest-.093*boardRest)*lie+.10*standing+.28*stretching+.08*gather+.075*bat;
      const atBowl=mealShift<0;
      const restYaw=-.48-.20*frontRest+(atBowl?.20:0);
      rotation.setFromEuler(angles.set(pitch,yaw+restYaw*lie,-.10*lean+(.065+.11*smooth(.10,.17,forward))*transfer,'YXZ'));
      pivot.copy(hip);pivot.z+=.49*(1-lie);
      base.copy(seat).add(pivot);
      // At the desk edges the haunches scoot with the shoulder while the
      // opposite sole keeps its world-space contact. Central taps stay small.
      base.x+=.044*standing*Math.sin(2*Math.PI*yaw/stride)*Math.cos(yaw);
      base.x+=(.11+.17*edge+.08*mouseLoad)*lean+(.63-.24*frontRest-(atBowl?.27:0))*lie+.025*transfer;
      // Crouch on the hindquarters before the bat, then transfer weight
      // forward as the playing paw clears the supporting paw.
      base.y+=.065*standing+.235*stretching-.115*gather-.025*bat-.055*reach+(.095-.038*frontRest+.025*boardRest)*lie-.015*carried+f.breathe*(.34-.22*nap);
      base.z+=.035*bat-.06*gather+.17*forward+.39*extension+.025*carried+restDepth*lie-lipClearance;
      base.x-=gatherHips*1.10;
      base.z+=gatherHips;
      base.sub(p1.copy(pivot).applyQuaternion(rotation));
      matrix.compose(base,rotation,scale);
      body.updateWorldMatrix(true,false);
      root.matrix.copy(inverse.copy(body.matrixWorld).invert()).multiply(matrix);
      root.matrixWorldNeedsUpdate=true;
      // Rub through the ribcage, keeping weight on the seated hips and planted paws.
      const rubLean=f.state.rubLean*free,rubLift=f.state.rubLift*free;
      // Carry the ribcage sideways over the mouse-side paw. Letting the
      // thoracic joints supply the translation by twisting pinches the flank.
      // Let the shoulders follow a sustained gaze before the feet engage.
      const watching=limbs.every(leg=>leg.mode==='home')&&!gesture;
      const shield=smooth(0,1,f.link.cover);
      for(const mesh of restingCoat)faceMorph(mesh,'Shield',shield);
      const yawn=clamp(f.yawn,0,1)*free*(1-shield);
      const stretch=watching ? yawn : 0;
      const watchLean=watching ? .065*f.headYaw*free : 0;
      spine.position.add(p1.set(watchLean+rubLean+.18*lean*mouseLoad,rubLift+.046*stretch,.056*stretch).applyQuaternion(pelvisRestInverse));
      const chestShare=.55*(1-mouseLoad);
      rotateBone(spine,(1-chestShare)*reachPitch-(.085+.018*frontRest)*lie,(1-chestShare)*reachYaw,-lean*.18*(1-mouseLoad)-.10*transfer);
      rotateBone(chest,chestShare*reachPitch+(.015*frontRest+.046*boardRest)*lie,chestShare*reachYaw+(.18-.12*frontRest)*lie+.14*lead,-lean*.11*(1-mouseLoad));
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
      if(gatherHips){
        // Bring the hocks up under the belly while the rib cage and chin
        // remain above the planted paws.
        p1.set(1.10,0,-1).multiplyScalar(gatherHips);
        pelvis.getWorldQuaternion(qa);
        spine.position.add(p2.copy(p1).applyQuaternion(qa.invert()).multiplyScalar(.37));
        spine.getWorldQuaternion(qa);
        chest.position.add(p1.applyQuaternion(qa.invert()).multiplyScalar(.63));
      }
      // Let the paws land first. As the neck relaxes, the cheek settles
      // on one wrist and the collar stops following the roll of the face.
      const pillow=Math.max(smooth(.28,.73,f.sleep),smooth(.1,.86,sideRoll));
      const chinLift=(onBoard ? .065 : -.018)*(1-pillow);
      // Desk paws sit lower than the keyboard and need more neck flexion.
      const deskDip=.026*pillow*(1-boardRest);
      const neckDip=mix(-.30+.30*f.sleep,.09+deskDip-chinLift-.145*curl,frontRest);
      rotateBone(neck,.58*dip-.04*standing-.23*forward+neckDip*lie-.18*carried,
        (.31-.15*frontRest)*lie+.18*transfer,lean*mix(.26,.02,mouseLoad)+.12*transfer);
      if(advance)tracking+=((toy?1:0)-tracking)*K.approach(8,f.dt);
      const dressAge=f.t-(f.state.dressAt??-100);
      dressing=1-smooth(0,.48,dressAge);
      const settle=free*smooth(.04,.32,dressAge)*(1-smooth(.38,.89,dressAge));
      // Meet the raised paw with two small dips, then lean into the wipe.
      const wash=limbs[1].mode==='wash'?limbs[1].wash:0;
      const wipe=wash*wipeAt(limbs[1].washPhase);
      const lick=wash*lickAt(limbs[1].washPhase);
      const saveNod=f.state.act?.kind==='nod'?.18*Math.sin(2*Math.PI*clamp((f.t-f.state.act.t0)/f.state.act.dur,0,1)):0;
      rotateBone(head,-.30+(f.link?.pitch||0)-.28*yawn+.13*wash+.063*lick-.065*wipe+saveNod+.17*settle+.21*tracking-.06*f.gaze[1]-.14*lie+.14*f.sleep+.16*Math.max(0,f.open-yawn),
        f.headYaw*.60-.16*shield+.16*tracking+lead+.40*lie, K.cat.head.rotation.z*.72+.085*settle-.18*wipe+lean*mix(.23,.08,mouseLoad));
      if(lie>0){
        // Keep a little of the body yaw when the head comes to rest.
        head.parent.getWorldQuaternion(qa).invert();
        const nod=mix(-.12+.27*f.sleep,.064+.17*pillow,frontRest);
        qb.setFromEuler(angles.set(nod+.64*dip+.03*f.open,yaw-mix(.06,.10+.09*pillow,frontRest),
          -.045+(.16+.113*pillow)*frontRest+.21*curl,'YXZ'));
        qa.multiply(qb).multiply(original.get(head).world);
        head.quaternion.slerp(qa,lie);
      }
      for(const [i,ear] of earBones.entries()){
        const control=f.ears[i].group.rotation;
        const pin=.19*shield+.23*yawn+.10*nap*pillow;
        rotateBone(ear,control.x*.7+.44*lie-pin,0,control.z+(i?1:-1)*(f.ears[i].tilt-.20*lie-pin));
      }
      for(const [i,s] of ['R','L'].entries()){
        const sign=i?1:-1;
        rotateBone(req('HindUpper.'+s),-.48*lie,sign*.07*lie,sign*.15*lie);
        rotateBone(req('HindLower.'+s),.72*lie,0,0);
        rotateBone(req('HindPaw.'+s),-.55*lie,0,0);
      }
      const phase=(f.t%6.1)/2.5;
      const sweep=phase<1 ? Math.sin(Math.PI*phase)**2*lie*f.sleep : 0;
      const flickPhase=f.state.act?.kind==='tail'?(f.t-f.state.act.t0)/f.state.act.dur:0;
      for(const [i,b] of tail.entries()){
        const wave=Math.sin(f.t*1.7-i*.46)*(1-.91*lie)*(1-f.thump);
        const beat=clamp((flickPhase-.035*i)/.80,0,1);
        const tipFlick=(i/4)**2*Math.sin(2*Math.PI*beat)*Math.sin(Math.PI*beat);
        // Trail the turn from the root towards the tip, then damp the
        // counter-swing during the pause facing away from the keyboard.
        const behind=turnAge-.09*i;
        const trail=standing>0?standing*(Math.sin(Math.PI*smooth(.05,3.65,behind))+
          Math.sin(Math.PI*smooth(4.30,7.90,behind))):0;
        rotateBone(b,.045*wave+.035*f.lift*(i/4)+(i===1?-.05:0)*lie,
          .075*wave+(i>1?-.09:.08)*lie+.13*sweep*(i/4)-.105*trail,
          -.04*wave+.12*(f.link?.beat||0)*(i/4)**2+.46*tipFlick+(i>1?-.05:-.06)*lie-(i===0?.13:0)*trail);
      }
      if(lie>0){
        // Follow the lowered rump and keep the curl behind the keycaps.
        p1.set(0,-.353*nap,(.22-.334*boardRest)*nap);
        tail[0].position.add(p1.applyQuaternion(qa.copy(rotation).invert()).applyQuaternion(pelvisRestInverse));
        const bend=tail[1];
        bend.parent.getWorldQuaternion(qa);
        dir.set(Math.cos(yaw),0,-Math.sin(yaw)).applyQuaternion(qa.invert());
        bend.quaternion.premultiply(qb.setFromAxisAngle(dir,(.79-.072*frontRest)*lie));
      }
      if(nap>0){
        for(let j=0;j<tail.length;j++){
          tail[j].parent.getWorldQuaternion(qa);
          dir.set(0,1,0).applyQuaternion(qa.invert());
          tail[j].quaternion.premultiply(qb.setFromAxisAngle(dir,tailCurl[j]*nap-(j===1?.14:0)*curl));
        }
      }
      const turning=Math.abs(Math.sin(yaw/2))>.0001;turnCenter.copy(pivot).add(seat);
      if(!turning && lie<.001)fitContacts(f);
      if(lie>=.001){
        for(const leg of hindLimbs){
          leg.paw.getWorldPosition(heelGoal);
          heelGoal.x-=.10+(.038*leg.side-.18)*frontRest;
          heelGoal.z+=mix(.12,leg.side<0?-.02:-.236,frontRest);
          heelGoal.y=K.keyboard.surfaceAt(heelGoal.x,heelGoal.z)+original.get(leg.paw).at.y;
          solveHind(leg,lie,yaw+restYaw*lie,lie);
        }
      }else if(!gesture){
        const weight=turning?1:clamp(Math.max(gather,bat,mouseSupport/.88,reach*12),0,1);
        if(weight>0.001)for(const leg of hindLimbs)plantHind(leg,weight,turning,hindStance);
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
            p2.x+=.169*leg.sign;p2.y+=.132;p2.z+=.193;
          }else if(f.link?.ring>.01 && f.link.ring>f.link.think){
            mouth.getWorldPosition(p2);
            p2.x+=.62+.085*Math.sin(17*f.t);p2.y-=.16;p2.z+=.06;
          }else if(f.link?.think>.01){
            mouth.getWorldPosition(p2);
            p2.x+=.16;p2.y-=.12;p2.z+=.10;
          }
          else {
            mouth.getWorldPosition(p2);
            p2.x+=.254;p2.y-=.224;p2.z+=.174;
          }
          goal.lerpVectors(leg.home,p2,u);
          if(leg.shielding){
            const arc=Math.sin(Math.PI*u);
            goal.x+=.10*leg.sign*arc;
            goal.z+=.48*arc;
          }else goal.z+=.23*Math.sin(Math.PI*u);
        }
        // The two bind poses have a small common yaw bias.
        const toeIn=mix(restYaw-leg.sign*.14,.164-leg.sign*(.27-.05*(1-boardRest)*(1-pillow)*smooth(.62,.995,lie)),frontRest);
        let footYaw=mix(leg.padYaw,toeIn,lie);
        if(lie>.0001){
          // Plant the pads under the live chin, slightly staggered in depth.
          mouth.getWorldPosition(p2);
          // Rest each wrist on its own side of the brisket. Fold the elbows
          // before settling the chin between the planted paws.
          const tuck=mix(smooth(.06,.83,lie),lie,.51*frontRest);
          const back=.24+.03*leg.sign-.56*stretching;
          const width=leg.sign*(.43+.10*stretching)-.12;
          // Put the paws on the chosen surface, behind the raised keys
          // for a desk nap and alongside one another for a keyboard nap.
          const padDepth=leg.home.z+(onBoard ? .729 : -.113)-setback+leg.sign*(.016-.008*frontRest);
          // Clear the other forearm on the way down, then turn the toes
          // inward beneath the chin while the wrists stay farther apart.
          const spread=.085*Math.sin(Math.PI*smooth(.48,1,lie))+.065*Math.sin(Math.PI*lie)*(1-smooth(.34,.52,lie));
          // Cancel lateral muzzle travel as the cheek rolls onto the paw.
          const restingX=leg.sign*(.135+spread)+.012+.028*pillow;
          p2.x+=mix(width*Math.cos(restYaw)-back*Math.sin(restYaw),restingX,frontRest);
          p2.z=mix(p2.z-width*Math.sin(restYaw)-back*Math.cos(restYaw),padDepth,frontRest);
          p2.y=K.keyboard.surfaceAt(p2.x,p2.z)+.024+.015*frontRest+(i===0?.018:0)*(1-frontRest);
          if(atBowl){
            // Leave the muzzle a clear path to the rim, with the elbows
            // folded beside the ribs and the feet just behind the saucer.
            footYaw=mix(leg.padYaw,leg.sign*.08,lie);
            mouth.getWorldPosition(p2);
            p2.x+=leg.sign*.365;
            p2.z-=.22;
            p2.y=K.keyboard.group.position.y+.024;
          }
          if(eating){
            if(leg.mealScene!==routine){
              leg.mealScene=routine;
              (leg.mealPad??=V()).copy(p2);
            }
            p2.lerp(leg.mealPad,mealWeight);
          }
          goal.lerp(p2,tuck);
        }
        if(turning){
          // One forefoot pivots on the desk while the other lifts, then they
          // trade support on the next step. Both settle during the back view.
          const u=turnStep(i===0);
          footYaw=(Math.floor(yaw/stride)+u)*stride;
          goal.sub(turnCenter).applyAxisAngle(upright,footYaw).add(turnCenter);
          const support=K.keyboard.group.visible?K.keyboard.surfaceAt(goal.x,goal.z):.005;
          goal.y=mix(leg.home.y,support,smooth(0,.32,Math.min(yaw,2*Math.PI-yaw)))+.12*Math.sin(Math.PI*u);
        }
        solveLeg(leg,goal,footYaw,!turning && lie<.001,lie,unseat,atBowl?1:frontRest,boardRest*smooth(.38,.95,lie));
        if(advance)leg.toe.getWorldPosition(leg.last);
      }
      if(f.space>.0001){
        const spaceKey=K.keyboard.resolve('Space');
        if(spaceKey?.down)K.keyboard.keyTop(spaceKey,p3);
        else {p3.copy(f.tailTip);p3.y-=.075;p3.z+=.02;}
        reachTail(p3,f.space);
      }else if(f.thump>.01){
        // Sweep low beside the rump. The caudal joints keep their lengths
        // through the reversal and the tip taps on the existing impact beat.
        tail[0].getWorldPosition(p2);
        const beat=f.state.thumpPhase;
        const sweep=Math.cos(Math.PI*beat);
        p3.set(p2.x+.92+.25*sweep,0,p2.z+.16+.27*Math.sin(Math.PI*beat));
        p3.y=K.keyboard.surfaceAt(p3.x,p3.z)+.012+.21*f.lift;
        // Uncurl over the first upbeat before the tip contacts the desk.
        reachTail(p3,smooth(0,.85,f.thump)*smooth(0,.68,beat),false);
      }
      if(gesture){
        applyGesture(gesture,f.state.act,f.t);
        if(advance)for(const leg of limbs)leg.toe.getWorldPosition(leg.last);
      }
      // Match the Blender half-rotation deform bone after both IK and FK.
      // It shares the lower arm's rest frame and keeps the hinge ring round.
      for(const {fold,lower} of limbs){
        if(lower.matrixAutoUpdate)lower.updateMatrix();
        lower.matrix.decompose(fold.position,qb,p1);
        fold.quaternion.copy(original.get(fold).q).slerp(qb,.5);
      }
      const doze=routine?.kind==='resting' ? smooth(.35,1.65,f.t-routine.t0) : 0;
      cheekStrength.value=f.blush;
      for(let i=0;i<2;i++){
        const eye=f.eyes[i];
        // The late-night proxy also narrows its whole eye group. During a
        // refused stroke the authored lid has already opened for the reaction.
        const squint=f.state.petting && f.state.petRefused ? 0 : 1-eye.group.scale.y;
        const closed=clamp(Math.max(f.blink,f.sleep,smooth(.1,.55,yawn),(.32+.68*doze)*nap,eye.closure||0,squint,
          f.state.scene?.kind==='sidelying'?smooth(.60,.96,sideRoll):0),0,1);
        lids[i].material.opacity=Math.max(lie,yawn,smooth(.55,.88,f.sleep))*smooth(.86,.99,closed);
        faceMorph(lids[i],'Doze',nap);
        lids[i].material.color.setHex(0x584448).lerp(dozeInk,nap);
        lids[i].visible=lids[i].material.opacity>.002;
        // A fully closed nap lid must not leak a sliver of gold at grazing angles.
        irises[i].visible=nap<.98 || closed<.98;
        const radius=eye.round ? .068 : eye.softEye ? .071 : .044;
        const dilation=(eye.pupil.scale.x/radius-1)*(1-closed);
        const x=f.gaze[0]*(1-closed), y=-f.gaze[1]*(1-closed);
        for(const layer of [eyes[i],irises[i]]){
          faceMorph(layer,'Blink',closed);
          faceMorph(layer,'LookLeft',-x);faceMorph(layer,'LookRight',x);
          faceMorph(layer,'LookUp',y);faceMorph(layer,'LookDown',-y);
          faceMorph(layer,'Dilate',dilation);faceMorph(layer,'Constrict',-dilation);
        }
      }
      const opening=Math.max(f.open,wash?.53*lick:.45*f.lick,updateMeal(f));
      faceMorph(jaw,'Open',opening);
      faceMorph(skull,'Open',opening);
      if(curl){
        // Keep the cheek on the wrist as the whole curl turns on the desk.
        matrix.makeRotationY(-.30*curl);
        p1.set(0,0,-.8);
        p2.copy(p1).applyMatrix4(matrix);
        matrix.setPosition(p1.sub(p2));
        matrix.multiply(body.matrixWorld).multiply(root.matrix);
        root.matrix.copy(inverse.copy(body.matrixWorld).invert()).multiply(matrix);
        root.matrixWorldNeedsUpdate=true;
        root.updateWorldMatrix(false,true);
      }
      wear(lie,frontRest,boardRest,pillow);
      initialized=true;
    }

    function bounds(){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      root.updateWorldMatrix(true,true);
      for(const mesh of surfaces)if(mesh.visible){
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          if(mesh.isSkinnedMesh)mesh.boneTransform(i,p1);else p1.fromBufferAttribute(pos,i);
          p1.applyMatrix4(mesh.matrixWorld).project(K.camera);
          const x=(1+p1.x)*innerWidth*.5,y=(1-p1.y)*innerHeight*.5;
          left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
      }
      return {left,right,top,bottom};
    }
    // The head and ears are rigidly weighted. Keep silhouette samples in each
    // driving bone's local frame so a turned or folded ear keeps its own bounds.
    const headSamples = [];
    for(const bone of [head,...earBones]){
      const mesh = surfaces.find(part=>part.name===bone.name+' Mesh');
      const positions=mesh.geometry.attributes.position;
      const supports=new Set();
      for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
        if(!x && !y && !z)continue;
        let best=-Infinity,index=0;
        for(let i=0;i<positions.count;i++){
          const dot=x*positions.getX(i)+y*positions.getY(i)+z*positions.getZ(i);
          if(dot>best){best=dot;index=i;}
        }
        supports.add(index);
      }
      for(const i of supports){
        const local=mesh.localToWorld(V().fromBufferAttribute(positions,i));
        headSamples.push({bone,local:bone.worldToLocal(local)});
      }
    }
    function angerScreenBounds(){
      let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
      for(const {bone,local} of headSamples){
        p1.copy(local).applyMatrix4(bone.matrixWorld).project(K.camera);
        left=Math.min(left,p1.x);right=Math.max(right,p1.x);
        top=Math.max(top,p1.y);bottom=Math.min(bottom,p1.y);
      }
      eyePin.getWorldPosition(p1).applyMatrix4(K.camera.matrixWorldInverse);
      return {left,right,top,bottom,depth:-p1.z};
    }
    function resetMotion(){
      chestDown=true;mealShift=0;
      tracking=yaw=lead=sideRoll=hindStance=mouseSupport=bodyLean=bodyForward=0;
      initialized=false;
      lastFrame=previousGesture=null;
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
      fitPhones(group){placed(group,eyePin,mountOffset.set(0,-.092,-.218),neutral,1);},
      resetMotion,root,surfaces,fitHeadwear,gestureDuration:name=>gestures.get(name)?.duration,attach(){
        neck.add(neckWear);
        strap.layers.disable(0);bell.traverse(part=>part.layers.disable(0));
        body.add(root);root.matrixAutoUpdate=false;root.matrix.makeTranslation(seat.x,seat.y,seat.z);initialized=false;},
      detach(){
        if(neckWear.parent){
          neck.remove(neckWear);
          strap.layers.enable(0);bell.traverse(part=>part.layers.enable(0));
        }
        root.parent?.remove(root);
        for(const {node,p,q,s} of hatHomes){node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s);}
        collar.position.copy(collarHome.p);collar.quaternion.copy(collarHome.q);collar.scale.copy(collarHome.s);
        resetMotion();
      },
      colors(state){
        look=state;recolorPaws(look?.glove);recolorCoat(look);
        for(let i=0;i<2;i++)irises[i].material.color.copy(look?.retint?.[i]?look.eyes[i]:illustratedGold);
        for(const obj of surfaces)if(/whisk/i.test(obj.name))obj.visible=look?.whiskers!==false;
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
        // As the ribs turn down, carry the bib mount under the chin.
        const settled=torso.morphTargetInfluences[torso.morphTargetDictionary.Settle];
        mountOffset.set(0,-.21+.13*dressing,.05+.12*settled);
        placed(group,bib,mountOffset,neutral,1);
        if(!garments.has(item)){
          const cloth=K.createFittedCloth(torso,item.name==='shop-sailor');
          item.children[0].visible=false;
          item.add(cloth.mesh);
          garments.set(item,cloth);
        }
        garments.get(item).step(lastFrame?.t??0,dressing);
        return true;
      },
      foldingPaw(side){
        const leg=limbs[side==='L'?0:1];
        return initialized && (leg.mode==='wash'||leg.mode==='raise'||leg.mode==='fold') &&
          leg.last.y-leg.home.y>.18;
      },
      playPad(side,out){return position(limbs[side==='L'?0:1].toe,out);},
      seatedPad(side,out){homePad(limbs[side==='L'?0:1],out);return true;},
      mouthPosition:out=>position(mouth,out),eyeCenter:out=>position(eyePin,out),
      groomContact(out){
        const act=lastFrame?.state.act;
        return washContact(out,act?.kind==='groom'?(lastFrame.t-act.t0)/act.dur:0);
      },
      speechAnchor:out=>position(crown,out),tailImpact:out=>position(tailTip,out),
      angerScreenBounds,get rolling(){return sideRoll;},
      screenBounds:bounds,hitRegion(hit){return /head|face|eye|mouth|muzzle|nose|ear|whisk/i.test(hit.object.name)?'pet':'drag';},
      dispose(){
        for(const [item,cloth] of garments){
          cloth.dispose();item.children[0].visible=true;
        }
        garments.clear();
        for(const lid of lids){lid.geometry.dispose();lid.material.dispose();}
        if(dish){K.scene.remove(dish);meal.dispose();}
        fullStrap.geometry.dispose();
        this.detach();
        disposeOutline();
        for(const mat of new Set(surfaces.flatMap(m=>[].concat(m.material))))mat.dispose();
        for(const geo of new Set(surfaces.map(m=>m.geometry)))geo.dispose();
        for(const tex of textures)tex.dispose();
        for(const sk of new Set(surfaces.map(m=>m.skeleton).filter(Boolean)))sk.dispose();
      }
    };
  }

  K.createPetFigure=(head,body,original,hats,collar,onVisible)=>{
    let painted;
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
    let selected=false,disposed=false,figure=null,load=null,look=null;
    function activate(){
      // The working foreleg crosses the back-left desk corner during a grip.
      // Seat the cup just inside that reach, behind the keyboard's left edge.
      setCupHome(cupX+.19);
      K.keyboard.group.position.z=deskZ-.36;
      // A desk-scale near plane resolves the small separation between the
      // eyelid, iris and socket, including in 16-bit depth capture buffers.
      const deskDistance=K.camera.position.distanceTo(K.keyboard.group.getWorldPosition(V()));
      K.camera.near=Math.max(originalNear,Math.min(1.2,deskDistance*.08));
      K.camera.updateProjectionMatrix();
      figure.attach();figure.colors(look);original.visible=false;
      onVisible(true,null,true);
      window.dispatchEvent(new Event('inkpaw-desk-art'));
    }
    function select(id,state){
      look=state;
      if(id!=='inkpaw'){
        if(selected){selected=false;restoreDesk();figure?.dispose();figure=null;original.visible=true;onVisible(false);}
        painted ??= K.createPaintedPet(head,body,original,hats,collar,onVisible);
        painted.select(id,state);return;
      }
      if(selected && (figure || load)){figure?.colors(state);return;}
      selected=true;painted?.select('',state);
      original.visible=false;onVisible(true,null,true);
      if(!load)load=loadFigure().then(scene=>{
        if(disposed || !selected)return;
        figure=buildFigure(scene,body,hats,collar);activate();
      }).catch(error=>{
        console.error('墨爪全身模型加载失败',error);
        if(selected){original.visible=true;onVisible(false);}
      }).finally(()=>{load=null;});
    }
    const api={select,fitPhones(group){figure?.fitPhones(group);},resetMotion(){if(selected)figure?.resetMotion();},fitHeadwear(){if(selected)figure?.fitHeadwear();},gestureDuration:name=>selected && figure?.gestureDuration(name),angerScreenBounds:()=>selected && figure?.angerScreenBounds(),seatedPad(side,out){return selected && figure?.seatedPad(side,out);},dispose(){disposed=true;if(selected)restoreDesk();figure?.dispose();painted?.dispose();},
      get mesh(){return selected?figure?.root:painted?.mesh;},
      get id(){return selected?'inkpaw':painted?.id;},
      get pending(){return selected?load:painted?.pending;},
      get hasFloorPose(){return selected || K.hasRestDrawing(painted?.id);},
      get hasSidePose(){return selected || K.hasSideRest(painted?.id);},
      // The GLB includes every rest pose. Only the painted renderer streams cels.
      prepareRest(){return selected?load:painted?.prepareRest();},
      prepareSide(){return selected?load:painted?.prepareSide();},
      get rolling(){return selected?figure?.rolling || 0:painted?.rolling;},
      get hitMeshes(){return selected?figure?.surfaces:painted?.hitMeshes;},
      get attachmentAnchors(){return selected?null:painted?.attachmentAnchors;}};
    for(const name of ['animate','outerKeyLoad','fitGarment','foldingPaw','playPad','mouthPosition','restPaw',
      'turnFrame','eyeCenter','groomContact','tailImpact','speechAnchor','angerLandmarks','screenBounds','hitRegion'])
      api[name]=(...args)=>selected?figure?.[name]?.(...args):painted?.[name](...args);
    return api;
  };
})();
