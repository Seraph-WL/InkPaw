// Seated whale girl. Her hands, crossed legs, hair and two sets of fins have
// their own Blender skeleton. Only the desk, timing and attachment API are shared.
'use strict';
(() => {
  const {V,clamp,smooth,approach}=K;
  const Q=()=>new THREE.Quaternion();
  const M=()=>new THREE.Matrix4();
  const vertical=V(0,1,0);
  const sin=Math.sin,cos=Math.cos,pi=Math.PI;
  const pulse=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t));

  // Read Blue's editable Blender clips. Every keyed joint uses its local
  // rotation. A hand gesture also supplies the goal for the live reach solver.
  function gestures(rig,req,rest){
    const clips=new Map(),joints=new Map();
    for(const [name,{duration,tracks}] of Object.entries(rig.userData.inkpawActions)){
      const channels=Object.entries(tracks).map(([joint,track])=>{
        const bone=req(joint);
        if(!joints.has(bone))joints.set(bone,{q:Q(),from:Q()});
        return {q:joints.get(bone).q,angle:track.angle,beats:track.beats,axis:V().fromArray(track.axis)};
      });
      clips.set(name,{duration,channels});
    }
    let last=null,changed=-Infinity;
    function sample(f){
      const busy=f.paws.L.down || f.paws.R.down || f.state.mouseDown || f.lie>.03 || f.space>.01;
      const act=!busy && clips.has(f.state.act?.kind)?f.state.act:null;
      if(!act && !last && changed===-Infinity)return;
      if(last!==act){
        for(const {q,from} of joints.values())from.copy(q);
        changed=f.t-f.dt;
        last=act;
      }
      for(const {q} of joints.values())q.identity();
      if(act){
        const age=f.t-act.t0;
        for(const {q,axis,angle,beats} of clips.get(act.kind).channels){
          let k=0;
          while(k+4<beats.length && age>beats[k+2])k+=2;
          const u=smooth(beats[k],beats[k+2],age);
          // Blender normalizes the interpolated quaternion components.
          const a=angle*beats[k+1]*.5,b=angle*beats[k+3]*.5;
          const r=sin(a)*(1-u)+sin(b)*u;
          q.set(axis.x*r,axis.y*r,axis.z*r,cos(a)*(1-u)+cos(b)*u).normalize();
        }
      }
      const fade=1-smooth(0,.18,f.t-changed);
      if(fade)for(const {q,from} of joints.values())q.slerp(from,fade);
      else if(!act)changed=-Infinity;
    }
    return {
      sample,
      reset(){last=null;changed=-Infinity;for(const {q,from} of joints.values()){q.identity();from.identity();}},
      duration:name=>clips.get(name)?.duration,
      lifting:()=>last?.kind==='inkpawLift',
      apply(bone){
        const motion=joints.get(bone);
        if(motion)bone.quaternion.multiply(motion.q);
      },
      rotate(q,bone){
        const r=rest.get(bone);
        q.multiply(r.world).multiply(joints.get(bone).q).multiply(r.inv);
      }
    };
  }

  // The atlas holds the broad washes. A thin blue rim follows the animated
  // normal so the edges between overlapping locks remain legible on a turn.
  function paint(mat,rim,feel){
    const swatch=new THREE.Vector4(0,0,0,0);
    const varying='varying vec3 blueNormal; varying vec3 bluePoint;\n';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.blueColor={value:swatch};
      shader.uniforms.blueFeel={value:feel};
      shader.vertexShader=varying+shader.vertexShader.replace(
        '#include <skinbase_vertex>',`#include <skinbase_vertex>
        #ifndef USE_ENVMAP
          #include <beginnormal_vertex>
          #include <skinnormal_vertex>
          #include <defaultnormal_vertex>
        #endif
        bluePoint=position;
        blueNormal=normalize(transformedNormal);`);
      shader.fragmentShader=varying+'uniform vec4 blueColor; uniform vec2 blueFeel;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
          vec3 n=normalize(blueNormal);
          vec3 ink=diffuseColor.rgb;
          float light=max(max(ink.r,ink.g),ink.b);
          if(blueColor.a>3.5){
            // Mary Jane toe caps, straps and studs have separate atlas
            // islands. Preserve the white inset, ruffled sock and sole.
            float island=floor(vUv.x*8.)+8.*floor((1.-vUv.y)*5.);
            if(island==18.)ink=blueColor.rgb*clamp(1.92*light,.12,1.12);
            if(island==8.)ink=(blueColor.a>4.5?vec3(.98,.68,.21):vec3(.49,.24,.14))*clamp(light*2.6,.40,1.2);
            if(island==16.)ink=vec3(1.,.76,.32)*light;
          }else if(blueColor.a>2.5){
            // A navy ribbon needs its highlights lifted before a dye change.
            ink=blueColor.rgb*clamp(light*2.42,.35,1.2);
          }else if(blueColor.a>1.5){
            ink=blueColor.rgb*light;
          }else if(blueColor.a>.5){
            // Preserve white glints and reflected light in the iris.
            float sheen=.73*smoothstep(.47,.93,ink.g);
            vec3 dye=mix(blueColor.rgb*light,vec3(1.),sheen);
            ink=mix(dye,ink,smoothstep(.64,.91,ink.r));
          }
          float glow=blueFeel.x*smoothstep(.25,.36,bluePoint.z);
          vec2 cheek=(vec2(abs(bluePoint.x),bluePoint.y)-vec2(.216,1.37))/vec2(.142,.075);
          ink=mix(ink,vec3(1.,.52,.59),glow*exp(-dot(cheek,cheek)));
          // Preserve the painted light on the lit side. A cool fold on
          // fabric and a warm turn on skin share one feathered boundary.
          float sun=dot(n,vec3(-.36,.68,.64));
          float shade=1.-smoothstep(-.21,.13,sun);
          float warm=smoothstep(.012,.113,ink.r-ink.b);
          vec3 tint=mix(vec3(.78,.79,.95),vec3(1.,.79,.81),warm);
          ink=mix(ink,ink*tint,shade*blueFeel.y);
          float edge=(1.-smoothstep(.08,.278,abs(n.z)))*${rim.toFixed(3)};
          diffuseColor.rgb=mix(ink,vec3(.065,.085,.227),edge);`);
    };
    mat.customProgramCacheKey=()=> 'whale brush '+rim;
    mat.needsUpdate=true;
    return swatch;
  }

  // The outer sticker follows the whole character. A narrow inverted hull
  // keeps the original ink seams at the wrists, ribbon, cuffs and hem.
  function seams(surfaces,materials){
    const garment=surfaces[0]?.userData.outfit;
    const rain=garment==='raincoat',stroke={value:0},size=new THREE.Vector2();
    const ink=new THREE.MeshBasicMaterial({color:garment?'#2f2631':'#151938',side:THREE.BackSide,
      skinning:true,morphTargets:true,polygonOffset:true,polygonOffsetFactor:.92,polygonOffsetUnits:2});
    materials.add(ink);
    ink.onBeforeCompile=shader=>{
      if(rain){
        shader.uniforms.blueStroke=stroke;
        shader.vertexShader='uniform float blueStroke;\n'+shader.vertexShader;
      }
      shader.vertexShader=shader.vertexShader.replace('#include <skinbase_vertex>',`#include <skinbase_vertex>
        #ifndef USE_ENVMAP
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #endif`).replace('#include <skinning_vertex>',`#include <skinning_vertex>
          float depth=projectionMatrix[2][3]<0.?-(modelViewMatrix*vec4(transformed,1.)).z:1.;
          transformed+=normalize(objectNormal)*${rain?'blueStroke*depth/projectionMatrix[1][1]':'.0059'};`);
    };
    ink.customProgramCacheKey=()=> 'blue seam '+(garment||'native');
    const edges=[];
    for(const mesh of surfaces){
      if(!garment && !/^(Hair|Crest|Fluke|Hand|Sleeve|Bib|Necktie|Apron|Embroidered|Mary Jane)/.test(mesh.name))continue;
      const hull=new THREE.SkinnedMesh(mesh.geometry,ink);
      hull.name=mesh.name+' • seam';
      if(rain)hull.onBeforeRender=renderer=>{stroke.value=2*1.5/renderer.getSize(size).y;};
      hull.frustumCulled=false;
      hull.raycast=()=>{};
      hull.bind(mesh.skeleton,mesh.bindMatrix);
      hull.morphTargetInfluences=mesh.morphTargetInfluences;
      hull.matrixAutoUpdate=false;
      hull.matrix.copy(mesh.matrix);
      mesh.parent.add(hull);
      edges.push({mesh,hull});
    }
    function sync(){for(const {mesh,hull} of edges)hull.visible=mesh.visible;}
    sync.material=ink;
    return sync;
  }

  K.buildBlueFigure=(scene,body,hats,collar)=>{
    const root=new THREE.Group();
    root.name='InkPawFullFigure';
    root.add(scene);
    root.updateMatrixWorld(true);
    const inks=new Map(),feel=new THREE.Vector2(0,.43),faceFeel=new THREE.Vector2(0,feel.y*.62),eyeFeel=new THREE.Vector2();
    const nodes=new Map(),surfaces=[],bones=[],rest=new Map(),textures=new Set(),materials=new Set();
    scene.traverse(node=>{
      if(node.userData.name)node.name=node.userData.name;
      if(node.isMesh)surfaces.push(node);
      else nodes.set(node.name,node);
      if(node.isBone){
        bones.push(node);
        const world=node.getWorldQuaternion(Q());
        rest.set(node,{p:node.position.clone(),q:node.quaternion.clone(),at:node.getWorldPosition(V()),
          world,inv:world.clone().invert()});
      }
    });
    for(const mesh of surfaces){
      if(nodes.has(mesh.name))mesh.name+=' Mesh';
      nodes.set(mesh.name,mesh);
      mesh.frustumCulled=false;
      mesh.geometry.boundingBox=null;
      mesh.geometry.computeBoundingSphere();
      mesh.geometry.boundingSphere.radius+=3;
      const mat=mesh.material;
      materials.add(mat);
      mat.map.encoding=THREE.LinearEncoding;
      textures.add(mat.map);
      const copy=mesh.material=mat.clone();
      materials.add(copy);
      if(!/^(Eye|Mouth|Lashes)/.test(mesh.name)){
        const rim=mesh.name.startsWith('Iris')?0:/^(Face|Hand|Arm|Leg)/.test(mesh.name)?.68:.97;
        inks.set(mesh,paint(copy,rim,mesh.name==='Face'?faceFeel:rim?feel:eyeFeel));
      }
    }
    const req=name=>{
      const o=nodes.get(name);
      if(!o)throw Error('Missing whale girl joint or mesh '+name);
      return o;
    };
    const rig=req('BlueRig'),head=req('Head'),chest=req('Chest'),neck=req('Neck');
    const spine=req('Spine'),pelvis=req('Pelvis'),crown=req('Mount.Crown'),crest=req('Crest');
    const eyePin=req('Mark.Eyes'),mouth=req('Mark.Mouth'),bib=req('Mount.Bib'),band=req('Mount.Collar');
    const fluke=req('Fluke'),tailTip=req('TailContact');
    const gesture=gestures(rig,req,rest);
    const tail=Array.from({length:7},(_,i)=>req('Tail.0'+(i+1)));
    const tailBind=[...tail,fluke].map(node=>rest.get(node).at);
    const tailLengths=tail.map((_,i)=>tailBind[i].distanceTo(tailBind[i+1]));
    const tipOffset=tailTip.getWorldPosition(V()).sub(tailBind.at(-1));
    const syncInk=seams(surfaces,materials);
    let disposeOutline=K.figureOutline(rig,surfaces);
    const neutral=Q(),angles=new THREE.Euler(),q1=Q(),q2=Q(),q3=Q();
    const p1=V(),p2=V(),p4=V(),unit=V(1,1,1);
    const inverse=M(),matrix=M();
    const seat=V(.19,.02,-.635),base=V(),turn=Q();
    const limbs=['R','L'].map((suffix,i)=>{
      const joint=name=>req(name+'.'+suffix);
      const upper=joint('ForeUpper'),lower=joint('ForeLower'),hand=joint('Hand');
      const toe=joint('ToeContact'),index=joint('Index');
      return {
        sign:i?1:-1,side:i?'R':'L',suffix,upper,lower,hand,toe,index,
        hinge:joint('ElbowFold'),clavicle:joint('Clavicle'),heel:joint('Heel'),
        digits:['Thumb','Index','Middle','Ring','Little'].map(joint),
        roots:rest.get(index).at.clone().sub(rest.get(hand).at),
        offset:toe.getWorldPosition(V()).sub(rest.get(index).at),
        a:rest.get(lower).at.distanceTo(rest.get(upper).at),
        b:rest.get(hand).at.distanceTo(rest.get(lower).at),
        eye:joint('Eye'),iris:joint('Iris'),lashes:joint('Lashes'),ear:joint('Ear'),
        padHome:toe.position.clone(),returningKey:null,
        goal:V(),home:V(),last:V(),from:V(),orientation:Q(),fromQ:Q(),current:Q(),
        shoulderLead:V(),pat:0,plant:0,overFin:0,mode:'home',brush:0,aim:0,fromWake:false,fromTap:false,fromMouse:false,fromFace:false,age:1,key:null,strike:null,mouse:0,grip:0,press:0,fold:0,twist:0,perch:1
      };
    });
    const handOf=side=>limbs[side==='L'?0:1];
    const shade=K.contactShade(root,[
      [pelvis,.377,.945,.39],...limbs.map(l=>[l.heel,.014,.256,.34]),
      ...limbs.map((l,i)=>[l.toe,.016,.188,.31,K.keyboard.shadePaws[i]]),
      [tailTip,.01,.25,.20,K.keyboard.shadePaws[2]]
    ]);
    const position=(node,out)=>{node.getWorldPosition(out);return true;};
    const euler=(q,x,y,z)=>q.setFromEuler(angles.set(x,y,z,'YXZ'));
    function restore(){
      for(const b of bones){
        const r=rest.get(b);
        b.matrixAutoUpdate=true;
        b.position.copy(r.p);
        b.quaternion.copy(r.q);
        b.scale.setScalar(1);
      }
    }
    function turnJoint(b,x,y,z){
      const r=rest.get(b);
      b.quaternion.copy(r.q).multiply(r.inv).multiply(euler(q3,x,y,z)).multiply(r.world);
      gesture.apply(b);
    }
    function offset(b,x,y,z){
      b.position.add(p4.set(x,y,z).applyQuaternion(rest.get(b.parent).inv));
    }
    // The upper arm carries a small reach extension. Compose in desk space,
    // then remove the parent's matrix so that the palm and digits stay rigid.
    function place(b,at,delta,scale=unit){
      b.parent.updateWorldMatrix(true,false);
      matrix.compose(at,q3.copy(delta).multiply(rest.get(b).world),scale);
      b.matrixAutoUpdate=false;
      b.matrix.copy(inverse.copy(b.parent.matrixWorld).invert()).multiply(matrix);
      b.matrixWorldNeedsUpdate=true;
    }
    function morph(mesh,key,value){
      const id=mesh.morphTargetDictionary?.[key];
      if(id!==undefined)mesh.morphTargetInfluences[id]=clamp(value,-1,1);
    }
    function socket(name,bone,p){
      const node=new THREE.Group();
      node.name='Mount.'+name;
      node.position.copy(bone.worldToLocal(p.clone()));
      node.quaternion.copy(rest.get(bone).inv);
      bone.add(node);
      return node;
    }
    const attachmentAnchors={
      head:socket('Head',head,V(0,1.743,.06)),
      body:socket('Body',chest,V(0,0,.06)),
      leftEar:socket('RightFin',limbs[0].ear,rest.get(limbs[0].ear).at),
      rightEar:socket('LeftFin',limbs[1].ear,rest.get(limbs[1].ear).at),
      tail:socket('TailTip',fluke,tailTip.getWorldPosition(V()))
    };
    const eyewearMount=socket('Eyewear',head,eyePin.getWorldPosition(V()));
    const preserve=node=>({node,p:node.position.clone(),q:node.quaternion.clone(),s:node.scale.clone()});
    const hatHomes=Object.values(hats).map(preserve),collarHome=preserve(collar);
    let look,previous,initialized=false,yaw=0,lead=0,roll=0,lean=0,forward=0,grip=0;
    // The fingers can change direction instantly between keys. Let the
    // ribcage keep its momentum, including when the other arm takes over.
    const balance=new K.Spring(V(),2.05,.98),load=V();
    const keyLean=new K.Spring(0,7.2,.96);
    let seatedGesture=null,invite=0,temper=0,fists=0;
    let tracking=0,focusX=0,focusY=0,wakeReach=0,blink=0,jaw=0,wear=0,reach=0,wipe=0,nap=0,restDepth=0,ready=0,linger=0;
    let hairYaw=0,hairPitch=0,tailWag=0,lastDress=null;
    let stretchAge=0,stretchSide=0,coverMouth=0;
    // Keep inertia in the head frame. A camera orbit or a seated pivot
    // must never throw the ends of the hair across her face.
    const hairMotion=new K.Spring(V(),2.12,.78),hairAim=V(),hairLag=V();
    // She extends one wrist first, then lets that arm descend last.
    const armReach=s=>reach-s*.46*reach*(1-reach);
    function mount(node,anchor,delta,localRotation,size){
      const bone=anchor.parent;
      bone.getWorldQuaternion(q1).multiply(rest.get(bone).inv);
      anchor.getWorldPosition(p2).add(p1.copy(delta).applyQuaternion(q1));
      node.parent.updateWorldMatrix(true,false);
      node.position.copy(node.parent.worldToLocal(p2));
      node.parent.getWorldQuaternion(q2);
      node.quaternion.copy(q2.invert()).multiply(q1).multiply(localRotation);
      node.parent.getWorldScale(p1);
      node.scale.set(size/p1.x,size/p1.y,size/p1.z);
    }
    const mountDelta=V();
    function fitHeadwear(){
      const scale=head.scale.x;
      let hat=false;
      for(const {node,p,q} of hatHomes)if(node.visible){
        const clip=node.userData.clip || node===hats.sakura;
        hat||=!clip;
        // Fit the three tallest pieces on a large custom head. Keep
        // their bases seated and shorten the initial drop onto the hair.
        const tall=node===hats.pudding || node===hats.sprout || node===hats.xmas;
        const fit=tall?smooth(1.045,1.20,scale):0;
        mountDelta.set(p.x+.065*wear,p.y-.4+(.054-.039*fit)*wear+K.cat.outfit.lift,p.z+.06*wear);
        if(clip){mountDelta.y-=.096;mountDelta.z+=.25;}
        const size=clip?scale:Math.min(1,scale)*(1-fit*(node===hats.pudding?.228:.128));
        const paired=K.cat.outfit.paired;
        if(paired){
          if(clip){mountDelta.x-=0.03;mountDelta.y-=0.04;mountDelta.z+=0.023;}
          else{mountDelta.x+=0.062;mountDelta.z-=0.052;}
        }
        mount(node,crown,mountDelta.multiplyScalar(scale),q,.94*size*(paired?(clip?0.88:0.93):1));
      }
      crest.scale.setScalar(hat && !K.cat.outfit.peeking ? .035:1);
    }
    let phones=null;
    function fitPhones(group){
      phones=group;
      // Seat the headband on the hair, just behind the little fluke.
      if(group.userData.coat!=='deepseekChan')group.userData.fit('deepseekChan',.572,.657);
      mount(group,eyePin,mountDelta.set(0,-.008,-.32).multiplyScalar(head.scale.x),neutral,1.13*head.scale.x);
    }
    const dye=new THREE.Color();
    function tint(mesh,color,kind=2){
      const value=inks.get(mesh);
      if(!color)value.w=0;
      else{
        dye.set(color);
        value.set(dye.r,dye.g,dye.b,kind);
      }
    }
    const originalDress=new Set(['Skirt','Bodice','Sleeve.L','Sleeve.R','Bib','Apron','Necktie',
      'Embroidered bowl','Wheat pocket','Sailor braid'].map(req));
    const clothes=new Map(),coveredArms=new Map();
    let outfit,garment,hitSurfaces=surfaces;
    function fitArmholes(){
      // Keep the original elbow rings and weights through the cuff.
      // The hidden shoulder cap would otherwise peek through a raised
      // sleeve when the clavicle turns away from the upper arm.
      for(const {suffix,upper,lower} of limbs){
        const arm=req('Arm.'+suffix);
        if(garment && !coveredArms.has(arm)){
          const bare=arm.geometry,short=bare.clone(),keep=[];
          const start=rest.get(upper).at,axis=V().subVectors(rest.get(lower).at,start);
          const cutoff=.5*axis.lengthSq();
          const visible=i=>p1.fromBufferAttribute(bare.attributes.position,i).sub(start).dot(axis)>cutoff;
          const indices=bare.index.array;
          for(let i=0;i<indices.length;i+=3){
            const a=indices[i],b=indices[i+1],c=indices[i+2];
            if(visible(a)||visible(b)||visible(c))keep.push(a,b,c);
          }
          short.setIndex(keep);
          coveredArms.set(arm,{bare,short});
        }
        const pattern=coveredArms.get(arm);
        if(pattern){
          if(!garment && arm.geometry===pattern.short)pattern.short.dispose();
          arm.geometry=garment?pattern.short:pattern.bare;
        }
      }
    }
    function tailor(id){
      const suit=K.createBlueOutfit(id,req);
      materials.add(suit.material);textures.add(suit.map);
      paint(suit.material,.67,feel);
      for(const piece of suit.meshes){
        morph(piece,'Girth',((look?.figureShape?.girth??1)-1)/.18);
        rig.add(piece);surfaces.push(piece);
      }
      suit.sync=seams(suit.meshes,materials);
      clothes.set(id,suit);
      // The outline caches both joint bounds and mask membership.
      // Refresh it once per cut, never on a switch to an existing dress.
      disposeOutline();
      disposeOutline=K.figureOutline(rig,surfaces);
      return suit;
    }
    function dress(type){
      if(type===outfit)return;
      outfit=type;
      const id=type==='shop-sweater'?'sweater':type==='shop-raincoat'?'raincoat':null;
      // The coloured panels and their ink hulls share geometry. Both
      // are now off the body, but their skeleton still drives the face,
      // hair and hands. Keep the cut for the next visit to the wardrobe.
      if(garment){
        for(const mesh of garment.meshes)mesh.geometry.dispose();
        garment.sync.material.dispose();garment.material.dispose();garment.map.dispose();
      }
      garment=id?(clothes.get(id)||tailor(id)):null;
      garment?.prepare();
      fitArmholes();
      for(const suit of clothes.values()){
        for(const mesh of suit.meshes)mesh.visible=garment===suit;
        suit.sync();
      }
      for(const part of originalDress)part.visible=!garment;
      hitSurfaces=surfaces.filter(m=>m.userData.outfit?m.userData.outfit===id:!garment || !originalDress.has(m));
      for(const side of ['L','R'])tint(req('Mary Jane.'+side),
        id==='sweater'?'#974e30':id==='raincoat'?'#28376b':null,id==='raincoat'?5:4);
      const green=type==='shop-apron',sailor=type==='shop-sailor';
      // One skinned dress from collar to hem. Swap the complete textile
      // set, including the back and cuffs, on the existing joint weights.
      const fabric=green?'#456a55':sailor?'#264774':null;
      for(const part of ['Skirt','Bodice','Sleeve.L','Sleeve.R'])tint(req(part),fabric,3);
      tint(req('Bib'),green?'#83a983':sailor?'#fdebca':null);
      tint(req('Apron'),green?'#7fa27f':sailor?'#7199b5':null);
      tint(req('Necktie'),sailor?'#de735c':green?'#f2c36c':null,3);
      req('Embroidered bowl').visible=!garment && !green && !sailor;
      req('Wheat pocket').visible=green;
      req('Sailor braid').visible=sailor;
      syncInk();
    }
    dress('');
    // The optional colour is a small stone at the centre of the bow
    // or the sweater collar. Only a scarf, ruff or badge uses the neck mount.
    let pin;
    function fitNeckwear(){
      const {neck}=K.cat.outfit.slots;
      const tuck=garment?.fit(nap,jaw)||0;
      const tied=collar.visible && neck!=='office';
      req('Necktie').visible=!garment && !tied;
      if(collar.visible){
        const offset=garment?mountDelta.set(0,(tied?.042:.015)-tuck,tied?.074:.084):
          mountDelta.set(0,tied?-.028:-.064,tied?.095:.055);
        mount(collar,band,offset,neutral,tied?(garment?.71:.77):.69);
      }
      if(pin)pin.visible=neck==='collar';
      if(neck!=='collar')return;
      if(!pin){
        pin=new THREE.Group();pin.name='Blue bow pin';root.add(pin);
        const gem=new THREE.SphereGeometry(1,16,10);
        for(const [color,size,z] of [['#30253a',.045,0],['#fbd180',.040,.006],['#fff',.031,.013],['#ffeed1',.008,.021]]){
          const metal=new THREE.MeshBasicMaterial({color});
          const part=new THREE.Mesh(gem,metal);
          materials.add(metal);pin.add(part);
          part.scale.set(size,size*.96,Math.min(size*.5,.010));part.position.z=z;
        }
        pin.children[3].position.set(-.011,.011,.021);
      }
      pin.children[2].material.color.copy(collar.children[0].material.color);
      mount(pin,bib,garment?mountDelta.set(0,.184-tuck,-.076):mountDelta.set(0,.13,.042),neutral,garment?.81:1);
    }
    function fitGarment(group){
      const item=group.children[0];
      if(!item)return false;
      dress(item.name);
      if(item.name==='shop-postalBrooch'){
        mount(group,bib,mountDelta.set(.018,-.027,0),neutral,.87);
      }else{
        // The desk's shared product model is only a placeholder. All
        // visible cloth is bound to the current figure.
        for(const layer of item.children)layer.visible=false;
        lastDress=item;
      }
      return true;
    }
    function colors(state){
      look=state;
      const custom=state.fur && state.fur!==state.baseFur;
      for(const mesh of surfaces){
        morph(mesh,'Girth',((look?.figureShape?.girth??1)-1)/.18);
        if(/^(Hair|Temple|Crest|Tail|Fluke)/.test(mesh.name))tint(mesh,custom?state.fur:null,1);
      }
      for(const [i,l] of limbs.entries())tint(l.iris,state.retint?.[i]?state.eyes[i]:null,1);
    }

    // At rest the hands open to either side, revealing the crossed ankles.
    // While typing they stay close to the rear edge between keystrokes.
    const perch=V();
    function support(l,out){
      out.set(seat.x+l.sign*.614,K.keyboard.group.position.y+.005,.135);
      if(K.keyboard.group.visible){
        K.keyboard.rearLip(out.x,out);
        out.z-=.024;
      }
      return out.lerp(perch.set(seat.x+l.sign*.813,.503,.007),1-ready);
    }
    // Only the clock and inventory are shared with the animals. The
    // seated character drinks from a cup and pinches one shrimp at a time.
    let dish,meal,stowing;
    function clearMeal(){
      if(!dish)return;
      dish.visible=false;
      K.scene.remove(dish);
      meal.dispose();
      dish=meal=null;
    }
    function finishMeal(){
      // A missing desk cup may have returned by the next serving.
      if(dish?.userData.kind==='water')clearMeal();
      else if(dish)dish.visible=false;
    }
    function graspRotation(target,lift){
      return euler(target,.324-1.289*lift,1.211+.659*lift,-.41+.711*lift);
    }
    const graspInverse=graspRotation(Q(),0).invert();
    const dining={weight:0,raise:0,across:0,reach:0,glance:0,contact:0,carry:0,chew:0,swallow:0,
      lip:V(),rim:V(),pick:V(),bite:V(),fingers:V()};
    function sampleMeal(f){
      const sc=f.state.scene;
      const feeding=sc?.floor && (sc.kind==='snack'||sc.kind==='drink');
      const m=dining;
      if(!feeding && m.weight && f.state.lying?.up){
        // A live key cancels the serving immediately. Set the cup down
        // with both hands before passing the queued key to the index.
        const from=stowing??={...m,start:f.t-f.dt};
        const t=f.t-from.start;
        const held=!!meal?.at;
        const lower=1-smooth(.008,held?.213:.257,t);
        const setDown=held && (from.across>.001 || from.raise>.001);
        const handoff=setDown?.308:from.raise>0?.254:.016;
        const release=1-smooth(handoff,setDown?.478:handoff+.149,t);
        m.across=from.across*(1-smooth(.072,.305,t));
        m.reach=held?from.weight*release*(1-m.across):0;
        m.glance=Math.max(from.glance*release,m.reach);
        m.raise=from.raise*lower;
        m.weight=from.weight*release;
        m.carry=from.carry*(1-smooth(0,.186,t));
        m.pinch=(from.pinch||0)*(1-smooth(.172,.242,t));
        m.contact=from.contact*(1-smooth(0,.089,t));
        m.chew=from.chew*(1-smooth(0,.106,t));
        m.swallow=from.swallow*(1-smooth(0,.144,t));
        m.ripple=-1;
        if(!m.water)m.progress=K.mix(from.progress,Math.ceil(2*from.progress)/2,smooth(0,.094,t));
        return;
      }
      stowing=null;
      m.weight=m.raise=m.contact=m.carry=m.chew=m.swallow=m.across=m.reach=m.glance=0;
      if(!feeding){finishMeal();return;}
      const water=m.water=sc.kind==='drink';
      const kind=water?'water':'krill';
      if(!dish || dish.userData.kind!==kind){
        clearMeal();
        // A personal tumbler is only needed if there is no desk cup
        // (hidden by the owner, or still missing after a spill).
        if(water && !f.state.cupFall && !f.state.cupBackAt){
          meal=K.cup.pickUp();
          if(meal)f.state.cupV=0;
        }
        meal??=K.shopItems.blueServing(kind);
        dish=meal.dish;K.scene.add(dish);
      }
      const age=sc.readyAt==null?-1:f.t-sc.readyAt;
      const left=sc.dur-(f.t-sc.t0);
      m.weight=smooth(.02,.76,f.lie)*smooth(.05,.61,left);
      m.raise=smooth(.01,water?.615:.416,age)*smooth(.57,1.12,left);
      if(meal.at){
        // Look left before reaching. First collect the handle with the
        // near hand, then bring the cup in to meet the supporting hand.
        m.weight=smooth(.012,.49,f.lie)*smooth(.057,.31,left);
        m.across=smooth(.52,1.11,f.lie+.8*Math.max(age,0))*smooth(.315,.867,left);
        m.reach=m.weight*(1-m.across);
        m.glance=smooth(.11,.61,f.t-sc.t0)*(1-m.across)*smooth(.10,.43,left);
      }
      const elapsed=age-K.shopItems.firstBite,step=water?1.114:1.517;
      const count=water?3:2;
      let taken=0;
      m.ripple=-1;
      for(let i=0;i<count;i++){
        const dt=elapsed-i*step;
        const swallow=water?.365:.507;
        m.swallow+=pulse(dt,swallow-.08,swallow+.054,swallow+.13,swallow+.33);
        if(water){
          m.contact+=pulse(dt,-.27,0,.32,.66);
          if(dt>=0 && dt<.38)m.ripple=dt/.38;
        }else{
          m.contact+=pulse(dt,-.219,-.014,.058,.224);
          m.chew+=.19*pulse(dt,.197,.29,.318,.411)+.127*pulse(dt,.39,.47,.51,.62);
        }
        taken+=smooth(0,water?.329:.166,dt);
      }
      m.progress=taken/count;
      if(!water){
        m.which=elapsed<.781 ? 0:1;
        m.select=smooth(.399,.901,elapsed);
        m.empty=smooth(1.843,2.382,elapsed);
        const dt=elapsed-step*m.which;
        m.carry=pulse(dt,-.582,-.015,.14,.758);
        m.pinch=pulse(dt,-.775,-.624,.096,.34);
      }
    }
    function shrimpOnPlate(out,i){
      return out.set(-.074+.116*i,-.014,-.015+.036*i);
    }
    function showMeal(t){
      if(!dish)return;
      const m=dining;
      if(!meal.at){
        const opacity=smooth(.22,.72,m.weight);
        dish.visible=opacity>.01;
        if(!m.weight)return;
        meal.fade(opacity);
      }
      mouth.getWorldPosition(m.lip);
      const r=m.raise;
      const y=K.keyboard.group.position.y+meal.depth;
      dish.userData.remaining=1-m.progress;
      if(meal.at){
        const {at,depth,lip}=meal;
        meal.pour(r,m.contact,m.progress,t);
        m.rim.copy(lip.position).applyQuaternion(dish.quaternion);
        p1.copy(m.lip).sub(m.rim);
        p1.z+=.014+.055*(1-m.contact);
        p1.y-=.003+.128*(1-m.contact);
        // Lift clear of the saucer before translating. Keep rising as
        // the other hand arrives, without a second dip to desk height.
        const a=m.across,sweep=Math.max(0,a-.036);
        const carry=(sweep<.08?sweep*sweep/.16:sweep-.04)/.924;
        const rise=.055*smooth(0,.078,a)+.108*smooth(.12,.958,a);
        dish.position.set(K.mix(at.x,seat.x,carry),at.y+depth+rise,
          K.mix(at.z,-.105,carry)+.109*sin(pi*carry)).lerp(p1,r);
        dish.position.z+=.172*sin(pi*r);
      }else if(m.water){
        // Tilt around the lower rim. At contact the water surface meets
        // the lip, staying level in world space as the cup rotates.
        const depth=.048+.075*m.progress;
        const angle=Math.atan2(depth-.007,.129)*m.contact;
        dish.rotation.x=-angle;
        m.rim.copy(meal.lip.position).applyQuaternion(dish.quaternion);
        p1.copy(m.lip).sub(m.rim);
        p1.z+=.014+.055*(1-m.contact);
        p1.y-=.003+.128*(1-m.contact);
        dish.position.set(seat.x,y,-.105).lerp(p1,r);
        dish.position.z+=.172*sin(pi*r);
        const {surface,ripple}=meal;
        surface.matrix.set(1,0,0,0, 0,1,-Math.tan(angle),-depth, 0,0,1,0, 0,0,0,1);
        surface.matrixWorldNeedsUpdate=true;
        ripple.visible=m.ripple>=0;
        if(ripple.visible){
          ripple.material.opacity=1-smooth(.36,1,m.ripple);
          ripple.scale.setScalar(.29+1.03*m.ripple);
        }
      }else{
        // The left hand supports a level saucer. The right fingers
        // lift the serving in a shallow arc clear of the rim and chin.
        dish.position.set(seat.x+.125,y+.693*r,-.124-.113*r);
        dish.updateWorldMatrix(true,false);
        dish.localToWorld(shrimpOnPlate(m.pick,m.select));
        m.bite.copy(m.lip);
        m.bite.x-=.022;
        m.bite.z+=.059;
        m.bite.y-=.042;
        m.fingers.lerpVectors(m.pick,m.bite,m.carry);
        const arc=sin(pi*m.carry);
        m.fingers.x-=.156*arc;
        m.fingers.z+=.118*arc;
        m.fingers.y+=.057*arc+.023*(1-m.carry)+.063*sin(pi*m.select)+.132*m.empty;
        m.fingers.x-=.193*m.empty;
        meal.items.forEach((food,i)=>{
          const portion=1-smooth(i,i+1,m.progress*2);
          food.visible=portion>.001;
          food.scale.setScalar(.39*portion);
          const carry=i===m.which?m.carry:0;
          shrimpOnPlate(food.position,i);
          food.rotation.set(-1.38,0,.38);
          if(i===m.which && carry>0){
            // Carry the same bite in the closing fingers all the way
            // to the lips. Only release it as the mouth closes.
            const turn=graspRotation(q1,carry).multiply(graspInverse);
            food.quaternion.premultiply(turn);
            food.position.set(0,-.023,0).applyQuaternion(turn)
              .add(m.fingers).lerp(m.lip,1-portion);
            dish.worldToLocal(food.position);
          }
        });
      }
    }

    const mouseCurl=[.642,.085,.068,.114,.312];
    // The flag runs across the bases of the four fingers. Turn the
    // knuckles upright and bring the thumb across from the far side.
    const flagGrip=euler(Q(),0,-pi/2,pi/2),fromGrip=flagGrip.clone().invert();
    const closeAngles=[.814,1.29,1.43,1.38,1.22];
    const flagHand=curlFingertips(limbs[0]);
    function curlFingertips(l){
      // The master has one knuckle joint per finger. Roll the distal
      // rings around the shaft in the posed palm frame, then store that
      // bend as a relative shape key in each finger's own bind frame.
      const hand=req('Hand.R Mesh'),g=hand.geometry;
      const {position,skinIndex}=g.attributes;
      const bend=new THREE.BufferAttribute(new Float32Array(position.count*3),3);
      bend.name='Flag grip';
      const point=V(),tip=V(),origin=rest.get(l.hand).at;
      for(let j=1;j<l.digits.length;j++){
        const digit=l.digits[j],base=rest.get(digit).at;
        const root=base.clone().sub(origin).multiplyScalar(300);
        const q=euler(Q(),closeAngles[j],-.026,0),undo=q.clone().invert();
        const axis=V(0,-15,j===4?29:j===1?40:j===2?41:38).applyQuaternion(q);
        for(let i=0;i<position.count;i++){
          if(hand.skeleton.bones[skinIndex.getX(i)]!==digit)continue;
          point.fromBufferAttribute(position,i).sub(base).multiplyScalar(300).applyQuaternion(q).add(root);
          const along=-22-point.y;
          const reach=smooth(-14,-2,along);
          if(!reach)continue;
          const radius=13.6+point.z-root.z-(point.y-root.y)*axis.z/axis.y;
          const arc=Math.max(0,along)/14;
          tip.copy(point);
          if(along>0)tip.y=-22-radius*sin(arc);
          tip.z=22+radius*cos(arc);
          tip.sub(point).applyQuaternion(undo).multiplyScalar(reach/300);
          bend.setXYZ(i,tip.x,tip.y,tip.z);
        }
      }
      g.morphTargetsRelative=true;
      (g.morphAttributes.position??=[]).push(bend);
      hand.updateMorphTargets();
      hand.material.morphTargets=true;hand.material.needsUpdate=true;
      const hull=rig.getObjectByName(hand.name+' • seam');
      hull.updateMorphTargets();hull.morphTargetInfluences=hand.morphTargetInfluences;
      return hand;
    }
    function fitFlag(group){
      const hand=limbs[0].hand;
      hand.getWorldQuaternion(q1).multiply(rest.get(hand).inv);
      group.quaternion.copy(q1).multiply(fromGrip);
      hand.getWorldPosition(group.position);
      group.position.add(p1.set(2,-22.8,23.4).multiplyScalar(1/300).applyQuaternion(q1));
    }
    const shoulder=V(),wrist=V(),elbow=V(),pole=V(),axis=V(),stretch=V();
    const upQ=Q(),lowQ=Q(),hingeQ=Q();
    // Pivot from a cross-legged seat. Static profile views use the
    // same clearance as a moving turn between the two resting poses.
    const pivotDepth=.247;
    function turnWeight(f){
      return Math.max(f.turn?.standing||0,smooth(.02,.21,Math.abs(sin(yaw/2))));
    }
    function wideShortcut(f){
      const h=f.paws.L;
      if(!f.space || h.key?.code!=='MetaRight')return 0;
      // The two hands bracket a full-width fluke on a number-pad layout.
      return smooth(.1,.22,K.keyboard.keyTop(h.key,p1).x)*smooth(.008,.115,finScale()-1)*
        (h.down?1:1-smooth(.04,.20,f.t-h.releasedAt));
    }
    function solveHand(l,f,side){
      const bracing=l.mode==='turn'?turnWeight(f):0;
      const handRest=bracing?(1-bracing)*(1-ready):l.perch*(1-l.aim);
      const s=l.sign;
      // Wrist orientation and finger flex both affect the pad's final position.
      // Subtract the posed offset so the index pad meets the target.
      const cup=l.mode==='face' && s<0 && !f.link.cover?.20*f.yawn:0;
      const eating=l.mode==='meal' && !dining.water && s<0;
      const pinch=eating?dining.weight:0;
      // Fit each finger to the curved shell independently of the meal grip.
      const hold=l.grip-l.mouse;
      // Curl the fingers at the same rate as the wrist rolls in.
      // On waking, a queued stroke can replace the pout mid-gesture.
      const fist=l.mode==='home'?fists*smooth(0,.26,l.age):0;
      const grasp=s<0 && l.mode==='face'?smooth(.08,.62,f.link.flag):0;
      if(s<0)morph(flagHand,'Flag grip',grasp);
      // Fan out from the index finger, which stays fixed on its target.
      const curlYaw=s*.026*l.fold;
      const fan=l.mode==='stretch'?smooth(.52,1,armReach(s)):0;
      const hook=K.mix(cup+1.39*fist+.48*l.brush+.32*l.fold+.13*hold+mouseCurl[1]*l.mouse+
        .055*l.press+.69*l.overFin+.19*pinch+.124*l.plant,closeAngles[1],grasp);
      for(let i=0;i<l.digits.length;i++){
        const angle=i===1?hook:(i===0?.12:.26+i*.038)*l.fold+cup*(i===0?.64:1.06)+
          (i===0?.87:1.39+.036*i)*fist+(i===0?.57:.75+.03*i)*l.brush+(i===0?.42:.50)*hold+
          mouseCurl[i]*l.mouse-(i>1?.58:.05)*l.press-(i>1?.30:0)*l.overFin;
        // Spread the load across the palm and the rounded fingertips.
        const tip=(i===2?.125:i===3?.076:0)*l.plant;
        const oppose=i===0 && eating?-.146*dining.pinch*dining.weight:0;
        let flex=angle+tip-(i===0?.068*pinch:i>1?(.235-.441*dining.carry)*pinch:0);
        const spread=i===0?s*(.30*hold+.18*l.mouse+.46*l.overFin+.24*fist)+oppose:curlYaw+s*.068*(i-1)*fan;
        if(grasp && i!==1)flex=K.mix(flex,closeAngles[i],grasp);
        turnJoint(l.digits[i],flex,spread,i===0?-1.57*grasp:0);
      }
      l.upper.getWorldPosition(shoulder);
      // As a steep strike rolls from pad to tip the point of support
      // travels around the rounded end, with the key fixed in world space.
      const roll=smooth(.20,.82,l.overFin);
      wrist.copy(l.offset);
      wrist.y+=.016*roll*roll;
      wrist.z+=.016*roll+.004*roll*(1-roll);
      // The back of the bent index knuckle brushes her cheek.
      if(l.brush){
        wrist.y+=.07*l.brush;
        wrist.z-=.104*l.brush;
      }
      if(roll || l.brush)l.toe.position.copy(wrist).applyQuaternion(rest.get(l.index).inv);
      else l.toe.position.copy(l.padHome);
      // A keystroke may take over while the fingers are still folded.
      // Match the full index rotation, including its residual sideways turn.
      wrist.applyQuaternion(euler(q1,hook,curlYaw,0)).add(l.roots)
        .applyQuaternion(l.orientation).negate().add(l.goal);
      // A far reach starts at the shoulder girdle. Share it between the
      // clavicle and arm so the sleeve stays on the moving shoulder.
      axis.subVectors(wrist,shoulder);
      // Lower the shoulder over a planted palm before straightening
      // the elbow. Keep the forearm at its rest length on each pivot.
      const span=axis.length();
      const stroke=l.mode==='key' || !!l.returningKey;
      const farKey=stroke?l.press*smooth(1.12,1.52,span):0;
      const carry=(.116-.078*l.press)*smooth(1.04,1.46,span)+.107*bracing*smooth(.97,1.21,span)+
        .24*farKey*smooth(1.20,1.78,span);
      if(carry || l.shoulderLead.lengthSq()>.000001){
        axis.setLength(carry).add(l.shoulderLead);
        // Move the upper arm in desk space. The inner edge of the
        // sleeve stays on the bodice during the long reach to Esc.
        if(stroke){
          shoulder.add(axis);
          axis.clampLength(0,.045);
        }
        l.clavicle.parent.getWorldQuaternion(q1).invert();
        l.clavicle.position.add(axis.applyQuaternion(q1));
        if(!stroke)l.upper.getWorldPosition(shoulder);
        axis.subVectors(wrist,shoulder);
      }
      const d=Math.max(.0001,axis.length());axis.multiplyScalar(1/d);
      const flex=.938+.046*bracing+.038*Math.max(l.grip,l.press)+.016*l.press*smooth(1.1,1.43,d);
      const factor=Math.max(1-.194*handRest,d/((l.a+l.b)*(.982*handRest+flex*(1-handRest))));
      const a=l.a*factor,b=l.b*factor;
      const along=clamp((a*a+d*d-b*b)/(2*d),-a,a);
      const height=Math.sqrt(Math.max(0,a*a-along*along));
      // Relax the elbows inwards when seated. The fingertips still lead
      // each reach and the upper arms clear the skirt on the way out.
      const room=smooth(1,1.09,look?.figureShape?.girth??1);
      const settle=handRest**3*(1-smooth(0,.10,f.space+grip))*(1-room);
      pole.set(s*(1.20-.49*l.fold+.91*nap-1.11*handRest-.17*settle),
        -1.23+1.08*nap,-.67+.97*l.fold+.61*nap-.41*handRest+.05*settle).applyQuaternion(turn);
      if(l.mode==='meal'){
        const reach=dining.weight*(1-(eating?smooth(.46,.954,wrist.y):smooth(.31,.781,wrist.y)));
        pole.lerp(p1.set(s*1.42,-.335,1.61),reach);
        if(s>0 && meal.at){
          const turn=smooth(.155,.42,meal.extra);
          pole.lerp(p1.set(1.52-.20*turn,-.81+.82*turn,-.47+1.25*turn),dining.reach);
        }
      }
      if(bracing)pole.addScaledVector(p1.set(s*.73,.12,.31).applyQuaternion(turn),bracing);
      // Leave space between the free elbow and the skirt on the
      // last, longer reach. The fingertips can rest in the same spot.
      if(s<0)pole.x-=.38*tracking*l.perch;
      if(s<0 && (l.mode==='face' || l.mode==='tap'))pole.x-=.42*(f.link.flag+f.link.pat);
      // The other arm stays beside the skirt during a sideways tap.
      if(l.mode==='home' && f.state.scene?.kind==='swat')
        pole.x+=s*.38*pulse(f.t-f.state.scene.t0,.035,.198,.59,.922);
      if(fist)pole.lerp(p1.set(s*.78,-1.75,1.12),fist);
      if(l.mode==='stretch')pole.lerp(p1.set(s*1.43,-1.14,1.42),reach);
      if(l.pat)pole.lerp(p1.set(-s*.23,-1.53,.69),l.pat);
      if(l.mode==='home' || l.mode==='key'){
        // Let the elbow follow the wrist around the hem on the rebound.
        const reaching=l.mode==='key'?1:l.returningKey?smooth(.21,.04,l.age):l.aim;
        const across=smooth(.76,.41,s*(wrist.x-base.x))*reaching;
        const free=s<0?1:.59*(1-grip)*(1-smooth(0,.42,f.space+f.thump));
        const hover=free*ready*(1-l.press)*(1-across);
        pole.addScaledVector(p1.set(s*1.25,0,.31),hover);
        pole.addScaledVector(p1.set(s*.91,.83,2.23),across);
      }
      if(s>0 && l.mode==='home' && f.space){
        // A hand leaving the lap has to clear the hem on its way to
        // the outside of the fluke, even when no modifier is held.
        const hem=.4*l.perch*smooth(.05,.25,finScale()-1);
        const sweep=Math.max(hem,wideShortcut(f))*pulse(f.space,.06,.255,.47,.66);
        pole.addScaledVector(p2.set(.42,.48,1.45),sweep);
      }
      pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,height);
      if(side && l.mode==='pillow')elbow.y+=(.103-elbow.y)*side;
      elbow.y=Math.max(.096+(l.sign>0?.56:.37)*smooth(.25,.6,f.space),elbow.y);
      // Straighten without locking the elbow or burying it in the ear fin.
      if(l.mode==='stretch'){
        const spread=armReach(s);
        elbow.lerp(p1.lerpVectors(shoulder,wrist,a/(a+b)),.73*spread);
        elbow.x+=s*.015*spread;
        elbow.z+=.07*spread;
      }
      if(l.mode==='home')elbow.x+=s*.073*smooth(0,.12,grip);
      // Draw the near elbow forward and in as the fluke swings past.
      if(s>0 && f.space){
        const clear=pulse(f.space,.012,.234,.393,.682);
        // Once the hand has passed the fluke the wrist can settle
        // without pulling the elbow straight up towards the shoulder.
        const beyond=stroke?smooth(1.01,1.42,wrist.z-base.z):0;
        const rise=Math.max(0,finScale()-1)*smooth(.53,.84,f.space)*(1-.76*beyond);
        // A long fluke crosses just below the elbow when the index
        // stays planted on an outer modifier.
        const outer=rise*l.overFin*smooth(.74,.96,wrist.x-base.x);
        elbow.x+=.23*outer-.056*clear;
        elbow.y+=.033*clear+.78*rise+.10*outer;
        elbow.z+=.076*clear+(.20+.17*wideShortcut(f))*rise+.12*outer;
      }
      const bound=rest.get(l.upper).at,mid=rest.get(l.lower).at,end=rest.get(l.hand).at;
      upQ.setFromUnitVectors(p1.subVectors(mid,bound).normalize().applyQuaternion(turn),
        p2.subVectors(elbow,shoulder).normalize()).multiply(turn);
      lowQ.setFromUnitVectors(p1.subVectors(end,mid).normalize().applyQuaternion(turn),
        p2.subVectors(wrist,elbow).normalize()).multiply(turn);
      // Supinate the forearm with the palm so the wrist stays round.
      if(Math.abs(l.twist)>.0001)lowQ.premultiply(q1.setFromAxisAngle(p2,l.twist));
      const radius=1+.18*Math.max(0,factor-1)*Math.max(l.press,l.grip);
      stretch.set(radius,elbow.distanceTo(shoulder)/l.a,radius);
      place(l.upper,shoulder,upQ,stretch);
      place(l.hinge,elbow,hingeQ.copy(upQ).slerp(lowQ,.5));
      place(l.lower,elbow,lowQ,stretch.set(radius,wrist.distanceTo(elbow)/l.b,radius));
      place(l.hand,wrist,l.orientation);
      // A real key can interrupt the gesture. Start from the fingertip.
      if(l.brush){
        l.last.copy(l.offset).applyQuaternion(rest.get(l.index).inv);
        l.index.localToWorld(l.last);
      }else l.last.copy(l.goal);
      l.current.copy(l.orientation);
    }

    const faceDelta=Q(),lookAt=V();
    function facePoint(out,x,y,z){
      eyePin.getWorldPosition(out);
      head.getWorldQuaternion(faceDelta).multiply(rest.get(head).inv);
      return out.add(p1.set(x,y,z).multiplyScalar(head.scale.x).applyQuaternion(faceDelta));
    }
    function washAt(out,u){
      const pass=sin(pi*smooth(.18,.84,u)*3);
      // The hand stays the same size when a custom head scales.
      const depth=-.005-.014*pass-.008*Math.min(0,pass)**2-.036*(head.scale.x-1.018);
      return facePoint(out,.18+.058*pass,-.095+.026*pass,depth);
    }
    // Evaluate FK through the raised left arm in the current shoulder frame.
    // Keep a live target when a keystroke interrupts the wave halfway up.
    function waveAt(l,goal,q,amount){
      const joint=b=>rest.get(b).at;
      l.upper.getWorldPosition(shoulder);
      l.clavicle.getWorldQuaternion(q).multiply(rest.get(l.clavicle).inv);
      gesture.rotate(q,l.upper);
      shoulder.add(p1.subVectors(joint(l.lower),joint(l.upper)).applyQuaternion(q));
      gesture.rotate(q,l.lower);
      shoulder.add(p1.subVectors(joint(l.hand),joint(l.lower)).applyQuaternion(q));
      gesture.rotate(q,l.hand);
      shoulder.add(p1.copy(l.offset).add(l.roots).applyQuaternion(q));
      goal.lerp(shoulder,amount);
      q.slerp(neutral,1-amount);
    }
    function keyPose(out,l,target,lift){
      const far=smooth(.44,.99,target.z);
      const yaw=clamp((target.x-l.home.x)*.74,-.7,.7)+l.sign*.089*far;
      // Roll the knuckles outward while keeping the fingertip anchored.
      const brace=l.sign<0 && l.key?.code==='MetaRight' ? lift*smooth(.1,.22,target.x)*smooth(.03,.32,finScale()-1) : 0;
      return euler(out,.13+.071*far+.85*lift,yaw-.58*brace,-.09*l.sign);
    }
    function restWrist(out,s,f,thump){
      return euler(out,.165+.035*ready,s*(.61-.54*ready)+(s>0?.24*grip-.87*f.space-.39*thump:0),-.09*s*(1-ready));
    }
    function targets(l,f,advance,side,thump){
      const {t,state:S,link}=f,p=f.paws[l.side],s=l.sign;
      const dt=advance?f.dt:0;
      const current=S.act,age=current?t-current.t0:0;
      const phase=current?clamp(age/current.dur,0,1):0;
      const lift=s>0 && gesture.lifting()?pulse(phase,.01,.17,.83,.995):0;
      const wash=s>0 && current?.kind==='groom'?pulse(phase,.02,.21,.77,.98):0;
      const shield=link.cover || link.peek || (s<0?link.flag:0);
      const note=s>0?link.sway:0;
      const stretch=armReach(s);
      const knead=S.purr>.6 && !S.scene && !S.lying && !f.space && ready<.08 && t-S.lastKey>1;
      const yawn=s<0 && !f.turn?coverMouth:0;
      const folding=Math.max(shield,wash,yawn,lift);
      const turning=turnWeight(f);
      let mode='home';
      if(f.slamLift)mode='hoist';
      else if(p.down && p.key)mode='key';
      else if(p.onMouse)mode='mouse';
      else if(dining.weight>.002)mode='meal';
      else if(stretch>.002)mode='stretch';
      else if(invite>.002 && s>0)mode='invite';
      // Once a key has taken over, let the fingers rebound even if the
      // last few frames of the rise are still easing out at the shoulders.
      else if(nap>.002 && (S.lying || l.mode==='pillow'))mode='pillow';
      else if(turning)mode='turn';
      else if(lift>.001)mode='wave';
      else if(folding>.001)mode='face';
      else if(s<0 && (link.tap || link.pat))mode='tap';
      else if(knead)mode='knead';
      else if(s<0 && f.cupPaw)mode='cup';
      else if((s<0?f.actingLeft:f.actingRight) || f.acting && !S.lying && S.purr<=.6)mode='play';
      else if(note)mode='beat';
      const goal=l.goal,orientation=l.orientation;
      support(l,l.home);
      if(!initialized){l.last.copy(l.home);l.current.identity();}
      if(l.mode!==mode || mode==='key' && (l.key!==p.key || l.strike!==p.t0)){
        l.returningKey=(mode==='home' || mode==='mouse') && l.mode==='key'?l.key:null;
        l.afterToy=mode==='home' && l.mode==='play' && s>0;
        l.fromWake=mode==='key' && l.aim>.76;
        l.fromTap=l.mode==='knead';
        l.fromMouse=l.mode==='mouse';
        l.fromFace=l.mode==='face' && Math.abs(l.twist)>.5;
        l.from.copy(l.last);l.fromQ.copy(l.current);
        // A new demo can take this finger straight to the next key while
        // the previous switch springs back underneath it.
        if(mode==='key' && p.stroke?.demonstration && l.mode==='key' && l.key)
          l.from.y=Math.max(l.from.y,K.keyboard.keyTop(l.key,p1).y);
        const served=mode==='home' && l.mode==='meal';
        l.mode=mode;l.key=p.key;l.strike=p.t0;l.age=served?.26:0;
      }
      l.age+=dt;
      goal.copy(l.home);
      orientation.identity();
      const speed=approach(21,dt);
      const eating=mode==='meal' && !dining.water && s<0;
      const grab=mode==='mouse'?1:mode==='meal'?eating?.31+.57*dining.pinch:.66:0;
      l.grip+=(grab-l.grip)*speed;
      l.mouse+=((mode==='mouse'?1:0)-l.mouse)*speed;
      const toy=mode==='play' && s>0 && K.shopItems?.swat;
      const pat=mode==='play' && !toy && S.scene?.kind==='swat' && S.scene.paw===l.side;
      l.pat=l.plant=0;
      const bend=toy?.26*K.shopItems.playPose.reach:mode==='tap'?.38*link.tap:mode==='face'?folding:mode==='wave'?.51*lift:
        mode==='stretch'?.56*sin(pi*stretch):mode==='cup'?.83:pat?.19:0;
      l.brush=mode==='face'?Math.max(wash,.48*link.peek):0;
      l.fold+=(bend-l.fold)*speed;
      let turnIn=0;
      // While the shoulders rise the queued hand can already line up
      // above its switch. The physical stroke still owns the landing.
      const aiming=p.riseKey && (mode==='pillow' || seatedGesture);
      const clearing=seatedGesture==='meal'?meal?.at?1-smooth(.06,.68,dining.weight):1-dining.weight:1;
      l.aim=aiming?Math.min(l.aim+5.7*dt,clearing,1-smooth(.10,.57,Math.sqrt(seatedGesture?f.lie:nap))):0;
      // Curl the free fingers before reaching the cap and hold that pose
      // through the first part of the rebound.
      const rebound=l.returningKey && l.age<=.045;
      if(!rebound){
        const strike=mode==='key';
        l.press+=((strike?1:l.aim)-l.press)*approach(strike?65:26,dt);
      }
      const poised=mode==='home' || mode==='beat' || mode==='turn';
      l.perch+=((poised?(1-turning)*(1-ready):0)-l.perch)*approach(17,dt);
      // A relaxed return from the mouth or chin can take the full
      // arc. A live key, mouse or fin stroke keeps the quick clearance.
      const lowerHand=l.fromFace && mode==='home' && !linger;
      let blend=smooth(0,.22,l.age),arc=0,liftOverFin=0;
      if(mode==='key'){
        K.keyboard.keyTop(p.key,goal);
        const u=clamp((t-p.t0)/Math.max(.001,p.dur),0,1);
        blend=smooth(0,1,u**1.28);
        arc=clamp(goal.distanceTo(l.from)*.18,.063,.18)*(p.lift||1);
        const fromLip=smooth(.089,.022,Math.abs(l.from.z-l.home.z));
        arc=Math.max(arc,.168*fromLip*smooth(.20,.37,goal.z-l.from.z));
        arc=Math.max(arc,.21*smooth(.12,.46,f.space));
        if(l.fromWake)arc=0;
        // Approach the row beside Space from above, curling the index so
        // the other fingers clear the fin without delaying the strike.
        liftOverFin=smooth(.18,.54,f.space)*smooth(1.06,.42,goal.z);
        keyPose(orientation,l,goal,liftOverFin);
      }else if(mode==='mouse'){
        K.mouseProp.top(goal);
        blend=smooth(.015,.275,l.age);
        arc=.23;
        euler(orientation,-.015,-.516,.093);
      }else if(mode==='wave'){
        waveAt(l,goal,orientation,lift);
        blend=smooth(0,.095,l.age);
      }else if(mode==='face'){
        // Follow the moving face as the wrist turns for each gesture.
        if(link.cover){
          facePoint(lookAt,s*.235,.069,.028);
          euler(orientation,-1.47,s*.34,s*(pi+.04)).premultiply(faceDelta);
          turnIn=-s*1.60*link.cover;
        }else if(link.peek){
          eyePin.getWorldPosition(lookAt);
          lookAt.x+=s*.54;
          lookAt.y+=.114-s*.05*link.edge-.264*link.leanOut;
          lookAt.z+=.20;
          euler(orientation,-.96,s*.29,s*(pi-.16));
          turnIn=-s*link.peek;
        }else if(wash){
          washAt(lookAt,phase);
          euler(orientation,-1.73,.39,-.29).premultiply(faceDelta);
          turnIn=.23*wash;
        }else if(yawn){
          facePoint(lookAt,-.048,-.175,.004);
          euler(orientation,-1.33,-.19,-pi-.06).premultiply(faceDelta);
          turnIn=1.69*yawn;
        }else{
          facePoint(lookAt,-.877-.034*link.wave,-.155,.135);
          euler(orientation,-.18,.12*link.wave,.08+.19*link.wave).multiply(flagGrip);
          turnIn=1.61*link.flag;
        }
        goal.lerp(lookAt,folding);
        goal.z+=.31*sin(pi*folding);
        orientation.slerp(neutral,1-folding);
        blend=smooth(0,.10,l.age);
      }else if(mode==='meal'){
        if(eating){
          const lift=dining.carry;
          graspRotation(orientation,lift);
          p2.set(-.014,-.018,.032).applyQuaternion(orientation);
          goal.lerp(p1.copy(dining.fingers).add(p2),dining.weight);
          turnIn=-.65*lift*dining.weight;
        }else{
          const water=dining.water;
          const r=dining.raise;
          if(water){
            const radius=meal.radius||.14;
            p2.set((radius-.021+.015*sin(pi*r))*s,-.076,.082);
            euler(orientation,.571-1.137*r,-s*.27,-s*1.28);
            orientation.premultiply(dish.quaternion);
          }else{
            // Pivot around the thumb and let the ring finger slip under
            // the flared side of the saucer as it clears the desk.
            p2.set(.176-.027*r+.009*sin(pi*r),.014-.052*r,.096+.044*r);
            euler(orientation,.571-.838*r,-.27+.028*r,-1.28-.742*r);
          }
          p2.applyQuaternion(dish.quaternion);
          const join=meal.at && s>0?smooth(.20,.864,dining.across):1;
          const hold=dining.weight*join;
          goal.lerp(p1.copy(dish.position).add(p2),hold);
          if(meal.at && s<0){
            // Sweep above the lip on approach and clear it again on release.
            const high=sin(pi*hold);
            goal.y+=.196*high;
            goal.z+=.228*high;
            goal.x-=(.117+.25*meal.extra)*high;
          }
          if(meal.at && s>0){
            // Keep the free elbow low. When the cup is near the edge
            // the other shoulder rolls forward, clearing the apron.
            const turn=smooth(.155,.42,meal.extra),wait=dining.reach*(1-join);
            goal.x-=(.233+.011*turn)*wait;
            goal.y+=.095*sin(pi*join)+(.159*turn-.027)*wait;
            goal.z+=.095*sin(pi*join);
            orientation.slerp(euler(q1,.29,-.45,-.32),(1-turn)*(1-join));
            orientation.slerp(neutral,turn*(1-join));
          }
        }
        orientation.slerp(neutral,1-dining.weight);
        blend=smooth(0,.26,l.age);
      }else if(mode==='turn'){
        // The leading palm takes the weight while the other sweeps
        // to its next support. Cancel body yaw during each plant.
        // Leave a short two-hand overlap for the transfer.
        const cycle=3*yaw/pi+(s<0?.5:0);
        const beat=cycle-Math.floor(cycle);
        const travel=smooth(.515,.985,beat);
        // An interrupted return lifts both hands clear of the desk.
        const leave=smooth(0,.65,f.turn?.hurry||0);
        const high=sin(pi*travel)*(1-leave)+leave;
        l.plant=(1-high)*turning;
        const angle=yaw+(.25-beat+travel)*(1-leave)*pi/3;
        const wide=Math.max(0,(look?.figureShape?.girth??1)-1)/.18;
        euler(q1,0,angle,0);
        p1.set(s*(.784+.027*wide+.067*high),.025+.094*high,.371).applyQuaternion(q1);
        p1.x+=seat.x;
        p1.z+=seat.z-pivotDepth;
        const nearKeys=smooth(.49,.8,-s*sin(yaw-.21*s));
        p1.y+=.237*nearKeys*high*(1-leave)+.196*leave;
        goal.lerp(p1,turning);
        goal.x+=s*.074*sin(pi*turning);
        euler(orientation,-.258+.474*high,angle-.175*s,-s*.17*high);
        orientation.slerp(euler(q1,.165+.035*ready,s*(.61-.54*ready),-.09*s*(1-ready)),1-turning);
        blend=smooth(0,.24,l.age);
        arc=.058;
      }else if(mode==='stretch'){
        // Lead with the wrists, then open the palms above her shoulders.
        // Ease into a wider return arc, even on an interrupted stretch.
        const sweep=sin(pi*stretch),outward=.025+.135*smooth(.68,1.46,stretchAge);
        const extend=.058*s*stretchSide;
        p1.set(seat.x+s*(1.227-extend*.57)-.023*stretchSide,2.067+extend,-.042);
        goal.lerp(p1,stretch);
        goal.x+=s*outward*sweep;
        goal.z+=.268*sweep;
        const unfurl=.54*stretch+.46*smooth(.096,.94,stretch);
        euler(orientation,.165-1.20*unfurl-.2*sweep,s*(.61+.47*unfurl+.31*sweep),
          s*(-.09-.85*unfurl-.13*sweep)-.076*stretchSide);
        turnIn=-s*.22*unfurl;
        blend=smooth(0,.208,l.age);
      }else if(mode==='invite'){
        const wave=S.nag?sin((t-S.nag.lastSay)*7.3):0;
        goal.lerp(p1.set(seat.x+.98+.101*wave,1.527+.031*wave,.017),invite);
        goal.z+=.21*sin(pi*invite);
        euler(orientation,-1.42*invite,(.52+.19*wave)*invite,(.02+.33*wave)*invite);
        blend=smooth(0,.11,l.age);
      }else if(mode==='pillow'){
        const board=S.lieAt==='board';
        const h=(board?.198:0)+(s<0?.148:.049);
        const target=p1.set(seat.x-s*.048,h,(board?.462:-.126)-.041*s);
        // Let the hands settle together under one cheek. Roll the
        // supporting wrist so the fingers rest on the other hand.
        target.x-=(s<0?.127:.176)*side;
        target.y-=(s<0?.021:.014)*side;
        target.z+=(s<0?-.035:.031)*side;
        goal.lerp(target,nap);
        const pitch=-.13+(s<0?.13:0)*side;
        const yaw=-s*1.36*nap+(s<0?-.035:.175)*side;
        euler(orientation,pitch,yaw,.075*s*nap);
        blend=smooth(0,.17,l.age);
      }else if(mode==='hoist'){
        // Grip the actual lip with the pads of the fingers. The stock
        // controller target sits a palm's width behind the case.
        const board=K.keyboard.group;
        K.keyboard.rearLip(board.position.x+s*Math.min(.66,K.keyboard.width*.5-.17),goal);
        goal.add(p1.set(0,.003,-.034).applyQuaternion(board.quaternion));
        euler(orientation,.32,-s*.04,0).premultiply(board.quaternion);
        blend=smooth(0,.17,l.age);
        arc=.128;
      }else if(mode==='tap'){
        goal.copy(link.hand);
        euler(orientation,.15+.22*link.tap,-.22-1.09*link.tap,.061*link.tap);
        blend=smooth(0,.18,l.age);
      }else if(mode==='cup'){
        // A single index leads the tap. Follow the moving ceramic wall
        // while the other fingers curl back and the cup starts to tilt.
        const cup=K.cup.group,h=.52*cup.userData.top;
        goal.copy(f.cupPaw);
        let touch=0;
        if(!S.cupFall && cup.visible){
          touch=smooth(.155,.052,Math.abs(goal.y-cup.position.y-h))*
            smooth(.34,.18,goal.x-cup.position.x-K.cup.radius);
          cup.updateWorldMatrix(true,false);
          goal.lerp(cup.localToWorld(p1.set(K.cup.radius+.020,h,.018)),touch);
        }
        euler(orientation,.11,-.56-1.12*touch,-.08);
        blend=smooth(0,.16,l.age);
      }else if(mode==='play'){
        goal.copy(toy || p.pos);
        if(toy){
          const {gather,reach,cushion}=K.shopItems.playPose;
          goal.y+=.075*gather;
          euler(orientation,.11+.47*reach-.15*gather,.4+.1*reach,-.05+.47*reach+.05*cushion);
        }else if(pat){
          const extend=smooth(.25,.82,s*(goal.x-l.home.x));
          l.pat=extend;
          // Leave room for the fingertips and outline at the edge of the window.
          goal.x-=s*.068*extend;
          const phase=(t-S.scene.t0)/S.scene.dur;
          const gather=pulse(phase,.025,.107,.127,.211);
          const dip=pulse(phase,.174,.307,.388,.598);
          goal.y+=.085*gather-.035*dip;
          goal.z+=.027*dip;
          euler(orientation,.32*dip-.41*gather,s*(.38+1.04*extend),s*(.29*extend-.08+.21*dip));
        }else euler(orientation,0,clamp((goal.x-l.home.x)*.55,-.55,.55),0);
        blend=smooth(0,p.onPad?.20:.13,l.age);
        arc=.068;
      }else if(mode==='knead'){
        // Let the middle fingertip rest on the desk between beats.
        const beat=smooth(-.39,.96,s*sin(4*pi*S.breath));
        goal.set(seat.x+s*(.789+.025*beat),K.keyboard.group.position.y+.006+.118*beat,.061-.024*beat);
        euler(orientation,.23+.13*beat,s*.014,-s*.042);
        blend=smooth(0,.335,l.age);
      }else if(mode==='beat'){
        const step=link.lift;
        goal.y+=.128*step;goal.x+=.021*s*step;
        euler(orientation,.29*step,0,0);
      }else{
        if(s>0)goal.x+=(.046+.053*thump)*grip;
        restWrist(orientation,s,f,thump);
        if(fists){
          // Bring both hands in and turn the knuckles out for the pout.
          goal.lerp(p1.set(seat.x+s*.53,1.036+.056*f.lift,.11),fists);
          euler(q1,-1.2,-s*.24,-s*2.61);
          turnIn=s*1.62*fists;
          orientation.slerp(q1,fists);
        }
        blend=initialized?smooth(0,l.fromFace && !lowerHand?.112:l.fromTap && f.space?.108:.26,l.age):1;
        arc=initialized?clamp(l.from.distanceTo(goal)*.17,0,.17):0;
        arc=Math.max(arc,l.returningKey?.178:l.fromMouse?.185:l.fromTap?.123:0,.27*smooth(.12,.46,f.space));
        if(S.boardSlam!=null){arc=Math.max(arc,.12);goal.z-=.044;}
      }
      if(mode==='face' || mode==='wave'){
        // Preserve the relaxed wrist at both ends of the gesture. Keep
        // the chosen path around the forearm for the half-turn at the lips.
        orientation.premultiply(restWrist(q1,s,f,thump).slerp(neutral,folding));
      }
      l.twist+=(turnIn-l.twist)*speed;
      // Keep the free hand lifted when a desk tap turns into a Space
      // stroke, even before the wake-up or music gesture has finished.
      if(s>0 && (mode==='home' || mode==='pillow' || mode==='beat')){
        const guard=mode==='home'?thump*smooth(.12,.39,ready):thump;
        const clearFin=f.space+guard,wide=Math.max(0,finScale()-1);
        goal.x-=(.265+.13*wide)*clearFin;
        goal.y+=(.255+.12*wide)*smooth(.19,.55,clearFin)+.104*smooth(0,.28,guard);
        const pass=smooth(.62,.88,f.space);
        goal.x-=.125*wide*pass;
        goal.y+=(.073+.26*wide)*pass;
        goal.z-=.099*clearFin;
        // Once the free hand lifts over the fin it can follow the
        // shoulders forward instead of being pinned to the desk lip.
        if(mode==='home')goal.z+=.19*forward*f.space*(1-grip);
        // As the fin clears, open the near arm before it settles by the hem.
        if(mode==='home')goal.y+=.086*wideShortcut(f)*pulse(f.space,.06,.255,.47,.66);
      }
      if(l.aim){
        const key=K.keyboard.keyTop(p.riseKey,p2);
        key.y+=.071;
        goal.lerp(key,l.aim);
        const arc=l.aim*(1-l.aim);
        goal.y+=.44*arc;
        orientation.slerp(keyPose(q1,l,key,0),l.aim);
      }
      // Keep the index curled until the palm has risen off the switch.
      if(mode==='key' || l.age>.062)l.overFin+=(liftOverFin-l.overFin)*approach(liftOverFin?110:19,dt);
      // Start the shoulder toward the key before the wrist follows its arc.
      // Filtering this part of the reach keeps the sleeve steady in fast runs.
      if(advance){
        if(mode==='key'){
          l.upper.getWorldPosition(p1);
          p1.subVectors(goal,p1);
          p1.setLength(.166*smooth(1.20,1.83,p1.length()));
        }else p1.setScalar(0);
        l.shoulderLead.lerp(p1,approach(mode==='key'?21:17,dt));
      }
      if(!advance && (mode==='turn' || mode==='home'))blend=1;
      if(blend<1){
        // Clear the back row before lowering the fingertips to the lip.
        if(l.returningKey){
          const withdraw=smooth(0,.24,blend)+.75*(1-blend)*smooth(.15,.65,blend);
          goal.z=l.from.z+(goal.z-l.from.z)*withdraw;
        }
        goal.lerp(l.from,1-blend);
        // Pass in front of the raised fluke, easing to zero at contact.
        if(f.space){
          if(mode==='key' && s>0)goal.z+=.108*4*blend*(1-blend)*smooth(.64,.90,f.space);
          if(l.returningKey)goal.z+=.048*pulse(blend,0,.07,.15,.36)*smooth(.65,.93,f.space);
        }
        if(l.afterToy){
          const sweep=4*blend*(1-blend)*smooth(.04,.34,f.space);
          goal.x-=.29*sweep;
          goal.z+=.50*sweep;
        }
        // Roll off the cheek before lowering a raised hand to the desk.
        if(l.fromFace){
          const release=smooth(0,lowerHand?.142:.065,l.age)*(1-blend*blend);
          goal.z+=.44*release;
          goal.x-=s*.24*release;
          euler(q1,-.56,-s*.38,-s*1.12);
          orientation.slerp(q1,1-blend);
          q1.slerp(l.fromQ,1-blend);
        }else goal.y+=arc*4*blend*(1-blend);
        // The key can spring up faster than the hand starts its return arc.
        if(rebound)goal.y=Math.max(goal.y,K.keyboard.keyTop(l.returningKey,p1).y);
        orientation.slerp(l.fromFace?q1:l.fromQ,1-blend);
      }
    }


    const joints=tailBind.map(()=>V()),arc=tailBind.map(()=>V()),curve=tailBind.map(()=>V());
    const finDelta=Q(),finAt=V(),finSize=V(),guide=V(),impact=V(),curlAxis=V(0,0,1);
    const tailLength=tailLengths.reduce((a,b)=>a+b,0);
    function preserveCurve(){
      // Keep both ends and the bend plane. Restore lost length by bowing
      // perpendicular to the chord, then sample at the actual joint lengths.
      axis.subVectors(curve[7],curve[0]).normalize();
      for(let i=0;i<=7;i++){
        guide.subVectors(curve[i],curve[0]);
        arc[i].copy(guide).addScaledVector(axis,-guide.dot(axis));
      }
      let gain=0,total=0;
      for(let step=0;step<6;step++){
        total=0;
        let slope=0;
        for(let i=0;i<7;i++){
          p1.subVectors(arc[i+1],arc[i]);
          p2.subVectors(curve[i+1],curve[i]).addScaledVector(p1,gain);
          const length=Math.max(.00001,p2.length());
          total+=length;
          slope+=p1.dot(p2)/length;
        }
        if(Math.abs(total-tailLength)<.00001 || slope<.00001 || step===5)break;
        gain=clamp(gain+(tailLength-total)/slope,-.99,4);
      }
      for(let i=0;i<=7;i++)arc[i].multiplyScalar(gain).add(curve[i]);
      let along=0;
      for(let i=1,j=0;i<7;i++){
        along+=tailLengths[i-1]*total/tailLength;
        let span=arc[j+1].distanceTo(arc[j]);
        while(j<6 && span<along){
          along-=span;
          j++;
          span=arc[j+1].distanceTo(arc[j]);
        }
        curve[i].lerpVectors(arc[j],arc[j+1],along/Math.max(.00001,span));
      }
    }
    const finScale=()=>clamp(look?.figureShape?.tail||1,.73,1.43);
    function poseTail(f,thump){
      const phase=f.tailPhase,standing=f.turn?.standing||0;
      const a=f.state.act;
      const flick=a?.kind==='tail'?clamp((f.t-a.t0)/a.dur,0,1):0;
      // Share one contact arc when Space interrupts a fin tap on the desk.
      const weight=Math.min(1,f.space+thump*smooth(0,.65,f.state.thumpPhase));
      for(const [i,b] of tail.entries()){
        const k=(i+1)/tail.length;
        const wag=sin(phase*1.48-.53*i)*(.068-.039*nap);
        const flutter=sin(pi*flick)*sin(2*pi*flick-.17*i);
        // Let the base settle while the two flukes stay open above the back.
        const curl=i<3?.014:.46-.50*smooth(3,6,i);
        // Lift from the root as the underside passes over the back row.
        turnJoint(b,.029*wag+curl*nap,.48*wag+.054*standing-.024*grip,
          k*(.35*wag+.18*flutter+.066*f.link.beat)+.027*reach+
          (i===0?.207*smooth(.26,.93,Math.abs(sin(yaw/2))):0));
        b.getWorldPosition(joints[i]);
      }
      // The fin twists outward on the return curve. It reads both in profile
      // and from the front while the stalk stays behind the swinging locks.
      turnJoint(fluke,-.57*nap,.50-.21*nap,-.27*nap);
      const size=finScale(),extra=Math.max(0,size-1);
      fluke.scale.setScalar(size);
      fluke.getWorldPosition(joints[tail.length]);
      fluke.getWorldQuaternion(finDelta).multiply(rest.get(fluke).inv);
      // As the outside tip sweeps toward the edge, let the last joints
      // curl upward. Keep the length and silhouette of both lobes intact.
      let outside=-Infinity;
      for(const sign of [-1,1]){
        guide.set(sign*.371,.446,-.02).multiplyScalar(size).applyQuaternion(finDelta).add(joints[7]);
        outside=Math.max(outside,guide.x+.08*(guide.z+1.36));
      }
      if(outside>1.76 && weight<1){
        const curl=.34*smooth(1.76,2.19,outside)*(1-weight);
        const bend=tail[3];
        bend.getWorldQuaternion(q2).multiply(rest.get(bend).inv);
        q2.premultiply(q1.setFromAxisAngle(curlAxis,curl));
        place(bend,joints[3],q2);
        for(let i=4;i<7;i++)tail[i].getWorldPosition(joints[i]);
        fluke.getWorldPosition(joints[7]);
        fluke.getWorldQuaternion(finDelta).multiply(rest.get(fluke).inv);
      }
      const fold=smooth(.05,.56,f.space);
      if(weight>.00001){
        // Pass the folded skirt on the outside before the two lobes fan out
        // parallel to Space. The fluke's ventral ridge is the contact marker.
        const keyShare=f.space/weight;
        // Space enters the pose already eased. Recover its stroke phase so
        // the outward, downward and inward arcs can each ease just once.
        const stroke=.5+sin(Math.asin(2*weight-1)/3);
        const swing=weight+(stroke-weight)*keyShare;
        // Tap beside the hips so a quick reach to the outermost column
        // clears the rising fluke, including on the wider keyboards.
        impact.set(1.36-.08*extra,K.keyboard.group.position.y+.003+.56*f.lift*(1-keyShare),
          -.715-.55*extra-.14*f.lift);
        if(keyShare){
          K.keyboard.keyTop(K.keyboard.resolve('Space'),guide);
          impact.lerp(guide,keyShare);
          impact.y+=(.12+.19*extra)*sin(pi*keyShare);
        }
        // Lead with the narrow ridge and roll the far lobe clear of the
        // next row. Both lobes keep their full size through the stroke.
        const swivel=2.10+.72*extra*pulse(weight,.44,.71,.85,.98);
        const strikeQ=euler(q1,pi*.505-.058*keyShare,.28-swivel*keyShare,0)
          .multiply(q2.setFromAxisAngle(vertical,.16*smooth(.90,1,weight)*keyShare));
        finSize.setScalar(size);
        finAt.copy(tipOffset).multiply(finSize).negate().applyQuaternion(strikeQ).add(impact);
        arc[0].copy(joints[0]);
        arc[1].copy(arc[0]).add(p1.set(.36,-.16,-.03));
        arc[2].copy(arc[0]).add(p1.set(.71,-.20,.044));
        arc[3].copy(arc[0]).add(p1.set(.97,-.14,.32));
        arc[4].set(1.33,.48,finAt.z-.45);
        arc[5].copy(finAt).add(p1.set(.34,.23-.18*keyShare,-.27+.03*keyShare));
        arc[6].copy(finAt).add(p1.set(.14+.04*keyShare,.11-.09*keyShare,-.09+.06*keyShare));
        arc[7].copy(finAt);
        for(let step=0;step<13;step++){
          arc[7].copy(finAt);
          for(let i=6;i>=0;i--){
            guide.subVectors(arc[i],arc[i+1]).setLength(tailLengths[i]);
            arc[i].copy(arc[i+1]).add(guide);
          }
          arc[0].copy(joints[0]);
          for(let i=0;i<7;i++){
            guide.subVectors(arc[i+1],arc[i]).setLength(tailLengths[i]);
            arc[i+1].copy(arc[i]).add(guide);
          }
        }
        // Spread excess reach along the arc to preserve the narrow joint
        // directly behind the fin while the dress moves.
        guide.subVectors(finAt,arc[7]);
        // Sweep outside the wrist and lower the fin before bringing it
        // across the rear edge. Reverse that route on the way back.
        const across=smooth(.51,1,swing),outside=smooth(0,.5,swing)*(1-across);
        // As the tip passes the elbow, shorten the inward swing when a
        // long fluke has to reach the centre of a compact keyboard.
        const side=1.53+(.75-.21*smooth(.22,.44,f.space))*extra;
        const limit=side-Math.max(0,side-impact.x-1.22)*smooth(.36,.63,f.space);
        const drop=smooth(0,.53-.27*extra,swing),forward=smooth(0,.845,swing);
        const tuck=.135*pulse(swing,.41,.62,.80,.99)+.23*extra*pulse(swing,.14,.36,.80,.99);
        const hover=.023*sin(pi*swing),rise=sin(pi*weight);
        // Dip the stalk under the near elbow. Leave both ends fixed.
        const dip=.054*smooth(.22,.62,f.space);
        for(let i=0;i<=7;i++){
          const start=joints[i],end=arc[i].addScaledVector(guide,i/7);
          const sweep=rise*i/7;
          curve[i].lerpVectors(start,end,weight);
          curve[i].x+=(.057-.11*extra*(1-keyShare))*sweep;
          curve[i].y+=.15*sweep;
          p1.set(start.x+(limit-start.x)*outside+(end.x-start.x)*across,
            start.y+(end.y-start.y)*drop+hover*i/7,start.z+(end.z-start.z)*forward-tuck);
          curve[i].lerp(p1,keyShare*smooth(1,7,i));
          curve[i].y-=dip*pulse(i,0,2.5,3,6);
        }
        preserveCurve();
        finDelta.slerp(strikeQ,weight+(smooth(.01,.57-.67*extra,swing)-weight)*keyShare);
        for(const [i,b] of tail.entries()){
          axis.subVectors(curve[i+1],curve[i]);
          stretch.set(1,axis.length()/tailLengths[i],1);
          q2.setFromUnitVectors(p2.subVectors(tailBind[i+1],tailBind[i]).normalize(),axis.normalize());
          place(b,curve[i],q2,stretch);
        }
        place(fluke,curve[7],finDelta,finSize);
      }
      const lift=(.074+.106*smooth(.90,1,f.space))*fold;
      const close=.36*fold+1.23*extra*smooth(.09,.67,weight)*(1-fold);
      for(const [i,l] of limbs.entries()){
        let x=(.085*sin(phase*2.5-i)+.12*f.lift)*(1-weight),y=l.sign*lift;
        let z=l.sign*(.05*sin(phase*2-.5*i)-.052*weight+close);
        // Roll the rear lobe upright before folding the near one away
        // from the typing hand. The ridge stays planted on Space.
        if(f.space){
          const wide=smooth(.018,.375,extra);
          const free=wide*(1-smooth(.01,.12,thump));
          if(l.sign>0){
            // Follow the hem around the knee, then turn just enough to
            // leave the keys and the heel of the hand clear.
            const front=free*smooth(.84,.94,f.space);
            const outer=smooth(.44,.62,impact.x);
            const tuck=smooth(.66+.21*wide,1,f.space);
            y-=.34*tuck;
            x-=outer*(.087*front+.115*free*pulse(f.space,.22,.35,.46,.64));
            z+=(.91+.10*wide)*tuck-(.038+.076*outer)*front;
            z-=.11*free*pulse(f.space,.895,.96,.97,1);
          }else{
            // Keep it low as the hand comes off the pillow.
            const pass=smooth(.52,.80,f.space),roll=1-smooth(.59,.79,f.space);
            const reach=smooth(.62,.895,f.space),inward=smooth(.746,.43,impact.x);
            x+=pass*((-.30+(.18-.095*inward)*reach)*(1-wide)+.72*wide*smooth(.35,.72,f.space));
            y-=pass*(.49+(.19+.12*roll)*wide);
            // Lift the rear lobe clear of its own curve, follow the
            // forearm and let it settle once the ridge touches Space.
            const drive=smooth(.04,.265,f.space)*(1-thump)*(1-pass);
            const open=free*pulse(f.space,.21,.41,.75,.85);
            const rear=free*pass;
            const plant=smooth(.98,1,f.space)*smooth(.41,.675,impact.x);
            x+=.25*free*drive+.10*open-.14*(1-plant)*rear;
            y-=.48*free*drive+.30*open+(.015+.052*plant)*rear;
            z+=drive*(-.55+1.66*wide+.54*free)+(.19+.07*smooth(.48,.65,f.space))*open;
            z+=pass*((-.39+.57*reach)*(1-wide)+1.30*wide);
            z+=(.21-.085*smooth(.858,.91,f.space))*rear;
          }
        }
        turnJoint(req('Fluke.'+l.suffix),x,y,z);
      }
    }

    const skullQ=Q(),watch={pitch:0,yaw:0,roll:0,shift:0};
    function pose(f,advance){
      const {state:S,link,t}=f,dt=advance?f.dt:0;
      const act=S.act,sc=S.scene,age=act?t-act.t0:0;
      const phase=act?clamp(age/act.dur,0,1):0;
      const kind=act?.kind;
      const wave=pulse(phase,0,.34,.62,1);
      if(advance){
        gesture.sample(f);
        // The host queues input until the floor routine has unwound.
        // Keep the seated pose through its return, including interruptions.
        if(!S.lying?.up && (S.lying || f.lie<=.002)){
          seatedGesture=S.nag?'invite':sc?.kind==='stretch'?'stretch':
            sc?.floor && (sc.kind==='snack' || sc.kind==='drink')?'meal':null;
        }
        reach=seatedGesture==='stretch'?smooth(.016,.96,f.lie):0;
        stretchAge=reach ? stretchAge+dt : 0;
        // Transfer the extension across the shoulders once per stretch.
        stretchSide=reach*(pulse(stretchAge,1.61,2.84,3.43,4.63)-
          pulse(stretchAge,.19,.94,1.32,2.31));
        // Lift the palm on the intake of breath. The jaw closes before
        // the fingers uncover the mouth and the wrist can settle.
        coverMouth=S.yawn ? pulse((t-S.yawn.t0)/S.yawn.dur,.016,.275,.745,1)
          : smooth(.016,.65,f.yawn);
        invite=S.nag?pulse(t-S.nag.lastSay,.12,.77,2.07,2.76):0;
      }
      const stretch=reach;
      const lying=clamp(f.lie,0,1);
      const board=S.lieAt==='board';
      const play=K.shopItems?.playPose,focus=play && K.shopItems.gaze;
      const standing=turnWeight(f);
      const eating=sc?.floor && (sc.kind==='snack' || sc.kind==='drink');
      const alert=1-smooth(.28,.91,f.sleep);
      // Roll once the hands have settled. Release the roll when the desk
      // controller asks her to rise, including the move onto the keyboard.
      const landed=S.lying?.landed,grounded=landed!=null && !S.lying.up && !board;
      const sidelying=grounded && (S.asleep && t-landed>18 ||
        sc?.kind==='sidelying' && t-landed>.12 && sc.t0+sc.dur-t>.92);
      if(advance){
        roll=clamp(roll+(sidelying?.88:-1.66)*dt,0,1);
        sampleMeal(f);
        if(!S.lying?.up)restDepth=eating?0:1;
        nap=seatedGesture?0:lying*restDepth;
        wipe=kind==='groom'?pulse(phase,.04,.22,.77,.99):0;
        if(K.stepNeckGesture)K.stepNeckGesture(watch,f,!initialized);
        const busy=f.paws.L.down || f.paws.R.down || f.paws.L.onMouse || f.space || f.slamLift;
        linger=busy?.74:Math.max(0,linger-dt);
        ready+=((linger?1:0)-ready)*approach(linger?10:6.5,dt);
        temper+=(f.thump-temper)*approach(14,dt);
        if(temper<.001)temper=0;
        fists=temper*(1-smooth(.12,.39,ready));
        tracking+=((focus?1:0)-tracking)*approach(focus?10:7,dt);
        if(focus){
          focusX+=(clamp((focus.x-seat.x)*.76,0,1)-focusX)*approach(15,dt);
          focusY+=(clamp((1.33-focus.y)*.91,.21,1)-focusY)*approach(13,dt);
        }
        let x=0,z=0,n=0;
        for(const l of limbs){
          const paw=f.paws[l.side];
          support(l,l.home);
          if(paw.down && paw.key)K.keyboard.keyTop(paw.key,p1);
          else if(paw.onMouse)K.mouseProp.top(p1);
          else if(l.sign>0 && play){
            p1.copy(K.shopItems.swat);
            p1.x+=.065*play.reach-.045*play.gather;
            p1.z+=.15*play.reach;
          }else if(f.slamLift || paw.onPad || (l.sign<0?f.actingLeft:f.actingRight && !wipe))p1.copy(paw.pos);
          else continue;
          x+=p1.x-l.home.x;z+=p1.z-l.home.z;n++;
        }
        const holding=f.paws.L.onMouse;
        const weight=(1-lying)*(1-standing);
        const lateral=clamp(x/Math.max(1,n),-1.05,1.05)*weight;
        const depth=clamp(z/Math.max(1,n),0,.93)*weight;
        // The chest follows a long keystroke before the hips shift.
        // As the hips take the weight the extra lean relaxes.
        const striking=(f.paws.L.down && f.paws.L.key) || (f.paws.R.down && f.paws.R.key);
        const ahead=Math.max(0,depth-forward)*smooth(.31,.82,depth);
        keyLean.step(striking && !holding?ahead*(1-grip):0,dt);
        const shift=balance.step(load.set(lateral,holding?1:0,depth),dt);
        lean=shift.x;grip=shift.y;forward=shift.z;
      }
      restore();
      dress(K.shopItems?.outfitAnchor.children[0]?.name||'');
      const dressAge=t-(S.dressAt??-20);
      wear=1-smooth(.06,.48,dressAge);
      const settle=pulse(dressAge,.04,.31,.34,.83);
      const nod=kind==='nod'?wave:0;
      const yawn=f.yawn*(1-link.cover);
      const breath=f.breathe*(1-.75*nap);
      const tilt=clamp(K.cat.head.rotation.z,-.38,.38);
      const side=smooth(.04,1,roll)*nap;
      const rocking=standing*(1-(f.turn?.hurry||0))*sin(3*yaw);
      const shift=.019*rocking;
      const frontShift=forward*.19+.10*grip;
      const leftShift=lean*(.057+.135*smooth(.32,1,Math.abs(lean)));
      base.copy(seat);
      base.x+=leftShift+shift*cos(yaw)-.038*f.space+.018*link.lean+.11*side;
      // Leave room for the upper arms between the sleeves and knees.
      // Rolling onto one cheek brings the near shoulder further back.
      const kneesBack=(board?.08:.18+.095*smooth(.04,.6,side))*smooth(.11,.575,nap);
      base.z-=kneesBack;
      base.z+=frontShift+.052*f.hoist-(board?.026:.57)*nap-pivotDepth*standing-shift*sin(yaw);
      // Slide back before the hands arrive. Keep the shoulders
      // lowered until the seated pose has cleared the keyboard again.
      const seatedMeal=restDepth?0:Math.max(smooth(.012,.73,lying),stowing?dining.weight:0);
      base.z-=.427*seatedMeal;
      const farCup=(meal?.extra||0)*dining.reach;
      base.x-=.094*dining.reach+.21*farCup;
      base.z+=.148*dining.reach+.102*farCup;
      // Shift the hips back a little if a long fluke has to fit between
      // the skirt and the key. The hands still reach their exact targets.
      const overhang=finScale()-1;
      if(f.space && overhang>0){
        const bar=K.keyboard.keyTop(K.keyboard.resolve('Space'),guide);
        const room=.26*smooth(.74,.59,bar.x)+.66*forward-.17*smooth(.32,.386,bar.z);
        base.z-=overhang*f.space*Math.max(0,room);
      }
      base.y+=.001+.011*standing*Math.abs(sin(yaw*3))+.02*f.hoist;
      turn.setFromAxisAngle(vertical,yaw);
      body.updateWorldMatrix(true,false);
      root.matrix.copy(inverse.copy(body.matrixWorld).invert()).multiply(matrix.compose(base,turn,unit));
      root.matrixWorldNeedsUpdate=true;
      turnJoint(pelvis,0,0,-.018*rocking);
      const bent=1.60*nap-.108*stretch+.046*invite+.038*temper*(1-f.lift)+.063*link.focus-.058*link.stretch;
      const working=ready*(1-grip)*(1-nap);
      const shoulderReach=.58*forward+.32*keyLean.x+.17*Math.abs(lean)+.104*grip+.11*working;
      const pitch=bent+.061*standing+shoulderReach+.058*tracking+.085*wipe+.31*dining.weight-.173*dining.raise-.092*yawn+.047*settle;
      const yawBody=-.392*dining.reach-.146*farCup+.13*lead+.093*tracking+.10*f.headYaw-.096*lean-.39*side;
      const braced=grip*smooth(-.60,-1.02,lean)*smooth(1,1.18,look?.figureShape?.head??1);
      const bank=.062*stretchSide+.327*dining.reach+.238*farCup-(.43-.15*braced)*lean-.04*tracking-.071*link.lean-.078*rocking+.27*side;
      turnJoint(spine,pitch*.76,yawBody*.65,bank*.75);
      turnJoint(chest,pitch*.24,yawBody*.35,bank*.25);
      offset(spine,-.19*dining.reach-.53*farCup+.073*lean+.39*S.rubLean+.021*link.lean+watch.shift,
        breath-.056*seatedMeal+.24*S.rubLift-.461*nap+.197*board*nap+.061*yawn+.037*stretch-.037*forward+.027*link.beat+.064*link.stretch,
        kneesBack+.075*forward+.15*keyLean.x+.28*nap-.021*stretch+.027*breath+.073*working+.091*seatedMeal);
      if(advance){
        hairYaw+=(yawBody+lead+.69*f.headYaw-hairYaw)*approach(5.9,dt);
        hairPitch+=(pitch-hairPitch)*approach(6.7,dt);
        tailWag+=(lean-tailWag)*approach(5.4,dt);
      }
      const work=clamp(forward+grip,0,1);
      const rub=S.rubLift;
      const ease=1-nap;
      const sleepy=1-alert;
      // Turn toward the supporting arm and settle the cheek onto it.
      // Release this lean as she rolls into the side-sleep pose.
      const cheek=nap*sleepy*(1-side);
      const headPitch=(-.327+.17*f.gaze[1]+.49*tracking*focusY+.13*work+.13*f.open-.32*yawn-.151*stretch+
        .08*settle+.12*wipe+.13*nod-.58*rub+watch.pitch+(link.pitch||0)+
        .293*dining.weight-.105*dining.raise-(dining.water?.217*dining.contact:.126*dining.carry)+.041*dining.swallow)*ease+
        nap*(-.295-.095*alert+.087*side)+(f.turn?.pitch||0);
      const headYaw=yaw+lead-.382*dining.glance+(.73*f.headYaw+.39*tracking*focusX+.15*wipe+watch.yaw)*ease-
        .15*nap-.23*side-.38*cheek+.044*rocking;
      const headRoll=(.8*tilt-.09*invite+.103*stretchSide+.079*settle-.132*wipe+watch.roll+.68*link.roll)*ease+
        .14*nap+.25*cheek+.771*side;
      turnJoint(neck,-.36*pitch,.13*lead,0);
      head.getWorldPosition(p1);
      p1.y+=.099*side+.012*working-.014*nap-.016*cheek;
      p1.z+=.089*nap+.093*side+.106*cheek-.10*working;
      euler(skullQ,headPitch,headYaw,headRoll);
      gesture.rotate(skullQ,head);
      const headScale=1.018*clamp(look?.figureShape?.head??1,.84,1.18);
      // Leave shoulder room on a large custom head. The little fluke
      // tips back instead of lowering the chin into the sleeves.
      const largeHead=Math.max(0,headScale-1.018);
      // A larger cheek settles closer to the wrist, clear of the sleeve seam.
      if(largeHead && cheek)p1.addScaledVector(p2.set(.25,-.25,.095),largeHead*cheek);
      p1.y-=(.039+.064*standing+.19*largeHead)*ease;
      p1.y+=.058*braced;
      // The cheek rests on the bent forearm. A smaller head reaches
      // the hand sooner as she tips to one side.
      p1.y+=nap*((.46-.19*side)*Math.max(0,headScale-1)+.19*Math.min(0,headScale-1));
      place(head,p1,skullQ,stretchVector.setScalar(headScale));
      head.scale.setScalar(headScale);
      const lag=clamp(hairYaw-(yawBody+lead+.69*f.headYaw),-.29,.29);
      const hairBend=clamp(hairPitch-pitch,-.36,.36);
      if(advance){
        // Sample after the authored head gesture. Dampen the recoil near
        // the desk, the drinking hand and the cheek supporting a nap.
        angles.setFromQuaternion(q1.copy(turn).invert().multiply(skullQ),'YXZ');
        hairAim.set(angles.x,angles.y,angles.z);
        if(!initialized)hairMotion.set(hairAim);
        hairLag.subVectors(hairMotion.step(hairAim,dt),hairAim)
          .clampScalar(-.24,.24).multiplyScalar(ease*(1-standing)*(1-dining.weight)*(1-.8*ready));
      }
      const fall=.46*hairLag.z-.20*headRoll*ease*(1-standing)*(1-dining.weight);
      // The long locks fall behind the shoulders. As she folds over her
      // hands the tips fan over her back while her head continues to tilt.
      const clearance=largeHead*(.41*nap+.92*side*(1-nap));
      function drape(b,s){
        const tilt=(s?1.085:1.31)*nap+clearance;
        const anchor=q1.copy(skullQ).slerp(turn,nap*.88);
        p1.subVectors(rest.get(b).at,restHead).multiplyScalar(headScale).applyQuaternion(anchor).add(headAt);
        q2.copy(skullQ).slerp(turn,.89*nap);
        q2.multiply(euler(q1,.234+.17*hairBend+tilt+.249*hairLag.x,
          .21*lag-s*.10*nap+.21*hairLag.y,
          (s?s*.018*sin(t*1.93-s):.012*sin(t*1.5))+.043*tailWag+(s?.81:1)*fall));
        place(b,p1,q2,stretchVector);
      }
      const restHead=restPoseHead;
      head.getWorldPosition(headAt);
      drape(req('Hair'),0);
      const shoulderRoom=smooth(0,.182,largeHead)*ease;
      // The crest trails the first glance, before the shoulders dip.
      const tipBack=(.63+.062*standing+.36*(1-standing**3)*Math.abs(lead))*shoulderRoom+.218*seatedMeal;
      turnJoint(crest,.018*sin(t*2.5)+.19*hairBend-tipBack+.34*hairLag.x,
        .14*lag+.26*hairLag.y,.042*sin(t*1.96)-.1*lean+.67*hairLag.z);
      for(const [i,l] of limbs.entries()){
        const s=l.sign;
        drape(req('Hair.'+l.suffix),s);
        // Fold the lower fin and flyaway above the supporting arm. Swing
        // the temple locks back over the shoulders at their full length.
        const tuck=s<0?nap*smooth(.14,.51,headRoll):0;
        const strand=req('Strand.'+l.suffix);
        if(link.phones)offset(strand,-.211*s,.012,-.041);
        else turnJoint(strand,.055*hairBend,.11*lag,s*(.022*sin(3*t+i)+.07*lag)-.61*tuck+.25*fall);
        const lock=req('Lock.'+l.suffix);
        const trim=garment?1-nap:0;
        turnJoint(lock,.042*hairBend+(s<0?1.72:1.12)*nap-.177*trim,.17*lag+.19*hairLag.y,
          .06*lag+.6*fall+s*(.54*nap+.028*sin(t*2.12+i)+.061*trim));
        if(garment)offset(lock,s*(.035+.055*nap),0,.057*trim);
        if(tuck)offset(lock,.077*tuck,.071*tuck,-.018*tuck);
        turnJoint(req('Crest.'+l.suffix),.065*sin(t*1.76+i),-.09*lean,
          s*(.039*sin(t*2.6-i)+.068*yawn));
        const ear=f.ears[i];
        turnJoint(l.ear,0,0,-.92*tuck+s*(.12*yawn-.11*f.cross)+
          ((ear?.group.rotation.z||0)+s*(ear?.tilt||0))*.53);
        l.ear.scale.setScalar(link.phones?.44:clamp(look?.figureShape?.ears??1,.70,1.4));
        turnJoint(l.clavicle,.04*reach,.175*lean-.18*s*forward,s*(.045*work-.042*wipe));
        offset(l.clavicle,s*(.18*((look?.figureShape?.girth??1)-1)+.03*shoulderRoom+(.078+.05*shoulderRoom)*stretch),
          -.031*shoulderRoom+(.068-.048*shoulderRoom)*armReach(s)+.024*temper*(1+f.lift),.06*stretch);
        turnJoint(req('Foot.'+l.suffix),.033*rocking*s,.031*standing*s,.009*sin(t*4+i)*stretch);
      }
      showMeal(t);
      // Keep the fluke clear of the rising hand. If Space follows, it
      // starts from the same open curve as a regular keyboard stroke.
      if(advance){
        const hand=f.paws.R;
        const busy=hand.riseKey || wakeReach>.5 && (hand.down || f.space);
        wakeReach+=((busy?1:0)-wakeReach)*approach(busy?14:3.3,dt);
      }
      const thump=f.thump*(1-smooth(.02,.63,wakeReach));
      for(const l of limbs){targets(l,f,advance,side,thump);solveHand(l,f,side);}
      poseTail(f,thump);
      const shadeDown=nap*(.14+sleepy*.86);
      const closure=Math.max(f.blink,shadeDown,side,smooth(.042,.51,yawn),.89*wipe,
        smooth(.21,.87,stretch),.125*dining.weight+.26*dining.contact+.35*dining.swallow);
      const chatter=pulse(f.speakAge,.05,.21,.23,.4)+pulse(f.speakAge,.46,.55,.59,.72);
      const open=Math.max(f.open,.31*chatter,(dining.water?.266:.649)*dining.contact,dining.chew,.07*wipe,.43*link.smile);
      blink=Math.max(closure,blink-15*dt);
      jaw=Math.max(open,jaw-5.4*dt);
      morph(req('Mouth'),'Open',jaw);
      morph(req('Mouth'),'Angry',f.cross*(1-jaw));
      morph(req('Face'),'Open',jaw);
      faceFeel.x=Math.max(.85*f.blush,.47*link.smile);
      const size=clamp(((look?.figureShape?.eyes??1)-1)/.18,-1,1);
      for(const [i,l] of limbs.entries()){
        const lid=clamp(Math.max(blink,f.eyes[i]?.closure||0,.27*f.cross),0,1);
        const attentive=1-lid;
        for(const layer of [l.eye,l.iris,l.lashes]){
          morph(layer,'Blink',lid);
          morph(layer,'Size',size*attentive);
        }
        morph(l.lashes,'Angry',f.cross*attentive);
        morph(l.lashes,'Doze',lid*nap);
        morph(l.iris,'SightX',(-.65*dining.glance+f.gaze[0]+(.9*focusX-f.gaze[0])*tracking)*attentive);
        const sight=-f.gaze[1]-(.85*focusY-f.gaze[1])*tracking-.48*dining.weight+.32*dining.contact;
        morph(l.iris,'SightY',K.mix(sight,.81,link.lookUp)*attentive);
        l.eye.visible=l.iris.visible=lid<.955;
      }
      fitHeadwear();
      fitNeckwear();
      syncInk();
      root.updateWorldMatrix(true,true);
      shade.update();
      initialized=true;
    }

    const stretchVector=V(),headAt=V(),restPoseHead=rest.get(head).at;
    function bounds(anger){
      let left=Infinity,right=-Infinity,top=anger?-Infinity:Infinity,bottom=-top;
      // A skipped render still has to refresh the attached skin's bind
      // inverse. updateWorldMatrix alone omits SkinnedMesh.updateMatrixWorld.
      root.updateWorldMatrix(true,false);
      root.updateMatrixWorld(true);
      const project=mesh=>{
        if(!mesh.isMesh || !mesh.visible || (anger && !/^(Face|Ear|Hair • crown)/.test(mesh.name)))return;
        const positions=mesh.geometry.attributes.position;
        for(let i=0;i<positions.count;i++){
          if(mesh.isSkinnedMesh)mesh.boneTransform(i,p1);
          else p1.fromBufferAttribute(positions,i);
          p1.applyMatrix4(mesh.matrixWorld).project(K.camera);
          const x=anger?p1.x:(1+p1.x)*innerWidth*.5;
          const y=anger?p1.y:(1-p1.y)*innerHeight*.5;
          left=Math.min(left,x);right=Math.max(right,x);
          top=anger?Math.max(top,y):Math.min(top,y);
          bottom=anger?Math.min(bottom,y):Math.max(bottom,y);
        }
      };
      for(const mesh of surfaces)project(mesh);
      if(!anger){
        // Wardrobe previews crop to this rectangle, including the ribbons,
        // clips and headwear mounted outside the skinned figure.
        const include=group=>{
          if(!group?.visible)return;
          group.updateWorldMatrix(true,true);
          group.traverseVisible(project);
        };
        for(const {node} of hatHomes)include(node);
        for(const anchor of Object.values(attachmentAnchors))if(anchor.children.length)include(anchor);
        include(phones);
        return {left,right,top,bottom};
      }
      eyePin.getWorldPosition(p1).applyMatrix4(K.camera.matrixWorldInverse);
      return {left,right,top,bottom,depth:-p1.z};
    }
    function resetMotion(){
      previous=null;initialized=false;gesture.reset();balance.set(load.setScalar(0));keyLean.set(0);
      seatedGesture=null;invite=temper=fists=stretchAge=stretchSide=coverMouth=0;
      hairMotion.set(hairLag.setScalar(0));
      dining.weight=dining.across=dining.reach=dining.glance=0;stowing=null;
      yaw=lead=roll=lean=forward=grip=tracking=focusX=focusY=wakeReach=blink=jaw=wear=reach=wipe=nap=restDepth=hairYaw=hairPitch=tailWag=0;
      watch.yaw=watch.pitch=watch.roll=watch.shift=ready=linger=0;
      for(const l of limbs){
        l.mode='home';l.brush=l.aim=0;l.fromTap=l.fromMouse=l.fromWake=l.fromFace=false;l.age=1;l.key=l.strike=null;l.mouse=l.grip=l.fold=l.twist=l.press=l.pat=l.plant=l.overFin=0;l.perch=1;
        l.returningKey=null;l.toe.position.copy(l.padHome);
        l.shoulderLead.setScalar(0);
      }
      finishMeal();
    }
    function detach(){
      for(const p of K.keyboard.shadePaws)p.set(0,12,0);
      phones=null;
      if(lastDress?.children[0])lastDress.children[0].visible=true;
      root.parent?.remove(root);
      for(const {node,p,q,s} of [...hatHomes,collarHome]){
        node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s);
      }
      resetMotion();
    }
    return {
      get dish(){return dish;},
      get surfaces(){return hitSurfaces;},
      root,attachmentAnchors,eyewearMount,resetMotion,fitHeadwear,fitPhones,fitGarment,colors,detach,
      attach(){
        body.add(root);root.matrixAutoUpdate=false;
        root.matrix.makeTranslation(seat.x,seat.y,seat.z);
        resetMotion();
      },
      animate(frame){
        if(frame.turn){yaw=frame.turn.yaw;lead=frame.turn.lead;}
        previous=frame;pose(frame,true);
      },
      turnFrame(angle,headLead=0){
        yaw=angle;lead=headLead;
        if(previous)pose(previous,false);
        if(K.shopItems?.outfitAnchor.children.length)fitGarment(K.shopItems.outfitAnchor);
      },
      gestureDuration:gesture.duration,
      outerKeyLoad(key,side){
        const l=handOf(side);
        return smooth(.36,1.03,Math.abs(K.keyboard.keyTop(key,p1).x-support(l,l.home).x));
      },
      foldingPaw:side=>handOf(side).fold>.18,
      playPad:(side,out)=>position(handOf(side).toe,out),
      fitFlag,
      seatedPad(side,out){support(handOf(side),out);return true;},
      mouthPosition:out=>position(mouth,out),
      eyeCenter:out=>position(eyePin,out),
      groomContact(out){
        const act=previous?.state.act;
        washAt(out,act?.kind==='groom'?(previous.t-act.t0)/act.dur:0);
        return true;
      },
      speechAnchor:out=>position(crown,out),
      tailImpact:out=>position(tailTip,out),
      angerScreenBounds:()=>bounds(true),screenBounds:()=>bounds(false),
      hitRegion:hit=>/Face|Hair|Temple|Eye|Iris|Lashes|Mouth|Crest|Ear/.test(hit.object.name)?'pet':'drag',
      get rolling(){return roll;},
      dispose(){
        detach();
        clearMeal();
        shade.dispose();
        disposeOutline();
        pin?.children[0].geometry.dispose();
        for(const [arm,{bare,short}] of coveredArms){arm.geometry=bare;short.dispose();}
        for(const mat of materials)mat.dispose();
        for(const geo of new Set(surfaces.map(m=>m.geometry)))geo.dispose();
        for(const texture of textures)texture.dispose();
        for(const skeleton of new Set(surfaces.map(m=>m.skeleton)))skeleton.dispose();
      }
    };
  };
})();
