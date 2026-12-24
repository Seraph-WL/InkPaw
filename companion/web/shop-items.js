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
  function boneBiscuit(g){
    const biscuit=group();g.add(biscuit);
    biscuit.position.y=.23;biscuit.rotation.set(-.45,-.2,.16);
    shapeBone(biscuit);
  }
  function shapeBone(biscuit){
    for(const [z,color] of [[0,'#ad6136'],[.06,'#f7c176']]){
      part(biscuit,new THREE.BoxGeometry(.7,.2,.11),color,0,0,z);
      for(const x of [-.35,.35])for(const y of [-.105,.105])
        oval(biscuit,color,x,y,z,.155,.14,.084);
    }
    for(const x of [-.16,0,.16])oval(biscuit,'#aa5f32',x,0,.117,.022,.022,.01);
  }
  function krill(g){
    disk(g,'#426e93',.1,.51,.41,.18);
    ring(g,'#b1e4e6',0,.196,0,.48,.038);
    disk(g,'#fff0cc',.2,.46,.46,.02);
    for(let i=0;i<3;i++){
      const shrimp=group();g.add(shrimp);
      const angle=i*2*Math.PI/3;
      shrimp.position.set(.225*Math.cos(angle),.29,.225*Math.sin(angle));
      shrimp.rotation.set(-1.35,0,angle+.7);
      shapeShrimp(shrimp);
    }
  }
  function shapeShrimp(shrimp){
    for(let j=0;j<6;j++){
      const a=j*.45,r=.085-j*.008;
      oval(shrimp,j%2?'#f78b68':'#ee6045',.13*Math.cos(a),.13*Math.sin(a),0,r,r,r);
    }
    oval(shrimp,'#422535',.15,-.02,.077,.019,.019,.013);
    for(const side of [-1,1]){
      line(shrimp,'#ee6045',[[.12,0,0],[.12+side*.04,-.10,0],[.07+side*.09,-.145,0]],.009);
      oval(shrimp,'#f67855',-.135+side*.033,.047,0,.031,.075,.02).rotation.z=side*.65;
    }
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
    // The resting curl stays on the desk as yarn pays out underneath
    // the ball. Only the first part of the tube changes length.
    const cord=line(g,'#75adb5',[[-.13,.036,.068],[-.18,.003,.128],[-.29,.001,.16],
      [-.46,.001,.215],[-.68,.001,.193],[-.755,.001,.08],[-.698,.001,.005],[-.601,.001,.048]],.025);
    cord.name='Free yarn';
    const {position,uv}=cord.geometry.attributes,rest=position.array.slice();
    let last=0;
    g.userData.unwind=length=>{
      if(last===length)return;
      last=length;
      for(let i=0;i<position.count;i++)
        position.setX(i,rest[3*i]-length*K.smooth(.10,.39,uv.getX(i)));
      position.needsUpdate=true;
      cord.geometry.computeBoundingSphere();
    };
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
  // The upper surface of the tongue touches first. Sweep the tongue
  // down from the lip and curl the tip back toward the chin. All
  // vertices move with the sip, including the short return at the tip.
  function lappingTongue(mesh){
    const {position:p,color:ink}=mesh.geometry.attributes;
    const base=new THREE.Color('#ec9195'),warm=new THREE.Color('#fdaca7');
    for(let i=0;i<p.count;i++){
      const t=(1+p.getY(i))*.5,side=p.getX(i),normal=p.getZ(i);
      const angle=t*Math.PI*.665;
      const depth=Math.sin(angle)*1.076;
      const drop=.79*t+.36*t*t-.15*t*t*t;
      // Sweep the oral surface normal around the bend. The rounded
      // end turns back under the lip just as it touches the water.
      const dz=2.248*Math.cos(angle),dy=.79+.72*t-.45*t*t;
      const thick=(.244-.057*t)*normal/Math.hypot(dy,dz);
      const x=side*(.91+.21*t);
      const y=-drop+thick*dz;
      const z=depth+thick*dy;
      p.setXYZ(i,x,y,z);
      const c=base.clone().lerp(warm,.22+.42*t+.27*normal);
      ink.setXYZ(i,c.r,c.g,c.b);
    }
    mesh.geometry.computeBoundingSphere();
    mesh.geometry.computeBoundingBox();
    mesh.name='Lapping tongue';
  }

  // A level, world-space serving on the desk. Only the food and the
  // tongue move. Meshes are built on first use and shared across meals.
  // The desk debit and the first contact share the same pose time.
  const firstBite=.68;
  // Fade vessels on and off the desk at their modelled size. Contents
  // such as ripples have their own opacity animation.
  function finishWare(group,except){
    const glaze=[];
    group.traverse(node=>{if(node.isMesh && node!==except)glaze.push(node.material);});
    return opacity=>{
      if(glaze[0].opacity===opacity)return;
      for(const material of glaze){
        material.transparent=opacity<1;
        material.opacity=opacity;
      }
    };
  }
  function tableware(parent,feline=false){
    const tray=group(), dishes=new Map(), up=V(0,1,0),tip=V(),toward=V();
    const ripple=ring(parent,'#e6ffff',0,0,0,.067,.006);
    ripple.material.transparent=true;
    ripple.material.depthWrite=false;
    const tongue=oval(parent,'#f5979a',0,0,0,.027,.01,.021);
    tongue.material.transparent=true;
    parent.add(tray);
    // The narrow water column follows the retreating tongue briefly,
    // then breaks and falls. Keep both ends in the saucer's frame.
    let column;
    if(feline){
      lappingTongue(tongue);
      column=part(parent,new THREE.CylinderGeometry(.012,.019,1,11),'#9bd7db');
      column.name='Sip';
      column.visible=false;
      column.material.transparent=true;
      column.material.depthWrite=false;
    }
    // A short arc of pieces along the near side, then the farther row.
    // The same centres drive the serving and the turn towards the next bite.
    const swirls=[[-.094,-.036],[0,-.062],[.096,-.025],[.054,.062],[-.053,.061]];
    const row=[[-.09,-.025],[0,-.045],[.09,-.025],[.096,.056],[0,.085],[-.096,.056]];
    function aim(kind,index,fraction,out){
      const portions=kind==='mousse'?swirls:row;
      const a=portions[index],b=portions[Math.min(index+1,portions.length-1)];
      const height=kind==='mousse'?.110:kind==='grain'?.131:.119;
      return out.set(K.mix(a[0],b[0],fraction),height,K.mix(a[1],b[1],fraction));
    }
    function prepare(kind){
      const bowl=group(), bites=[];
      const wet=kind==='mousse',water=kind==='water',biscuitMeal=kind==='fish'||kind==='bone';
      const mat=disk(bowl,wet?'#804139':'#284843',.009,.248,.25,.015);
      mat.scale.z=.93;
      ring(bowl,'#e6c686',0,.018,0,.225,.004).scale.z=.93;
      const cool=kind==='krill';
      const dark=cool?'#426e93':wet?'#a74938':'#255c55',light=cool?'#8ccfdc':wet?'#e77f64':'#76bca7';
      // Lift the rim to the muzzle on a ceramic foot, keeping the base on
      // the desk. Bring it into view only after the paws pass the rim.
      disk(bowl,dark,-.146,.192,.205,.022);
      disk(bowl,light,-.078,.151,.177,.118);
      ring(bowl,'#ffe4bd',0,-.127,0,.175,.005);
      disk(bowl,dark,-.012,.182,.151,.027);
      disk(bowl,dark,.025,.178,.151,.042);
      part(bowl,new THREE.CylinderGeometry(.207,.176,.078,36,1,true),light,0,.069,0);
      disk(bowl,'#ffe4bd',.059,.187,.179,.009);
      ring(bowl,'#fff1d0',0,.109,0,.193,.016);
      ring(bowl,dark,0,.098,0,.204,.006);
      const surface=disk(bowl,water?'#75cde4':wet?'#ffdab7':'#f2ddae',.105,.18,.18,.009);
      if(biscuitMeal){
        const biscuit=group();
        if(kind==='bone'){
          biscuit.name='Bone biscuit';
          const snack=group();
          shapeBone(snack);
          snack.scale.setScalar(.245);
          snack.rotation.x=-Math.PI/2;
          biscuit.add(snack);
        }else{
          biscuit.name='Fish biscuit';
          fishBiscuit(biscuit,0,0,0,0);
        }
        bowl.add(biscuit);
        bites.push(biscuit);
      }else if(water){
        line(surface,'#e2fbff',[[-.124,.006,.067],[-.086,.006,.104],[-.038,.006,.122]],.008);
      }else if(wet){
        for(let i=0;i<swirls.length;i++){
          const swirl=group();bowl.add(swirl);
          aim(kind,i,0,swirl.position);
          swirl.rotation.y=i*.72;
          oval(swirl,i%2?'#f59377':'#ffa085',0,.009,0,.064,.03,.074);
          line(swirl,'#ffdbc1',[[-.034,.033,.013],[0,.039,.015],[.034,.034,-.003]],.004);
          bites.push(swirl);
        }
      }else if(cool){
        for(let i=0;i<3;i++){
          const a=i*2*Math.PI/3,piece=group();bowl.add(piece);
          piece.position.set(.086*Math.cos(a),.139,.086*Math.sin(a));
          piece.rotation.set(-1.35,0,a+.7);
          shapeShrimp(piece);
          bites.push(piece);
        }
      }else{
        for(let i=0;i<6;i++){
          const piece=group();bowl.add(piece);
          aim(kind,i,0,piece.position);
          if(kind==='grain')oval(piece,'#e7a45a',0,0,0,.108,.06,.092);
          else fishBiscuit(piece,0,0,0,i%2?.57:-.52);
          piece.scale.setScalar(.36);
          bites.push(piece);
        }
      }
      bowl.position.y=-.095;
      return {bowl,bites,surface,fade:finishWare(bowl)};
    }
    function serve(kind,age,strength,lap,lip,progress,rippleAge=-1){
      const biscuitMeal=kind==='fish'||kind==='bone',water=kind==='water';
      if(!dishes.has(kind))dishes.set(kind,prepare(kind));
      const {bowl,bites,surface,fade}=dishes.get(kind);
      if(bowl.parent!==tray){tray.clear();tray.add(bowl);}
      parent.userData.kind=kind;
      const small=kind==='fishBowl' || kind==='grain';
      fade(K.smooth(.01,.99,strength));
      parent.userData.remaining=1-progress;
      if(biscuitMeal){
        // Rest flat until the jaws close. Pivot about the head of the
        // biscuit, letting the free end hang only as it clears the rim.
        const biscuit=bites[0],size=1.28*(1-progress);
        const pickup=K.smooth(0,.085,age-firstBite);
        const tilt=pickup*K.smooth(.085,.208,lip.y);
        biscuit.visible=size>.005;
        biscuit.scale.setScalar(size);
        biscuit.rotation.set(.92*tilt,.75-.43*tilt,(.68+.13*lap)*tilt,'YXZ');
        tip.set(.012,.0145+(kind==='bone'?.049:.071)*size,-.043).lerp(lip,pickup);
        toward.set(kind==='bone'?.081:.036,kind==='bone'?.028:.051,0).multiplyScalar(size).applyQuaternion(biscuit.quaternion);
        biscuit.position.subVectors(tip,toward).sub(bowl.position);
      }else{
        // Only the water level falls. Solid portions rest on the plate
        // between visits, including the pieces at the back of the dish.
        if(water)surface.position.y=.105-.016*progress;
        for(let i=0;i<bites.length;i++){
          const left=1-K.smooth(i,i+1,progress*bites.length),portion=bites[i];
          portion.visible=left>.005;
          if(kind==='mousse')portion.scale.set(Math.sqrt(left),left,Math.sqrt(left));
          else if(small){
            // Pick the morsel up on the returning tongue. The other
            // pieces stay on the plate until their own contact.
            const eaten=K.clamp(progress*bites.length-i,0,1);
            aim(kind,i,0,portion.position);
            if(eaten>0)portion.position.lerp(tip.copy(lip).sub(bowl.position),eaten);
            portion.scale.setScalar(.36*(1-K.smooth(.58,1,eaten)));
          }else portion.scale.setScalar(.36*left);
        }
      }
      // A single expanding ring follows contact and outlasts the tongue.
      // Anchor it on the surface while the head pulls away.
      const wasVisible=ripple.visible;
      ripple.visible=water && rippleAge>=0;
      if(ripple.visible){
        if(!wasVisible || rippleAge<ripple.userData.age){
          ripple.position.set(lip.x,0,lip.z+(feline?.064:.072));
        }
        ripple.userData.age=rippleAge;
        ripple.position.y=surface.position.y-.09;
        ripple.scale.setScalar(.28+1.34*rippleAge);
        ripple.material.opacity=1-K.smooth(.28,1,rippleAge);
      }
      const portion=small || kind==='mousse';
      tongue.visible=(portion||water) && lap>.05 && age>.35;
      const height=small?(kind==='grain'?.061:.037):kind==='mousse'?.051:surface.position.y-.093;
      if(portion && tongue.visible){
        // On the outward stroke the tongue finds exactly the portion
        // that will recede. Keep the tip there throughout retraction.
        aim(kind,Math.min(bites.length-1,Math.floor(progress*bites.length+1e-6)),0,tip);
      }
      if(column)column.visible=false;
      if(feline && tongue.visible){
        const grow=Math.sqrt(lap);
        tongue.position.copy(lip);
        const dx=portion?tip.x-lip.x:0,dz=portion?tip.z-lip.z:.064;
        tongue.rotation.y=Math.atan2(dx,Math.max(.014,dz));
        tongue.scale.set(.033*grow,Math.max(.005,lip.y-height)*lap,Math.hypot(dx,dz)*1.064*lap);
        tongue.material.opacity=Math.min(1,2.2*lap);
        if(water && rippleAge>0 && rippleAge<.34){
          tip.copy(lip);
          tip.z+=.064*lap;
          tip.y-=(lip.y-height)*.955*lap;
          toward.subVectors(tip,ripple.position);
          column.visible=true;
          column.position.copy(ripple.position).addScaledVector(toward,.5);
          const width=1-K.smooth(.12,.34,rippleAge);
          column.scale.set(width,toward.length(),width);
          column.quaternion.setFromUnitVectors(up,toward.normalize());
          column.material.opacity=.82*width;
        }
      }else if(tongue.visible){
        if(small)tip.y=height;
        else tip.set(lip.x,height,lip.z+.072);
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
      free(tongue);free(ripple);if(column)free(column);
    }
    return {serve,dispose,tongue,aim};
  }
  // A small porcelain tumbler and saucer for the seated whale girl.
  // Both are modelled around the centre of the rim. A hand can carry
  // either one without moving the foot through the desk at pickup.
  function blueServing(kind){
    const dish=group(),water=kind==='water',depth=water?.312:.203;
    const ink='#233f87',sea='#68b6ed',porcelain='#fff8e9',gold='#ffcf75';
    dish.name='mealProp';
    dish.userData.kind=kind;
    const ware=group();
    ware.name=water?'Tumbler':'Saucer';
    dish.add(ware);
    const foot=water?.113:.127;
    disk(ware,ink,.012-depth,foot,foot-.004,.024);
    ring(ware,gold,0,.025-depth,0,foot-.006,.006);
    const lathe=(color,profile)=>part(ware,new THREE.LatheGeometry(
      profile.map(([x,y])=>new THREE.Vector2(x,y)),36),color);
    const rim=water?.14:.193;
    const items=[];
    let surface,ripple;
    if(water){
      lathe(ink,[[.091,-.288],[.112,-.277],[.126,-.251],[.139,-.058],[.141,-.005]]);
      lathe(sea,[[.116,-.274],[.127,-.251],[.141,-.061],[.143,-.025]]);
      lathe(porcelain,[[.134,-.001],[.132,-.061],[.116,-.247],[.095,-.27],[.001,-.27]]);
      ring(ware,gold,0,-.041,0,.141,.005);
      ring(ware,porcelain,0,-.25,0,.126,.006);
      // A pale wave with one blue whale and a raised fluke.
      const front=(x,y)=>Math.sqrt((.146+.065*y)**2-x*x);
      const wave=[];
      for(let j=-6;j<=6;j++){
        const x=.019*j,y=-.2+.013*Math.cos(46*x-.28);
        wave.push([x,y,front(x,y)]);
      }
      line(ware,porcelain,wave,.008);
      oval(ware,ink,-.014,-.141,.136,.061,.037,.014);
      oval(ware,porcelain,-.022,-.153,.143,.045,.018,.009);
      oval(ware,ink,.046,-.124,.128,.018,.031,.009).rotation.z=-.67;
      oval(ware,ink,.065,-.098,.118,.022,.01,.01).rotation.z=.29;
      oval(ware,ink,.037,-.098,.132,.016,.009,.009).rotation.z=-.72;
      oval(ware,porcelain,-.044,-.13,.149,.007,.007,.005);
      surface=disk(dish,'#72cddd',0,.127,.127,.004);
      surface.name='Water';
      surface.matrixAutoUpdate=false;
      ripple=ring(surface,'#e6ffff',0,.004,-.058,.045,.005);
      ripple.name='Ripple';
      ripple.material.transparent=true;
      ripple.material.depthWrite=false;
    }else{
      disk(ware,ink,-.151,.125,.113,.063);
      lathe(ink,[[.10,-.129],[.139,-.112],[.171,-.074],[.194,-.017]]);
      lathe(sea,[[.128,-.119],[.141,-.112],[.173,-.074],[.195,-.02]]);
      ring(ware,gold,0,-.027,0,.193,.006);
      lathe(porcelain,[[.195,-.012],[.179,-.044],[.152,-.051],[.001,-.051]]);
      for(let i=0;i<2;i++){
        const shrimp=group();
        shapeShrimp(shrimp);
        dish.add(shrimp);items.push(shrimp);
        shrimp.name='Shrimp.'+i;
      }
    }
    ring(ware,ink,0,-.006,0,rim+.004,.007);
    ring(ware,porcelain,0,0,0,rim,.009);
    const lip=group();
    lip.name='Rim';
    lip.position.z=-rim;
    dish.add(lip);
    function dispose(){
      dish.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
    }
    return {dish,depth,lip,items,surface,ripple,fade:finishWare(dish,ripple),dispose};
  }
  const builders={boneBiscuit,krill,chickenKibble,tennisBall,kibble,mousse,teaser,yarn,moss,lamp,apron:g=>garment(g,false),sailor:g=>garment(g,true)};
  // Full garments are cut by the active figure on first wear. Reserve
  // the same child slot used by the flat product portraits.
  for(const id of ['sweater','raincoat'])builders[id]=g=>g.add(group());
  for(const id of Editions.ids)builders[id]=g=>EditionArt.stand(g,id);
  builders.postalBrooch=g=>{
    const pin=EditionArt.charm('postal');pin.position.set(-.112,.034,.108);pin.scale.setScalar(1.28);g.add(pin);
  };
  function model(id) {
    if(!Object.hasOwn(builders,id))return null;
    const g=group();g.name='shop-'+id;builders[id](g);
    if(id==='apron'||id==='sailor'||id==='postalBrooch')g.traverse(mesh=>{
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
      if(id==='yarn' || id==='tennisBall'){
        // Keep the opacities of the shop model. Each winding must occlude
        // the far side of the ball, even when a paw covers part of it.
        const anchor=[item.children[0],0,0,.23];
        const shade=K.contactShade(item,[anchor]);
        item.userData.ground=radius=>{
          anchor[1]=radius;
          anchor[2]=radius*1.48;
          shade.update();
        };
      }
      cache.set(id,item);
    }
    return cache.get(id);
  }
  const outfitAnchor=group(),deskAnchor=group(),useAnchor=group();
  K.scene.add(outfitAnchor,deskAnchor,useAnchor);
  deskAnchor.position.set(1.19,.023,-.32);deskAnchor.rotation.y=-.12;deskAnchor.scale.setScalar(.64);
  let outfit='',decor='',active='',start=null;
  function replace(anchor,id){
    if(K.cat.art.disposed)return;
    for(const child of [...anchor.children]){
      anchor.remove(child);
      // The fitted cloth owns any additional layers and the figure owns
      // their skeleton. The product display or brooch is ours alone.
      if(anchor===outfitAnchor)DeskConcepts.release(child.children[0]);
    }
    if(id)anchor.add(instance(id));
    anchor.visible=Boolean(id);
  }
  // Project desk footprints and the *posed* silhouette in the same units.
  // The bind-space box of a skinned tail can cover the entire desktop.
  const bounds=new THREE.Box3(),pixel=V(),ray=new THREE.Raycaster(),desk=new THREE.Plane(V(0,1,0));
  const ndc=new THREE.Vector2(),trial=V(),hitMeshes=[];
  const pressAnchor=group(),mailAnchor=group();
  K.scene.add(pressAnchor,mailAnchor);
  const targets={press:pressAnchor,mail:mailAnchor};
  let placed,pressKey='',shadow;
  const shades=group();
  K.scene.add(shades);
  function setProp(id,model) {
    const anchor=targets[id];
    hitMeshes.length=0;
    DeskConcepts.dispose(anchor.children[0]);
    if(model){
      anchor.userData.footprint=new THREE.Box3().setFromObject(model);
      anchor.add(model);
    }
    anchor.visible=!!model;
    placed=null;
  }
  function rectOf(node){
    if(node.userData.footprint)bounds.copy(node.userData.footprint).applyMatrix4(node.matrixWorld);
    else bounds.setFromObject(node);
    const rect={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      pixel.set(x,y,z).project(K.camera);
      rect.l=Math.min(rect.l,pixel.x);rect.r=Math.max(rect.r,pixel.x);
      rect.t=Math.min(rect.t,-pixel.y);rect.b=Math.max(rect.b,-pixel.y);
    }
    return rect;
  }
  function overlaps(a,b,gap=.021){
    return a.r+gap>b.l && a.l-gap<b.r && a.b+gap>b.t && a.t-gap<b.b;
  }
  function reserveFigure(pet,avoid) {
    if(!pet)return;
    pet.updateWorldMatrix(true,false);
    pet.updateMatrixWorld(true);
    const bands=new Map();
    for(const mesh of K.cat.art.hitMeshes){
      if(!mesh.visible || !mesh.material?.visible)continue;
      const pos=mesh.geometry.attributes.position;
      for(let i=0;i<pos.count;i+=3){
        if(mesh.isSkinnedMesh)mesh.boneTransform(i,pixel);
        else pixel.fromBufferAttribute(pos,i);
        pixel.applyMatrix4(mesh.matrixWorld).project(K.camera);
        const y=Math.floor(-pixel.y*20);
        let strip=bands.get(y);
        if(!strip){
          strip={l:1,r:-1,t:y/20,b:(y+1)/20};
          bands.set(y,strip);avoid.push(strip);
        }
        strip.l=Math.min(strip.l,pixel.x-.028);
        strip.r=Math.max(strip.r,pixel.x+.028);
      }
    }
  }
  function arrange(){
    const charm=K.deskOrnament.model,board=K.keyboard,mouse=K.mouseProp;
    // Treat rest and wake as changes in pose, never new furniture.
    // A paused preview may retire the figure well before another layout
    // pass. The placement cache needs its identity, never the whole rig.
    const pet=K.cat.art.mesh,cup=K.cup.model;
    if(placed && decor===placed.decor && charm===placed.charm && board.layout===placed.layout &&
       board.group.visible===placed.board && mouse.group.visible===placed.mouse && pet?.id===placed.petId &&
       cup===placed.cup && innerWidth===placed.w && innerHeight===placed.h)return;
    placed={decor,charm,layout:board.layout,board:board.group.visible,mouse:mouse.group.visible,petId:pet?.id,cup,w:innerWidth,h:innerHeight};
    hitMeshes.length=0;
    const press=pressAnchor.children[0],mail=mailAnchor.children[0];
    shadow?.dispose(); shadow=null;
    const anchors=[];
    if(!decor&&!charm&&!press&&!mail)return;
    K.camera.updateMatrixWorld();
    board.group.updateWorldMatrix(true,true);
    const keyboard=rectOf(board.hitMeshes[0]),avoid=board.group.visible?[keyboard]:[];
    // Reserve the home of a cup even while it's in a hand or being refilled.
    // Neither the letter nor the type should jump when someone takes a sip.
    // Include steam above the rim. The grip, spill and hand poses must not
    // change the reserved area when a different prop arrives mid-action.
    const {home,radius}=K.cup;
    const lip=pixel.copy(home).project(K.camera);
    const mug={l:lip.x-.85*radius,r:lip.x+.85*radius,t:-lip.y-.335,b:-lip.y+.064};
    if(!K.cup.carried && K.cup.group.position.distanceTo(home)<.06){
      K.cup.group.updateWorldMatrix(true,true);
      const r=rectOf(cup);
      mug.l=Math.min(r.l,mug.l);mug.r=Math.max(r.r,mug.r);
      mug.t=Math.min(r.t,mug.t);mug.b=Math.max(r.b,mug.b);
    }
    avoid.push(mug);
    const floor=keyboard.t;
    if(mouse.group.visible){
      mouse.group.updateWorldMatrix(true,true);
      const lane=rectOf(mouse.hitMeshes[0]);
      avoid.push({l:-1,r:Math.max(lane.r+.13,-.20),t:Math.min(lane.t-.18,floor-.18),b:lane.b+.10});
    }
    reserveFigure(pet,avoid);
    desk.constant=-board.group.position.y-.004;
    const sx=Math.min(1,360/K.camera.view.width),sy=Math.min(1,368/K.camera.view.height);
    // Protect the whole sweep, including long ears as the dog leans over
    // the mouse, and a broad plume rising behind the right shoulder.
    const dog=K.cat.species==='dog',blue=K.cat.species==='whalegirl';
    // Leave room for the outward sweep of the little flag, even when
    // the drink is turned off midway through a desk change.
    if(blue)avoid.push({l:-.735*sx,r:-.34*sx,t:-.39*sy,b:.16*sy});
    if(mouse.group.visible)avoid.push({l:(dog?-1:-.68)*sx,r:.12*sx,t:(dog?-.52:.018)*sy,b:.61*sy});
    if(!dog)avoid.push({l:.39*sx,r:.84*sx,t:-.37*sy,b:.245*sy});
    const side=[];
    for(let y=.43;y>-.76;y-=.068)for(const x of [.849,-.824,.76,-.725,.912,-.90])side.push([x,y]);
    function seat(node,action,size,spots){
      if(!node)return;
      const anchor=node.parent;
      const front=action==='press';
      const gap=(front?.009:.021)*Math.min(sx,sy);
      function tryPatch(factor,positions){
        anchor.scale.setScalar(size*factor);
        for(const [x,y] of positions){
          ray.setFromCamera(ndc.set(x*sx,-y*sy),K.camera);
          if(!ray.ray.intersectPlane(desk,trial))continue;
          anchor.position.copy(trial);
          anchor.updateWorldMatrix(true,true);
          const r=rectOf(anchor);
          if(r.l<-.988 || r.r>.988 || r.t<-.985 || r.b>.986 || avoid.some(a=>overlaps(r,a,gap)))continue;
          avoid.push(r);
          return true;
        }
        return false;
      }
      const fit=[1,.91,.80,.67].some(scale=>tryPatch(scale,spots)) ||
        [1,.81,.65,.48,.35].some(scale=>tryPatch(scale,side));
      anchor.visible=fit;
      if(!fit)return;
      if(action)node.traverse(m=>{
        if(m.isMesh && !m.userData.effect){m.userData.hit=action;hitMeshes.push(m);}
      });
      const radius=front ? .15+.096*press.userData.length : action==='mail' ? .266 : node===charm ? .209 : .494;
      anchors.push([anchor,0,anchor.scale.x*radius,.18]);
    }
    // Align the low block with the front right corner, clear of the
    // physical keycaps. Even a three-character slug fits on a short desk.
    const edge=Math.min(.72,keyboard.r/sx-.165);
    seat(press,'press',.57,[[edge,.958],[.565,.952]]);
    seat(decor?deskAnchor.children[0]:null,decor==='moss'?'drag':'lamp',blue?.52:.64,
      dog?[[.836,-.092],[.84,-.21],[.826,-.29]]:
      blue?[[-.866,.104],[-.865,-.073],[.823,-.42]]:[[-.816,.136],[-.808,-.064],[.825,-.406]]);
    // The spaniel's tail rests alongside the right-hand keys. Put the
    // letter at the opposite front corner, within reach even in a nap.
    seat(mail,'mail',dog?.63:1,dog?[[-.415,.96],[.027,.957],[-.285,.953]]:
      [[.838,.447],[.867,.445],[.884,.438],[-.352,.947],[.256,.947]]);
    seat(charm,null,1,dog?[[.895,.186],[.88,.168],[.894,-.24]]:[[-.836,-.296],[.883,.131],[.829,-.417]]);
    shadow=K.contactShade(shades,anchors);
    shadow.update();
  }
  function fitWear(){
    arrange();
    if(outfit){
      const cloth=outfitAnchor.children[0],solid=K.cat.art.fullFigure;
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
      cloth.visible=!!K.cat.art.fitGarment(outfitAnchor);
    }
  }
  const base=V(),focus=V(),swat=V(),localContact=V(),lever=V();
  const playPose={gather:0,reach:0,pounce:0,rock:0,cushion:0};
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
    const human=K.cat.art.id==='deepseekChan',dog=K.cat.species==='dog';
    const contactAt=(feather || human) ? .96 : .999;
    const cycle=age<1.5?0:age<2.75?1:2;
    const elapsed=age-[0,1.5,2.75][cycle];
    const phase=elapsed/[1.5,1.25,1.45][cycle];
    useAnchor.scale.setScalar(Math.max(.001,size*fade));
    if(swing!==cycle){
      if(!feather && touchedAt!==null)rolled+=strides[swing];
      swing=cycle;touchedAt=null;
    }else if(touchedAt===null && playPose.reach>contactAt && K.cat.art.playPad('R',pad) && pad.distanceTo(contact)<.018){
      // The skeleton is solved after step(). Compare the solved pad with
      // the same frame's target, before advancing a moving feather.
      touchedAt=age;catchCount++;
    }
    guideOffset.lerp(pointer,K.approach(9,dt));
    pointer.multiplyScalar(Math.exp(-dt*1.25));
    const gather=K.smooth(.09,.27,phase)*(1-K.smooth(.29,.43,phase));
    const bat=K.smooth(.21,.43,phase)*(1-K.smooth(.61,.89,phase))*fade;
    playPose.gather=gather*fade;playPose.reach=bat;
    // Load the haunches before the middle bat, then let the ribs spring
    // after the paw. Actual toe contact still owns the toy's recoil.
    const drive=K.smooth(.28,.48,phase)*(1-K.smooth(.5,.78,phase));
    playPose.pounce=cycle===1?(drive-gather)*fade:0;
    const hover=Math.sin(5*age);
    const since=touchedAt===null?0:Math.max(0,age-touchedAt);
    // Shift between planted hocks before the larger bat. Bend on a
    // confirmed touch only, so a quick interruption never fakes a hit.
    playPose.rock=cycle===1?Math.sin((phase-.06)*8*Math.PI)*gather:0;
    playPose.cushion=K.smooth(0,.13,since)*(1-K.smooth(.15,.46,since))*(cycle===1?1:.55)*fade;
    const bounce=K.smooth(0,.25,since)*(1-K.smooth(.73,.99,phase));
    const lift=cycle===1?.18:0;
    if(feather){
      focus.set((human?.49:base.x)+.38+.06*hover+guideOffset.x+.155*bounce,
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
      const ball=useAnchor.children[0],center=ball.children[0];
      // The resting pad follows each keyboard's rear lip. Roll parallel
      // to it, between the lip and the lamp, clear of the hind paw.
      focus.set((human?.906:base.x+.635)+distance,K.keyboard.group.position.y+radius*useAnchor.scale.x/size,
        human?.024:base.z-(dog?.255:.30));
      useAnchor.rotation.set(0,0,0);
      localContact.copy(center.position);
      center.rotation.z=-.42-distance/radius;
      ball.userData.unwind?.(distance/size);
      contact.copy(focus);
      if(human){
        contact.x-=.064+travel*.82;
        contact.y+=radius-.018;
        contact.z+=.028;
      }else{
        // Touch with the toes on the near upper quadrant. Follow the
        // ball briefly, then lift the wrist as it rolls away.
        const release=K.smooth(.045,dog?.258:.196,since);
        contact.x-=.115+travel*.66-.042*release;
        contact.y+=radius-(dog?(active==='yarn'?.022:.024):.027)+release*(dog?.068:.101);
        contact.z+=.132+(dog?.026:-.046)*release;
      }
    }
    lever.copy(localContact).multiplyScalar(useAnchor.scale.x).applyQuaternion(useAnchor.quaternion);
    useAnchor.position.copy(focus).sub(lever);
    if(!feather)useAnchor.children[0].userData.ground(focus.y-K.keyboard.group.position.y);
    swat.lerpVectors(base,contact,bat);
    const arc=human && !feather?Math.min(1,2*(1-bat)):1;
    swat.y+=.14*arc*Math.sin(Math.PI*bat)+.035*gather;
    if(human && !feather)swat.lerp(contact,K.smooth(.84,.995,bat));
    playing=watching=true;
  }
  function clearUse(){
    if(!active)return;
    active='';start=null;playing=watching=solo=false;replace(useAnchor,'');
  }
  function step(t,dt){
    K.cat.stepWear(t,dt);
    pressAnchor.children[0]?.userData.advance(dt);
    if(mailAnchor.children[0]?.userData.advance(dt))setProp('mail',null);
    deskAnchor.children[0]?.userData.advance?.(t,dt);
    if(!active)return;
    if(start===null){
      if(K.cat.lying.amount>.06){useAnchor.visible=false;return;}
      start=t;useAnchor.visible=true;
      K.cat.art.seatedPad('R',base);
    }
    const age=Math.max(0,t-start);
    if(age>4.2){clearUse();return;}
    const fade=K.smooth(0,.24,age)*(1-K.smooth(3.84,4.2,age));
    if(active==='teaser'||active==='yarn'||active==='tennisBall')return chase(age,dt,fade);
    useAnchor.scale.setScalar(Math.max(.001,.39*fade));
    K.cat.art.mouthPosition(focus)||K.cat.head.getWorldPosition(focus);
    focus.y=K.keyboard.group.position.y+.012;focus.z=Math.min(focus.z+.14,.43);
    useAnchor.position.copy(focus);useAnchor.rotation.set(0,-.15,0);
  }
  K.cat.art.onDispose(()=>{
    setProp('press',null);setProp('mail',null);
    shadow?.dispose();shadow=null;
    for(const item of cache.values())DeskConcepts.dispose(item);
    cache.clear();
  });
  K.shopItems={firstBite,tableware,blueServing,model,step,fitWear,outfitAnchor,
    // A quick tap can arrive between the shop acknowledgement and the
    // next animation frame. Project the same selection the hit list uses.
    get hitMeshes(){arrange();return hitMeshes;},
    get press(){return pressAnchor.children[0];},
    get mail(){return mailAnchor.children[0];},
    types(glyphs,language) {
      if(K.cat.art.disposed)return;
      const key=glyphs.length?language+glyphs.join(''):'';
      if(key===pressKey)return;
      pressKey=key;
      setProp('press',key?DeskObjects.typeCase(glyphs,language):null);
    },
    envelope(show) {
      if(K.cat.art.disposed)return;
      if(show && !this.mail)setProp('mail',DeskObjects.envelope());
      if(!show && this.mail)this.mail.userData.open();
    },
    clearUse,guide,get playing(){return !!active && K.cat.art.fullFigure;},
    get catchCount(){return catchCount;},get gaze(){return watching?focus:null;},get swat(){return playing?swat:null;},get playPose(){return playing?playPose:null;},
    wear(id){const next=id==='postal'?'postalBrooch':id||'';if(next!==outfit){outfit=next;replace(outfitAnchor,next);}},
    get lampTarget(){arrange();return (decor==='lamp'||Editions.ids.includes(decor)) && deskAnchor.visible ? deskAnchor.children[0] : null;},
    toggleLamp(){
      const lamp=this.lampTarget;
      if(!lamp)return;
      if(lamp.userData.activate)return lamp.userData.activate();
      const lit=lamp.userData.lit=!lamp.userData.lit;
      for(const name of ['moon','star']){
        const material=lamp.getObjectByName(name).material;
        material.vertexColors=lit;
        material.color.set(lit?'#ffffff':name==='moon'?'#63738f':'#98a6b9');
        material.needsUpdate=true;
      }
    },
    decor(id){const next=['moss','lamp',...Editions.ids].includes(id)?id:'';if(next!==decor){decor=next;replace(deskAnchor,next);}},
    get solo(){return solo;},
    use(id,independent=false){
      if(!['kibble','boneBiscuit','krill','mousse','teaser','yarn','chickenKibble','tennisBall'].includes(id))return;
      playing=watching=false;active=id;solo=independent;start=null;replace(useAnchor,id);
      swing=-1;touchedAt=null;catchCount=rolled=0;
      pointer.setScalar(0);guideOffset.setScalar(0);
      useAnchor.visible=false;
    },
  };
})();
