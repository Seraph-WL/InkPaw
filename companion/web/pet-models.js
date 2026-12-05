// Original species geometry follows the existing head, ear, paw and articulated tail rig.
'use strict';
K.createPetModels = function ({head, body, headMesh, headRim, bodyMesh, bodyRim, ears, eyes, hind, arms, face, V}) {
  const dog = new THREE.Group(), whale = new THREE.Group(), tailEnd = new THREE.Group();
  tailEnd.name='petTailTip';
  head.add(dog, whale);
  K.scene.add(tailEnd);
  const dark=K.flat('#72422a'), light=K.flat('#fff1d5'), main=K.flat('#4278cc'), detail=K.flat('#453630');
  const unitSphere = new THREE.SphereGeometry(1, 32, 22);
  function oval(parent, material, position, scale) {
    const mesh = new THREE.Mesh(unitSphere,material);
    mesh.position.set(...position);mesh.scale.set(...scale);parent.add(mesh);return mesh;
  }
  function foil(parent, material, outline, depth, at) {
    const shape=new THREE.Shape();shape.moveTo(...outline[0]);
    for(const segment of outline.slice(1))shape.bezierCurveTo(...segment);
    const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.014,bevelThickness:.014,bevelSegments:2,curveSegments:12});
    const m=new THREE.Mesh(geo,material);m.position.set(...at);parent.add(m);return m;
  }
  const curlFur=K.flat('#292932'),curlInner=K.flat('#958185');
  const curlEars=ears.map(e=>{
    const g=new THREE.Group();e.group.add(g);g.name=e.s<0?'inkEarLeft':'inkEarRight';
    // Both tips turn back towards the centre, with an exposed rounded inner fold.
    const shell=foil(g,curlFur,[[-.168,.035],[-.12,.12,-.066,.189,-.005,.227],
      [-.053,.24,-.054,.29,.005,.305],[.117,.332,.206,.221,.23,.075],
      [.18,-.005,-.038,-.041,-.168,.035]],.079,[0,0,.013]);
    shell.scale.x=e.s;
    const fold=foil(g,curlInner,[[-.060,.091],[-.034,.154,.011,.217,.055,.236],
      [.092,.249,.118,.225,.122,.201],[.091,.207,.055,.189,.048,.165],
      [.084,.162,.112,.118,.128,.077],[.038,.087,-.002,.084,-.060,.091]],.01,[0,0,.097]);
    fold.scale.x=e.s;
    return g;
  });
  // A tapered, feathered ear hanging from the same pivot as the interactive rig.
  const dogEars = ears.map(e=>{
    const g=new THREE.Group();e.group.add(g);g.name=e.s<0?'dogEarLeft':'dogEarRight';
    g.position.set(e.s*.18,-.035,.115);
    const ear=foil(g,dark,[[0,.12],[.10,.12,.205,.02,.22,-.13],
      [.258,-.31,.245,-.48,.162,-.55],[.08,-.57,.073,-.51,.057,-.50],
      [.024,-.53,-.024,-.49,-.03,-.44],[-.12,-.48,-.126,-.34,-.13,-.23],
      [-.14,-.08,-.09,.07,0,.12]],.092,[0,0,0]);
    ear.scale.x=e.s;
    const fold=foil(g,main,[[0,0],[.105,-.06,.132,-.245,.085,-.40],
      [.08,-.27,-.012,-.20,-.015,-.08],[-.02,-.06,-.02,-.02,0,0]],.012,[0,-.018,.104]);
    fold.scale.x=e.s;
    return g;
  });
  const muzzleMat=K.flat('#dfb181'), coatTrim=K.flat('#ad754e');
  for (const side of [-1,1]) {
    oval(dog,muzzleMat,[side*.075,-.144,.471],[.151,.108,.13]);
    const brow=oval(dog,coatTrim,[side*.259,.195,.37],[.095,.033,.032]);brow.rotation.z=side*.2;
    for(let i=0;i<3;i++)oval(dog,dark,[side*(.105+.027*i),-.142+.014*(i%2),.578],[.009,.009,.009]);
  }
  oval(dog,main,[0,-.035,.445],[.108,.13,.149]);
  oval(dog,detail,[0,-.087,.594],[.101,.061,.04]);
  const mouthTone=K.flat('#644352');
  const dogJaw=oval(dog,mouthTone,[0,-.236,.527],[.049,.01,.016]);
  const dogTongue=oval(dog,K.flat('#d48589'),[.04,-.245,.51],[.044,.057,.022]);
  oval(dog,K.flat('#c2a39a'),[-.028,-.060,.627],[.025,.007,.004]);
  const mane=new THREE.Group();head.add(mane);
  const tufts=K.flat('#f4e9d8');
  for(const side of [-1,1]){
    const lock=foil(mane,tufts,[[0,.035],[.088,-.026,.148,-.118,.197,-.12],
      [.157,-.165,.118,-.174,.082,-.161],[.095,-.208,.104,-.234,.117,-.254],
      [.026,-.248,-.034,-.159,-.05,-.104],[-.057,-.056,-.037,-.005,0,.035]],.055,[side*.441,-.075,.079]);
    lock.scale.x=side;
  }
  const whaleSkin=new THREE.ShaderMaterial({uniforms:{top:{value:main.color},belly:{value:light.color}},
    vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'uniform vec3 top,belly;varying vec3 p;void main(){float line=-.22+.075*p.x+.12*exp(-5.0*(p.x+.7)*(p.x+.7))+.035*sin(4.0*p.x);float pale=1.0-smoothstep(line-.014,line+.014,p.y);float shade=.86+.14*smoothstep(-.24,.45,p.y);float spot=1.0-smoothstep(.7,1.0,length((p.xy-vec2(.07,.29))/vec2(.067,.025)));spot+=1.0-smoothstep(.7,1.0,length((p.xy-vec2(.202,.246))/vec2(.046,.018)));spot+=1.0-smoothstep(.7,1.0,length((p.xy-vec2(.155,.34))/vec2(.035,.019)));vec3 blue=mix(top*shade,belly,.19*spot*step(.11,p.z));gl_FragColor=vec4(mix(blue,belly,pale),1.0);}'});
  // Wide rostrum on the left and a narrowing tailstock on the right.
  const hullGeo=new THREE.SphereGeometry(1,48,32),hullV=hullGeo.attributes.position;
  for(let i=0;i<hullV.count;i++){
    const x=hullV.getX(i),y=hullV.getY(i),z=hullV.getZ(i),t=(x+1)*.5;
    const girth=1.20-.87*K.smooth(.44,1,t);
    hullV.setXYZ(i,.97*x-.025,girth*.53*y+.18*K.smooth(.4,1,t),girth*.55*z-.11*t);
  }
  hullGeo.computeVertexNormals();const hull=new THREE.Mesh(hullGeo,whaleSkin);hull.position.set(.005,-.16,-.005);whale.add(hull);hull.name='whaleBody';
  function onHull(x,y){
    const u=(x+.02)/.97,t=(u+1)/2,girth=1.20-.87*K.smooth(.44,1,t);
    const v=(y+.16-.18*K.smooth(.4,1,t))/(girth*.53);
    return [x,y,Math.sqrt(Math.max(0,1-u*u-v*v))*girth*.55-.11*t+.015];
  }
  const whaleJaw=oval(whale,mouthTone,[-.53,-.239,.459],[.087,.01,.024]);
  function crease(parent,material,points,r=.009){
    const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v=>V(...v))),16,r,6,false);
    const m=new THREE.Mesh(tube,material);parent.add(m);return m;
  }
  crease(whale,detail,[onHull(-.934,-.254),onHull(-.77,-.326),onHull(-.55,-.337),onHull(-.394,-.289)],.012);
  const pleat=K.flat('#a6cedd');
  for(let i=0;i<3;i++)crease(whale,pleat,[onHull(-.68+.107*i,-.401),onHull(-.62+.109*i,-.443),onHull(-.48+.11*i,-.491)],.006);
  const dorsal=foil(whale,dark,[[0,0],[.053,.068,.139,.156,.249,.175],[.186,.077,.229,.018,.294,-.025],[.174,-.024,.068,-.025,0,0]],.052,[.35,.224,-.11]);
  dorsal.rotation.y=-.15;
  for(const side of [-1,1]){
    const vent=oval(whale,dark,[-.28+side*.047,.37,.094],[.012,.009,.042]);vent.rotation.z=side*.22;
    const lobe=foil(tailEnd,main,[[0,0],[.11,.145,.266,.23,.404,.22],[.365,.124,.253,-.011,.087,-.061],[.046,-.067,.016,-.046,0,0]],.049,[0,0,0]);
    lobe.scale.set(side*1.05,.88,1);
  }
  const flukes=[...tailEnd.children];
  const fins=arms.map(a=>{
    const geo=new THREE.SphereGeometry(1,26,16),v=geo.attributes.position;
    for(let i=0;i<v.count;i++){const z=v.getZ(i),t=(z+1)/2;
      v.setXYZ(i,v.getX(i)*(1-.72*t)+a.s*.68*Math.sin(t*Math.PI),v.getY(i),z);}
    geo.computeVertexNormals();const fin=new THREE.Mesh(geo,main);fin.name=a.s<0?'whaleFinLeft':'whaleFinRight';K.scene.add(fin);return fin;
  });
  const eyeHome=eyes.map(e=>e.group.position.clone());
  const anchorMap={head,body,leftEar:ears[0].group,rightEar:ears[1].group,tail:tailEnd};
  let extras=[], partsKey='', current='cat';
  function replaceParts(parts) {
    const key=JSON.stringify(parts||[]);if(partsKey===key)return;partsKey=key;
    for(const mesh of extras){mesh.parent.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
    extras=(parts||[]).map(p=>{
      let g;
      switch(p.geometry){
        case 'sphere':g=new THREE.SphereGeometry(.5,20,14);break;
        case 'cone':g=new THREE.ConeGeometry(.5,1,22);break;
        case 'box':g=new THREE.BoxGeometry(1,1,1);break;
        case 'cylinder':g=new THREE.CylinderGeometry(.5,.5,1,22);break;
      }
      const mesh=new THREE.Mesh(g,K.flat(p.color));mesh.userData.anchor=p.anchor;
      mesh.position.fromArray(p.position);mesh.scale.fromArray(p.size);
      mesh.rotation.set(...p.rotation.map(THREE.MathUtils.degToRad));
      anchorMap[p.anchor].add(mesh);return mesh;
    });
  }
  const tailDir=V(),finBase=V(),finDirection=V(),forward=V(0,0,1);
  return {
    reanchor(map){
      for(const mesh of extras){const key=mesh.userData.anchor,parent=map?.[key]||anchorMap[key];
        if(parent!==mesh.parent)parent.add(mesh);}
    },
    get species(){return current;},
    yawn(amount){
      for(const jaw of [dogJaw,whaleJaw])jaw.visible=amount>.03;
      dogJaw.scale.set(.052+.051*amount,.01+.091*amount,.038);
      dogJaw.position.y=-.215-.056*amount;
      whaleJaw.scale.set(.087,.003+.055*amount,.027);
      whaleJaw.position.y=-.254-.021*amount;
      dogTongue.position.z=.51+.076*amount;
    },
    lick(amount){
      dogTongue.scale.y=.044+amount*.085;
      dogTongue.position.y=-.241-.036*amount;
    },
    get whale(){return current==='whale'||current==='whalegirl';},
    fins,
    petMeshes:()=>current==='whale'||current==='whalegirl'?[hull]:[headMesh,...(current==='dog'?dogEars.map(g=>g.children[0]):ears.map((e,i)=>curlEars[i].visible?curlEars[i].children[0]:e.mesh))],
    apply(c,profile,long){
      current=c.species||'cat';
      const fish=current==='whale'||current==='whalegirl',puppy=current==='dog';
      dog.visible=puppy;whale.visible=fish;
      main.color.set(c.fur);light.color.set(c.light||c.fur);dark.color.set(c.point||c.tabby||c.fur);detail.color.set(c.nose||'#303c43');
      dogTongue.visible=puppy;
      muzzleMat.color.copy(main.color).lerp(light.color,.63);coatTrim.color.copy(main.color).lerp(light.color,.54);
      mane.visible=long&&!fish&&!puppy;
      tufts.color.set(c.light||c.fur);
      mane.scale.set(profile.mane||1,profile.mane||1,1);
      pleat.color.copy(light.color).lerp(main.color,.28);
      headMesh.visible=headRim.visible=bodyMesh.visible=bodyRim.visible=!fish;
      face.visible=current==='cat'&&(c.showFace??!!c.nose);
      curlFur.color.set(c.fur);curlInner.color.set(c.inner||'#897a82');
      ears.forEach((e,i)=>{
        curlEars[i].visible=current==='cat'&&!!c.inkPaw;
        e.mesh.visible=e.rim.visible=current==='cat'&&!curlEars[i].visible;
        dogEars[i].visible=puppy;
      });
      eyes.forEach((e,i)=>{e.group.position.copy(eyeHome[i]);
        e.group.position.x*=profile.eyeGap||1;
        if(puppy)e.group.position.set(e.s*.242,.079,.428);
        if(fish)e.group.position.set(...onHull(e.s<0?-.56:.105,-.119));
        e.round=fish||puppy;e.softEye=!!c.ragdollV;
        e.iris.scale.set(fish?.114:puppy?.141:.155,fish?.109:puppy?.118:c.ragdollV?.127:.14,1);
      });
      for(const item of flukes)item.visible=fish;
      for(const p of hind){p.visible=p.userData.rim.visible=!fish;}
      arms.forEach((a,i)=>{fins[i].visible=fish;a.paw.visible=a.rim.visible=!fish;for(const m of [...a.limb.meshes,...a.limb.rims])m.visible=!fish;});
      replaceParts(c.parts);
    },
    placeFin(arm){
      const fin=fins[arm.s<0?0:1];head.localToWorld(finBase.set(arm.s*.55,-.361,.18));
      finDirection.subVectors(arm.paw.position,finBase);
      fin.position.copy(finBase).lerp(arm.paw.position,.5);
      fin.scale.set(.182,.116,finDirection.length()*.53);
      fin.quaternion.setFromUnitVectors(forward,finDirection.normalize());
    },
    placeTail(end,before){
      if(!flukes[0].visible && !extras.some(mesh=>mesh.parent===tailEnd))return;
      tailEnd.position.copy(end);tailDir.subVectors(end,before).normalize();
      tailEnd.rotation.set(-.15,0,Math.max(-.32,Math.min(.36,.1+Math.atan2(-tailDir.x,tailDir.y)*.23)));
    }
  };
};
