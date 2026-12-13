// Original desk props. The product portraits are rendered from the same geometry.
'use strict';
(() => {
  const V = (x,y,z) => new THREE.Vector3(x,y,z);
  const group = () => new THREE.Group();
  function part(parent, geometry, color, x=0, y=0, z=0) {
    const normal=geometry.attributes.normal, tones=new Float32Array(normal.count*3);
    const tint=new THREE.Color(color);
    for(let i=0;i<normal.count;i++){
      const shade=.82+.18*(normal.getY(i)*.75-normal.getX(i)*.4+normal.getZ(i)*.38);
      tones[i*3]=tint.r*shade; tones[i*3+1]=tint.g*shade; tones[i*3+2]=tint.b*shade;
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(tones,3));
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function oval(g,c,x,y,z,a,b,d){
    const m=part(g,new THREE.SphereGeometry(1,18,12),c,x,y,z);m.scale.set(a,b,d);return m;
  }
  function disk(g,c,y,rt,rb,h,x=0,z=0){
    return part(g,new THREE.CylinderGeometry(rt,rb,h,36),c,x,y,z);
  }
  function line(g,c,points,r=.02){
    const curve=new THREE.CatmullRomCurve3(points.map(v=>V(...v)));
    return part(g,new THREE.TubeGeometry(curve,Math.max(8,points.length*3),r,7,false),c);
  }
  function plate(g,c,coords,z=.0,depth=.035){
    const s=new THREE.Shape();
    for (const [i,[x,y]] of coords.entries()) { if(i===0)s.moveTo(x,y);else s.lineTo(x,y); }
    s.closePath();
    return part(g,new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false}),c,0,0,z);
  }
  function ring(g,c,x,y,z,r,t){
    const m=part(g,new THREE.TorusGeometry(r,t,8,48),c,x,y,z);m.rotation.x=Math.PI/2;return m;
  }
  function fishBiscuit(g,x,y,z,turn){
    const f=group();g.add(f);f.position.set(x,y,z);f.rotation.set(-Math.PI/2,0,turn);f.scale.setScalar(.37);
    plate(f,'#d99a49',[[-.24,0],[-.42,.19],[-.42,-.19],[-.24,-.05]],0,.075);
    oval(f,'#eab363',0,0,.04,.32,.18,.095);
    oval(f,'#68442c',.16,.05,.115,.029,.029,.016);
  }
  function kibble(g) {
    disk(g,'#2b675d',.09,.54,.48,.15);disk(g,'#7bb9a5',.17,.53,.54,.09);
    ring(g,'#e1ead2',0,.23,0,.48,.05);disk(g,'#825333',.226,.47,.47,.025);
    for(let i=0;i<8;i++){
      const a=i*2.39996,r=.12+.22*(i%3)/2;
      fishBiscuit(g,Math.cos(a)*r,.285+i%2*.021,Math.sin(a)*r,a);
    }
    for(let i=-2;i<=2;i++)oval(g,'#f1d184',i*.135,.12,Math.sqrt(.53**2-(i*.135)**2),.024,.035,.011);
  }
  function chickenKibble(g){
    disk(g,'#795044',.09,.46,.50,.13);
    disk(g,'#c3754e',.165,.49,.46,.12);
    ring(g,'#f5ce9a',0,.23,0,.46,.04);
    disk(g,'#895330',.221,.43,.42,.035);
    for(let i=0;i<15;i++){
      const a=i*2.39996,r=.095*Math.sqrt(i);
      const nugget=oval(g,i%3===0?'#f2c47e':'#dfa05c',r*Math.cos(a),.264+.018*(i%2),r*Math.sin(a),.089,.063,.071);
      nugget.rotation.y=a;
    }
    const tag=group();g.add(tag);tag.position.set(0,.145,.48);
    oval(tag,'#ffdda4',0,0,.01,.10,.029,.012);
    for(const side of [-1,1])for(const y of [-.021,.021])
      oval(tag,'#ffdda4',side*.084,y,.01,.032,.027,.012);
  }
  function tennisBall(g){
    const ball=group();g.add(ball);ball.name='feltBall';ball.position.y=.40;
    ball.rotation.z=-.42;
    oval(ball,'#a3c74a',0,0,0,.395,.395,.395);
    // One continuous inset seam curves around opposite faces of the ball.
    const seam=[];
    for(let i=0;i<96;i++){
      const a=2*Math.PI*i/96,lat=.64*Math.cos(2*a),r=.395*Math.cos(lat);
      seam.push(V(r*Math.cos(a),.395*Math.sin(lat),r*Math.sin(a)));
    }
    const loop=new THREE.CatmullRomCurve3(seam,true);
    part(ball,new THREE.TubeGeometry(loop,96,.017,6,true),'#fff2bc');
  }
  function mousse(g){
    disk(g,'#5e716e',.07,.43,.4,.11);disk(g,'#e77f64',.22,.43,.43,.25);
    disk(g,'#f7d49c',.23,.435,.435,.115);ring(g,'#9aada7',0,.354,0,.401,.04);
    disk(g,'#c06a50',.349,.396,.396,.025);
    const lid=disk(g,'#c7d6cd',.54,.389,.389,.025,0,-.24);lid.rotation.x=-.87;
    const pull=part(lid,new THREE.TorusGeometry(.11,.027,7,28),'#627971',0,.03,-.10);pull.rotation.x=Math.PI/2;
    for(let i=0;i<3;i++){
      const x=-.18+i*.17,z=i===1?.12:0;
      const dollop=oval(g,'#f9a88c',x,.37,z,.143,.103,.16);dollop.rotation.z=-.21;
      line(g,'#ffe3ba',[[x-.07,.45,z+.05],[x,.46,z+.025],[x+.075,.441,z]],.013);
    }
    const badge=group();g.add(badge);badge.position.set(0,.232,.431);badge.scale.setScalar(.45);
    oval(badge,'#357665',0,0,0,.19,.096,.021);plate(badge,'#357665',[[-.14,0],[-.27,.09],[-.27,-.09]],0,.015);
  }
  function teaser(g) {
    line(g,'#815037',[[-.49,.07,.13],[-.28,.46,.06],[.04,1.06,-.02]],.036);
    line(g,'#e8ad62',[[-.49,.07,.13],[-.43,.20,.10],[-.32,.4,.07]],.066);
    line(g,'#718071',[[.04,1.06,-.02],[.39,1.22,-.01],[.58,1.04,.01],[.54,.80,.06]],.015);
    for(const [i,c] of ['#efa56e','#75b7a0','#d87e7d'].entries()){
      const f=group();g.add(f);f.position.set(.54,.80,.06);f.rotation.z=(i-1)*.5;f.rotation.y=(i-1)*.35;
      plate(f,c,[[0,0],[-.11,-.11],[-.13,-.29],[-.09,-.24],[-.08,-.34],[.015,-.49],[.084,-.36],[.11,-.19],[.075,-.10]],0,.022);
      line(f,'#f8d3a7',[[0,-.015,.028],[-.012,-.19,.028],[.013,-.40,.028]],.009);
    }
    oval(g,'#e7bc62',.54,.81,.085,.067,.074,.059);
  }
  function yarn(g){
    const ball=group();g.add(ball);ball.position.set(-.10,.39,0);ball.rotation.z=-.42;
    oval(ball,'#6b9ea9',0,0,0,.41,.4,.405);
    for(let i=-3;i<=3;i++){
      const y=i*.093,rad=Math.sqrt(.404**2-y*y);
      ring(ball,i%2?'#8fc6ca':'#568c99',0,y,0,rad,.022);
    }
    for(let i=-2;i<=2;i++){
      const points=[];
      for(let j=0;j<=16;j++){
        const a=-1.16+j*2.30/16, y=i*.067+Math.sin(a)*.23;
        const r=Math.sqrt(.416**2-y**2);
        points.push([Math.sin(a)*r,y,Math.cos(a)*r]);
      }
      line(ball,'#aad7d1',points,.017);
    }
    line(g,'#75adb5',[[.17,.27,.25],[.31,.055,.33],[.43,.022,.41],[.65,.028,.34],[.64,.035,.18],[.52,.04,.19]],.025);
  }
  function moss(g){
    disk(g,'#8e5a3c',.055,.39,.36,.10);disk(g,'#d9ac77',.124,.39,.392,.052);
    oval(g,'#699566',0,.16,0,.34,.12,.31);
    for(let i=0;i<6;i++){
      const a=i*2.399,r=.10+i%3*.034,x=Math.cos(a)*r,z=Math.sin(a)*r,h=.27+i%3*.065;
      line(g,'#426a4b',[[x,.18,z],[x+.01,.32,z],[x-.023,h+.07,z]],.016);
      for(const side of [-1,1]){
        const leaf=oval(g,side>0?'#86b773':'#5d9970',x+side*.047,h,z,.043,.112,.052);
        leaf.rotation.z=-side*.53;
      }
    }
    const glass=oval(g,'#c3eee6',0,.39,0,.35,.37,.35);glass.material.transparent=true;glass.material.opacity=.16;glass.material.depthWrite=false;
    line(g,'#c2e5db',[[-.27,.27,.17],[-.29,.42,.13],[-.232,.57,.16]],.02);
    ring(g,'#9ebbb1',0,.165,0,.34,.018);disk(g,'#966344',.762,.092,.085,.072);
  }
  function lamp(g){
    disk(g,'#8b5b44',.055,.38,.32,.10);disk(g,'#c69761',.118,.36,.38,.05);
    line(g,'#b49053',[[-.16,.14,0],[-.16,.38,0],[-.16,.57,0]],.039);
    const s=new THREE.Shape();s.moveTo(.28,.96);
    s.bezierCurveTo(-.34,1.20,-.58,.55,-.26,.36);s.bezierCurveTo(-.03,.18,.26,.28,.38,.50);
    s.bezierCurveTo(.04,.35,-.16,.59,-.10,.79);s.bezierCurveTo(-.05,.91,.11,.97,.28,.96);
    part(g,new THREE.ExtrudeGeometry(s,{depth:.12,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.018,bevelThickness:.018}),'#f5d282').name='moon';
    line(g,'#c39f65',[[.14,.47,.06],[.145,.61,.06],[.15,.71,.06]],.009);
    const coords=[];for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.048:.103;coords.push([.15+Math.cos(a)*r,.70+Math.sin(a)*r]);}
    plate(g,'#ffdf93',coords,.05).name='star';
    g.userData.lit=true;
  }
  // Garments sit in the chest's moving spine frame. Their front panel curves around the torso.
  function garment(g,sailor) {
    const panel=group();g.add(panel);
    const navy='#456783',ivory='#f7e9ba',green='#779e75',gold='#f3c56c';
    if(sailor){
      plate(panel,navy,[[-.43,.25],[-.24,.31],[0,.16],[.24,.31],[.43,.25],[.39,-.16],[.29,-.32],[-.29,-.32],[-.39,-.16]]);
      plate(panel,'#f4edcf',[[-.43,.27],[-.24,.33],[0,.185],[.24,.33],[.43,.27],[.32,.00],[0,-.13],[-.32,0]],.038);
      line(panel,navy,[[-.395,.244,.079],[-.292,.044,.079],[0,-.077,.079],[.292,.044,.079],[.395,.244,.079]],.014);
      plate(panel,'#ca6b55',[[-.055,-.068],[-.087,-.21],[-.012,-.17],[.049,-.26],[.091,-.22],[.05,-.073]],.079);
      oval(panel,'#db8163',0,-.066,.105,.063,.050,.029);
    }else{
      for(const s of [-1,1])line(panel,ivory,[[s*.115,.15,0],[s*.25,.285,-.006],[s*.30,.32,-.126]],.038);
      plate(panel,green,[[-.205,.20],[.205,.20],[.245,.02],[.39,-.09],[.38,-.29],[.30,-.36],[-.30,-.36],[-.38,-.29],[-.39,-.09],[-.245,.02]]);
      line(panel,ivory,[[-.37,-.23,.053],[-.25,-.285,.053],[0,-.296,.053],[.25,-.285,.053],[.37,-.23,.053]],.012);
      plate(panel,'#e1ae61',[[-.15,-.015],[.15,-.015],[.14,-.155],[0,-.20],[-.14,-.155]],.049);
      line(panel,ivory,[[0,-.16,.094],[.007,-.091,.094],[.043,.00,.094]],.009);
      for(let i=0;i<3;i++){
        const y=-.12+i*.042;
        for(const side of [-1,1])oval(panel,gold,side*.029+.006*i,y,.106,.013,.034,.012).rotation.z=-side*.55;
      }
    }
    // Curve flat-sewn panels to meet the sides of the body without clipping through the chest.
    for(const m of panel.children){
      m.updateMatrix(); const pos=m.geometry.attributes.position,p=V();
      for(let i=0;i<pos.count;i++){p.fromBufferAttribute(pos,i).applyMatrix4(m.matrix);p.z-=p.x*p.x*.98+p.y*.23;pos.setXYZ(i,p.x,p.y,p.z);}
      m.position.set(0,0,0);m.scale.set(1,1,1);m.rotation.set(0,0,0);pos.needsUpdate=true;m.geometry.computeBoundingSphere();
    }
  }
  // A level, world-space serving on the keyboard. Only the food and the
  // tongue move. Meshes are built on first use and shared across meals.
  // The desk debit and the first contact share the same pose time.
  const firstBite=.68;
  function tableware(parent){
    const tray=group(), dishes=new Map(), up=V(0,1,0),tip=V(),toward=V();
    const ripple=ring(parent,'#e6ffff',0,0,0,.067,.006);
    const tongue=oval(parent,'#f5979a',0,0,0,.027,.01,.021);
    tongue.material.transparent=true;
    parent.add(tray);
    function prepare(kind){
      const bowl=group(), bites=[];
      const wet=kind==='mousse',water=kind==='water';
      const mat=disk(bowl,wet?'#804139':'#284843',.009,.248,.25,.015);
      mat.scale.z=.93;
      ring(bowl,'#e6c686',0,.018,0,.225,.004).scale.z=.93;
      const dark=wet?'#a74938':'#255c55',light=wet?'#e77f64':'#76bca7';
      // Lift the rim to the muzzle on a ceramic foot, keeping the base on
      // the desk. The tray scales around the foot as it appears.
      disk(bowl,dark,-.146,.192,.205,.022);
      disk(bowl,light,-.078,.151,.177,.118);
      ring(bowl,'#ffe4bd',0,-.127,0,.175,.005);
      disk(bowl,dark,-.012,.182,.151,.027);
      disk(bowl,dark,.025,.178,.151,.042);
      part(bowl,new THREE.CylinderGeometry(.207,.176,.078,36,1,true),light,0,.069,0);
      disk(bowl,'#ffe4bd',.059,.187,.179,.009);
      ring(bowl,'#fff1d0',0,.109,0,.193,.016);
      ring(bowl,dark,0,.098,0,.204,.006);
      const surface=disk(bowl,water?'#75cde4':wet?'#c36c53':'#ad7546',.105,.18,.18,.009);
      if(water){
        line(surface,'#e2fbff',[[-.124,.006,.067],[-.086,.006,.104],[-.038,.006,.122]],.008);
      }else if(wet){
        for(let i=-1;i<=1;i++){
          const swirl=group();bowl.add(swirl);swirl.position.set(i*.094,.11,i?.022:-.034);
          oval(swirl,'#ffa085',0,.014,0,.073,.047,.101);
          line(swirl,'#ffdbc1',[[-.035,.052,.025],[0,.061,.02],[.035,.05,.008]],.006);
          bites.push(swirl);
        }
      }else{
        for(let i=0;i<6;i++){
          const a=i*2.4,r=.05+.017*i;
          const piece=group();bowl.add(piece);piece.position.set(r*Math.cos(a),.119,r*Math.sin(a));
          if(kind==='grain')oval(piece,'#e7a45a',0,0,0,.108,.086,.092);
          else fishBiscuit(piece,0,0,0,a);
          piece.scale.setScalar(.36);
          bites.push(piece);
        }
      }
      bowl.position.y=-.095;
      return {bowl,bites,surface};
    }
    const forward=V(0,0,1);
    function serve(kind,age,strength,lap,lip,progress){
      const fish=kind==='fish',water=kind==='water';
      if(!dishes.has(kind)){
        if(fish){
          const bowl=group();
          fishBiscuit(bowl,0,0,0,0);
          bowl.rotation.x=Math.PI/2;
          dishes.set(kind,{bowl,bites:[]});
        }else dishes.set(kind,prepare(kind));
      }
      const {bowl,bites,surface}=dishes.get(kind);
      if(bowl.parent!==tray){tray.clear();tray.add(bowl);}
      parent.userData.kind=kind;
      tray.scale.setScalar(Math.max(.001,K.smooth(0,.45,strength)));
      tray.position.y=fish?0:-.252*(1-tray.scale.y);
      parent.userData.remaining=1-progress;
      if(fish){
        const pickup=K.smooth(.2,.76,age);
        parent.rotation.z=pickup*(.86+.10*lap);
        bowl.position.set(lip.x-.10,lip.y,.04).applyAxisAngle(forward,-parent.rotation.z).multiplyScalar(pickup);
        bowl.scale.setScalar(1.55*(1-.88*progress));
      }else{
        surface.position.y=.105-(water?.016:.035)*progress;
        if(!water)surface.visible=progress<1;
        for(let i=0;i<bites.length;i++){
          const left=1-K.smooth(i,i+1,progress*bites.length),portion=bites[i];
          portion.visible=left>.005;
          if(kind==='mousse')portion.scale.set(1,left,1);
          else portion.scale.setScalar(.36*left);
        }
      }
      ripple.visible=water && age>.35 && lap>.05;
      tongue.visible=(water||kind==='mousse') && lap>.05 && age>.35;
      if(tongue.visible){
        const height=surface.position.y-.09;
        tip.set(lip.x,height,lip.z+.072);
        ripple.position.copy(tip);ripple.scale.setScalar(.48+1.15*(1-lap));
        toward.subVectors(tip,lip).multiplyScalar(lap);
        tongue.position.copy(lip).addScaledVector(toward,.5);
        tongue.scale.y=toward.length()*.5+.008;
        tongue.quaternion.setFromUnitVectors(up,toward.normalize());
        tongue.material.opacity=Math.min(1,lap*1.45);
      }
    }
    function dispose(){
      const free=m=>{m.geometry?.dispose();m.material?.dispose();};
      for(const {bowl} of dishes.values())bowl.traverse(free);
      free(tongue);free(ripple);
    }
    return {serve,dispose};
  }
  const builders={chickenKibble,tennisBall,kibble,mousse,teaser,yarn,moss,lamp,apron:g=>garment(g,false),sailor:g=>garment(g,true)};
  function model(id) {
    if(!Object.hasOwn(builders,id))return null;
    const g=group();g.name='shop-'+id;builders[id](g);
    if(id==='apron'||id==='sailor')g.traverse(mesh=>{
      if(!mesh.material)return;
      mesh.material.transparent=true;mesh.material.depthTest=false;mesh.material.depthWrite=false;
      mesh.renderOrder=9.45;
    });
    return g;
  }
  const cache=new Map();
  function instance(id){
    if(!cache.has(id)){
      const item=model(id);
      if(['teaser','yarn','tennisBall'].includes(id))item.traverse(mesh=>{
        if(!mesh.material)return;
        // Match the inked character layers: the handle passes in front of the
        // breast and the working forepaw closes over the feather or ball.
        mesh.material.transparent=true;mesh.material.depthWrite=false;mesh.material.depthTest=false;mesh.renderOrder=9.46;
      });
      cache.set(id,item);
    }
    return cache.get(id);
  }
  const outfitAnchor=group(),deskAnchor=group(),useAnchor=group();
  K.scene.add(outfitAnchor,deskAnchor,useAnchor);
  deskAnchor.position.set(1.19,.023,-.32);deskAnchor.rotation.y=-.12;deskAnchor.scale.setScalar(.64);
  let outfit='',decor='',active='',start=null;
  const frame={p:V(),S:V(),T:V(),F:V()},matrix=new THREE.Matrix4(),chest=V(0,.76,.586),dogChest=V(0,.88,.53);
  function replace(anchor,id){
    for(const child of [...anchor.children])anchor.remove(child);
    if(id)anchor.add(instance(id));
    anchor.visible=Boolean(id);
  }
  // Reserve separate patches of desk for permanent objects. Pick again only
  // when the character, layout, viewport, or occupied patches change.
  const bounds=new THREE.Box3(),pixel=V(),ray=new THREE.Raycaster(),desk=new THREE.Plane(V(0,1,0));
  const trial=V(),winner=V(),hits=[],ndc=new THREE.Vector2();
  let placedDecor,placedCharm,placedLayout,placedBoard,placedPet,placedCup,placedRest,placedWidth,placedHeight;
  function rectOf(node){
    bounds.setFromObject(node);
    const rect={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      pixel.set(x,y,z).project(K.camera);
      rect.l=Math.min(rect.l,pixel.x);rect.r=Math.max(rect.r,pixel.x);
      rect.t=Math.min(rect.t,-pixel.y);rect.b=Math.max(rect.b,-pixel.y);
    }
    return rect;
  }
  function overlap(a,b,gap=.025){
    return Math.max(0,Math.min(a.r,b.r+gap)-Math.max(a.l,b.l-gap))*
      Math.max(0,Math.min(a.b,b.b+gap)-Math.max(a.t,b.t-gap));
  }
  function arrange(){
    const charm=K.deskOrnament.model,board=K.keyboard;
    if(!decor&&!charm){placedDecor=placedCharm=null;return;}
    const pet=K.cat.art.mesh,rest=K.cat.lying.amount>.96,cup=K.cup.group.visible?K.cup.model:null;
    if(decor===placedDecor && charm===placedCharm && board.layout===placedLayout && board.group.visible===placedBoard &&
       pet===placedPet && cup===placedCup && rest===placedRest && innerWidth===placedWidth && innerHeight===placedHeight)return;
    placedDecor=decor;placedCharm=charm;placedLayout=board.layout;placedBoard=board.group.visible;
    placedPet=pet;placedCup=cup;placedRest=rest;placedWidth=innerWidth;placedHeight=innerHeight;
    // The first arrangement can precede the first renderer camera update.
    K.camera.updateMatrixWorld();
    board.group.updateWorldMatrix(true,true);
    const keyboard=rectOf(board.hitMeshes[0]),avoid=board.group.visible?[keyboard]:[];
    if(K.cup.group.visible)avoid.push(rectOf(K.cup.model));
    const left=K.clamp(keyboard.l,-.83,-.30),right=K.clamp(keyboard.r-.11,.36,.84);
    const floor=keyboard.t,spots=[
      [right-.02,floor-.15],[left+.13,floor-.16],[right-.20,floor-.11],[left+.29,floor-.14],
      [Math.min(.90,right+.09),floor-.065],[left-.09,floor-.15],[right-.17,floor-.32],[right+.02,floor-.34],
      [.795,floor-.115],[-.795,floor-.115],
      // Beyond both the cup and the path from the chest to the mouse.
      // The strip between the cup and the haunch vanishes during a grip.
      [-.86,floor-.28]
    ];
    desk.constant=-board.group.position.y-.004;
    const parts=(K.cat.art.hitMeshes||K.cat.dragMeshes).filter(m=>m.visible&&m.material?.visible);
    // Keep the lamp switch clear of the moving tail in the front view.
    const decorSpots=decor==='lamp'?[8,9,0,1,2,3,6,7]:[0,1,2,3,6,7];
    for(const [item,order] of [[decor?deskAnchor:null,decorSpots],[charm?.parent,[4,10,5,0,1,6,3,7]]]){
      if(!item)continue;
      let best=Infinity;
      for(const i of order){
        const [x,y]=spots[i];ray.setFromCamera(ndc.set(x,-y),K.camera);
        if(!ray.ray.intersectPlane(desk,trial))continue;
        item.position.copy(trial);item.updateWorldMatrix(true,true);
        const r=rectOf(item);
        let score=10*(Math.max(0,-.98-r.l)+Math.max(0,r.r-.98)+Math.max(0,-.98-r.t)+Math.max(0,r.b-.98));
        for(const taken of avoid)score+=40*overlap(r,taken,.045);
        for(const u of [.12,.5,.88])for(const v of [.12,.55,.90]){
          ray.setFromCamera(ndc.set(r.l+(r.r-r.l)*u,-(r.t+(r.b-r.t)*v)),K.camera);
          hits.length=0;ray.intersectObjects(parts,false,hits);if(hits.length)score+=.16;
        }
        if(score<best){best=score;winner.copy(trial);}
        if(score===0)break;
      }
      if(best<Infinity)item.position.copy(winner);
      item.updateWorldMatrix(true,true);avoid.push(rectOf(item));
    }
  }
  function fitWear(){
    arrange();
    if(outfit){
      const cloth=outfitAnchor.children[0],solid=K.cat.art.id==='inkpaw';
      cloth.visible=true;
      if(cloth.userData.solid!==solid){
        cloth.userData.solid=solid;
        cloth.traverse(m=>{
          if(!m.material)return;
          m.material.depthTest=solid;m.material.depthWrite=solid;
          m.material.transparent=!solid;
          m.material.needsUpdate=true;
        });
      }
      if(K.cat.art.fitGarment(outfitAnchor))return;
      K.cat.frameAt(.76,frame);
      K.cat.attach(chest,outfitAnchor.position);
      // The spaniel's head is painted on the moving sculpt. Dress the exposed
      // breast underneath its ears; the bib starts just below the throat.
      if(K.cat.species==='dog'){
        K.cat.frameAt(.85,frame);K.cat.attach(dogChest,outfitAnchor.position);
        outfitAnchor.scale.copy(K.cat.body.scale).multiplyScalar(.80);
      }else outfitAnchor.scale.copy(K.cat.body.scale);
      outfitAnchor.quaternion.setFromRotationMatrix(matrix.makeBasis(frame.S,frame.T,frame.F));
    }
  }
  const base=V(),focus=V(),swat=V(),localContact=V(),lever=V();
  const playPose={gather:0,reach:0};
  let playing=false,watching=false,solo=false;
  const guideOffset=V(),pointer=V(),pad=V(),contact=V();
  let swing=-1,touchedAt=null,catchCount=0,rolled=0;
  const strides=[.13,.16,.35];
  function guide(dx,dy){
    if(active!=='teaser')return;
    pointer.x=K.clamp(pointer.x+.0015*dx,-.08,.13);
    pointer.y=K.clamp(pointer.y-.0015*dy,-.085,.13);
  }
  // A short feint, a higher pounce, then a slow last catch. Recoil begins
  // only after the solved toe actually arrives at the edge of the toy.
  function chase(age,dt,fade){
    const feather=active==='teaser',size=feather?.64:.445;
    const cycle=age<1.5?0:age<2.75?1:2;
    const elapsed=age-[0,1.5,2.75][cycle];
    const phase=elapsed/[1.5,1.25,1.45][cycle];
    if(swing!==cycle){
      if(!feather && touchedAt!==null)rolled+=strides[swing];
      swing=cycle;touchedAt=null;
    }else if(touchedAt===null && playPose.reach>.96 && K.cat.art.playPad('R',pad) && pad.distanceTo(contact)<.018){
      // The skeleton is solved after step(). Compare the solved pad with
      // the same frame's target, before advancing a moving feather.
      touchedAt=age;catchCount++;
    }
    guideOffset.lerp(pointer,K.approach(9,dt));
    pointer.multiplyScalar(Math.exp(-dt*1.25));
    const gather=K.smooth(.09,.27,phase)*(1-K.smooth(.29,.43,phase));
    const bat=K.smooth(.21,.43,phase)*(1-K.smooth(.61,.89,phase))*fade;
    playPose.gather=gather*fade;playPose.reach=bat;
    const hover=Math.sin(5*age);
    const since=touchedAt===null?0:Math.max(0,age-touchedAt);
    const bounce=K.smooth(0,.25,since)*(1-K.smooth(.73,.99,phase));
    const lift=cycle===1?.18:0;
    if(feather){
      focus.set(base.x+.38+.06*hover+guideOffset.x+.155*bounce,
        .54+.09*Math.cos(age*4)+lift*Math.sin(Math.PI*phase)+guideOffset.y+.12*bounce,.40);
      useAnchor.rotation.set(0,Math.PI+.12,-.63+.25*hover+.22*bounce);
      localContact.set(.54,.51,.06);
      contact.copy(focus);contact.z-=.050;contact.y-=.003;
    }else{
      // Each bat starts where the ball stopped. Decelerate to rest
      // without rewinding the spin, and let the paw follow through only
      // a short way instead of pinning the ball to the toes.
      const radius=(active==='yarn'?.42:.40)*size;
      const travel=strides[cycle]*(1-(1-K.clamp(since/.54,0,1))**2);
      const distance=rolled+travel;
      // The resting pad follows each keyboard's rear lip. Roll parallel
      // to it, between the lip and the lamp, clear of the hind paw.
      focus.set(base.x+.635+distance,K.keyboard.group.position.y+radius,base.z-.34);
      useAnchor.rotation.set(0,0,0);
      localContact.set(active==='yarn'?-.10:0,.39,0);
      useAnchor.children[0].children[0].rotation.z=-.42-distance/radius;
      contact.copy(focus);
      // ToeContact is at the front of the sole. Its heel sits .19
      // behind it and .035 higher. Let that surface graze the upper
      // near side of the ball, with a small outward push.
      contact.x-=.028+travel*.82;
      contact.y+=radius-.052;
      contact.z+=.269;
    }
    useAnchor.scale.setScalar(Math.max(.001,size*fade));
    lever.copy(localContact).multiplyScalar(useAnchor.scale.x).applyQuaternion(useAnchor.quaternion);
    useAnchor.position.copy(focus).sub(lever);
    swat.lerpVectors(base,contact,bat);
    swat.y+=.14*Math.sin(Math.PI*bat)+.035*gather;
    playing=watching=true;
  }
  function clearUse(){
    if(!active)return;
    active='';start=null;playing=watching=solo=false;replace(useAnchor,'');
  }
  function step(t,dt){
    if(!active)return;
    if(start===null){
      if(K.cat.lying.amount>.06){useAnchor.visible=false;return;}
      start=t;useAnchor.visible=true;
      if(K.cat.art.id==='inkpaw')K.cat.art.seatedPad('R',base);
      else if(!K.cat.art.playPad('R',base)){
        const arm=K.cat.arms[1];
        K.cat.attach(arm.shoulderLocal,base);base.x+=.09;base.z=.40;
      }
    }
    const age=Math.max(0,t-start);
    if(age>4.2){clearUse();return;}
    const teaser=active==='teaser',toy=teaser||active==='yarn'||active==='tennisBall';
    const size=teaser?.57:toy?.38:.39;
    const fade=K.smooth(0,.24,age)*(1-K.smooth(3.84,4.2,age));
    if(toy && K.cat.art.id==='inkpaw')return chase(age,dt,fade);
    useAnchor.scale.setScalar(Math.max(.001,size*fade));
    if(!toy){
      K.cat.art.mouthPosition(focus)||K.cat.head.getWorldPosition(focus);
      focus.y=K.keyboard.group.position.y+.012;focus.z=Math.min(focus.z+.14,.43);
      useAnchor.position.copy(focus);useAnchor.rotation.set(0,-.15,0);return;
    }
    // The free paw watches, bats, then withdraws. The ball rolls away only
    // after contact; the wand suspends its feathers beside the same paw.
    const beat=(age%1.53)/1.53;
    const bat=K.smooth(.14,.39,beat)*(1-K.smooth(.56,.83,beat))*fade;
    playPose.gather=K.smooth(0,.15,beat)*(1-K.smooth(.18,.40,beat))*fade;
    playPose.reach=bat;
    const recoil=K.smooth(.49,.72,beat)*(1-K.smooth(.74,1.,beat));
    const bob=Math.sin(age*3.2);
    focus.set(base.x+.32+(teaser?.07*bob+.20*(1-bat):.13*recoil),
      K.keyboard.group.position.y+(teaser?.35+.085*bob+.14*(1-bat):size*.77),Math.min(base.z+.12,.40));
    useAnchor.rotation.set(0,teaser?Math.PI+.12:0,teaser?-.38+.19*bob:0);
    localContact.set(teaser?.54:active==='yarn'?-.10:0,teaser?.51:.77,teaser?.06:0);
    lever.copy(localContact).multiplyScalar(useAnchor.scale.x).applyQuaternion(useAnchor.quaternion);
    useAnchor.position.copy(focus).sub(lever);
    if(active==='tennisBall')useAnchor.children[0].getObjectByName('feltBall').rotation.z=-.42-recoil*1.10;
    swat.lerpVectors(base,focus,bat);swat.y+=.12*Math.sin(Math.PI*bat);
    playing=true;watching=true;
  }
  K.shopItems={firstBite,tableware,model,step,fitWear,outfitAnchor,
    clearUse,guide,get playing(){return !!active && K.cat.art.id==='inkpaw';},
    get catchCount(){return catchCount;},get gaze(){return watching?focus:null;},get swat(){return playing?swat:null;},get playPose(){return playing?playPose:null;},
    wear(id){const next=['apron','sailor'].includes(id)?id:'';if(next!==outfit){outfit=next;replace(outfitAnchor,next);}},
    get lampTarget(){return decor==='lamp' && deskAnchor.visible ? deskAnchor.children[0] : null;},
    toggleLamp(){
      const lamp=this.lampTarget;
      if(!lamp)return;
      const lit=lamp.userData.lit=!lamp.userData.lit;
      for(const name of ['moon','star']){
        const material=lamp.getObjectByName(name).material;
        material.vertexColors=lit;
        material.color.set(lit?'#ffffff':name==='moon'?'#63738f':'#98a6b9');
        material.needsUpdate=true;
      }
    },
    decor(id){const next=['moss','lamp'].includes(id)?id:'';if(next!==decor){decor=next;replace(deskAnchor,next);}},
    get solo(){return solo;},
    use(id,independent=false){
      if(!['kibble','mousse','teaser','yarn','chickenKibble','tennisBall'].includes(id))return;
      playing=watching=false;active=id;solo=independent;start=null;replace(useAnchor,id);
      swing=-1;touchedAt=null;catchCount=rolled=0;
      pointer.setScalar(0);guideOffset.setScalar(0);
      useAnchor.visible=K.cat.art.id!=='inkpaw';
      instance(id).traverse(m=>{if(m.material)m.material.depthTest=K.cat.art.id==='inkpaw';});
    },
  };
})();
