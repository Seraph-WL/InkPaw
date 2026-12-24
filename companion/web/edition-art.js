// Embossed enamel miniatures. A common local coordinate system (-1..1) lets
// the same shaped metalwork fit the pin, ear cups, tea ware and display stand.
'use strict';
const EditionArt=(()=>{
  const gold='#e5ac52',cream='#fff1ca',ink='#332439',tau=2*Math.PI;
  // Printed trim on the front bevel, authored on the 600 × 120 panel.
  function border(g,id){
    const d=Editions.designs[id];
    g.save();g.lineWidth=5;g.lineCap='round';g.strokeStyle=d.accent;
    const line=path=>g.stroke(new Path2D(path));
    const dot=(x,y,r,color=d.accent)=>{
      g.beginPath();g.fillStyle=color;g.arc(x,y,r,0,tau);g.fill();
    };
    for(let j=0;j<12;j++){
      g.save();g.translate(25+j*50,60);
      if(id==='moon'){
        dot(0,0,j%2?18:11);
        if(j%2)dot(j<6?7:-7,-6,14,d.case);
        else{dot(-13,-18,4,cream);dot(13,18,4,cream);}
      }else if(id==='lantern'){
        for(let k=-1;k<=1;k++){
          g.save();g.translate(k===0?0:-25,k*23);
          line('M-25 10 Q0 -37 25 10 M-13 9 Q0 -14 13 9');g.restore();
        }
      }else if(id==='blossom'){
        g.rotate(j*.8);
        for(let i=0;i<5;i++){g.rotate(tau/5);dot(0,-14,9,d.modifier);}
        dot(0,0,6,cream);
      }else if(id==='postal'){
        g.fillStyle=j%2?cream:d.accent;g.fill(new Path2D('M-24 30L1 -30H24L-1 30Z'));
      }else if(id==='fizz'){
        dot(-10,11,13,cream);dot(-9,10,8,d.modifier);dot(9,-16,9);dot(17,14,5);
      }else if(id==='harvest'){
        g.fill(new Path2D('M0 -32L6 -7L21 0L6 7L0 32L-6 7L-21 0L-6 -7Z'));
      }else if(id==='roast'){
        g.rotate(j%2?.59:-.59);
        g.fillStyle=d.modifier;g.beginPath();g.ellipse(0,0,15,26,0,0,tau);g.fill();
        g.strokeStyle=cream;line('M0 -20 C-14 -3 14 3 0 20');
      }else{
        line('M-25 0Q-12 -32 0 0T25 0');
        dot(0,-26,4,cream);dot(-10,20,7,d.modifier);
      }
      g.restore();
    }
    g.restore();
  }
  // Bake tiny rigid details into one indexed mesh per mount. Only the
  // pieces with actual motion keep independent transforms on the desktop.
  function bake(root,moving){
    const xyz=[],rgb=[],indices=[],v=new THREE.Vector3(),matrix=new THREE.Matrix4();
    root.updateMatrixWorld(true);
    const inverse=root.matrixWorld.clone().invert();
    const parts=[];
    root.traverse(m=>{if(m.isMesh)parts.push(m);});
    for(const part of parts){
      if(moving.has(part)||moving.has(part.parent))continue;
      const {index,attributes}=part.geometry,color=part.material.color,offset=xyz.length/3;
      matrix.multiplyMatrices(inverse,part.matrixWorld);
      for(let i=0;i<attributes.position.count;i++){
        v.fromBufferAttribute(attributes.position,i).applyMatrix4(matrix);
        xyz.push(v.x,v.y,v.z);rgb.push(color.r,color.g,color.b);
      }
      for(let i=0;i<(index?.count??attributes.position.count);i++)indices.push(offset+(index?index.getX(i):i));
      part.parent.remove(part);part.geometry.dispose();
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));geo.setIndex(indices);
    root.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true})));
  }
  function enamel(parent,id,r,x,y,z,mode){
    const d=Editions.designs[id],g=new THREE.Group();
    parent.add(g);g.name='enamel-'+id;g.scale.setScalar(r);g.position.set(x,y,z);
    const colors=new Map();
    function part(geo,c,x,y,z,p=g){
      if(!colors.has(c))colors.set(c,new THREE.MeshBasicMaterial({color:c}));
      const m=new THREE.Mesh(geo,colors.get(c));p.add(m);m.position.set(x,y,z);return m;
    }
    function oval(c,x,y,z,w,h,depth=.06,a=0,p){
      const m=part(new THREE.SphereGeometry(1,18,12),c,x,y,z,p);
      m.scale.set(w,h,depth);m.rotation.z=a;return m;
    }
    function face(c,pts,z){
      const shape=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x,y)));
      return part(new THREE.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:false}),c,0,0,z);
    }
    function cord(c,pts,z,r=.025){
      const path=new THREE.CatmullRomCurve3(pts.map(([x,y])=>new THREE.Vector3(x,y,z)));
      return part(new THREE.TubeGeometry(path,16,r,6,false),c,0,0,0);
    }
    const lamp=mode==='decor', pin=mode==='pin';
    const petals=[],moving=new Set();
    function flower(x,y,size,c,n=5){
      for(let j=0;j<n;j++){
        const a=j*tau/n;
        petals.push(oval(c,x+.52*size*Math.sin(a),y+.52*size*Math.cos(a),.26,.31*size,.52*size,.075,-a));
      }
      oval(gold,x,y,.34,size*.26,size*.26);
    }
    const base=d.case,accent=d.accent;
    const floating=lamp&&['lantern','blossom','harvest','roast','lagoon'].includes(id);
    if(!floating&&!pin){
      oval(gold,0,0,-.04,1,1,.16);
      oval(base,0,0,.026,.93,.93,.115);
    }
    let move=()=>{};
    if(id==='moon'){
      oval(gold,0,0,.102,.86,.86,.064);
      oval('#ffdf88',0,.02,.143,.79,.79);
      const cat=new THREE.Group();g.add(cat);
      oval(base,.1,-.38,.23,.24,.31,.07,-.21,cat);
      oval(base,.09,-.032,.23,.24,.189,.09,0,cat);
      for(const s of [-1,1])oval(base,.09+s*.144,.082,.23,.073,.157,.07,-s*.42,cat);
      cat.add(cord(base,[[.11,-.58],[.47,-.58],[.54,-.42],[.46,-.39]],.248,.054));
      cord(base,[[-.8,-.25],[-.3,-.59],[.28,-.65],[.74,-.34]],.237,.061);
      flower(-.57,.3,.32,'#ff9236',4);flower(-.36,.63,.24,cream,4);
      oval('#6da196',-.74,.66,.23,.105,.265,.062,.78);
      if(lamp){moving.add(cat);move=(_,lit)=>{cat.visible=lit;};}
    }else if(id==='lantern'){
      const fin=new THREE.Group();g.add(fin);fin.position.x=.35;
      for(const sign of [-1,1]){
        oval(gold,.34,.24*sign,.08,.55,.215,.108,.74*sign,fin);
        oval('#ff6334',.325,.24*sign,.136,.50,.16,.092,.74*sign,fin);
        oval('#ffb343',-.04,.42*sign,.015,.29,.21,.077,.62*sign);
      }
      oval(gold,-.22,0,.04,.72,.536,.156);
      oval('#f24830',-.22,0,.11,.672,.482,.144);
      for(let i=0;i<3;i++)cord('#ffbc57',[[.04,.35-i*.23],[.181,.244-i*.23],[.048,.13-i*.23]],.262,.031);
      oval(cream,-.55,.068,.26,.167,.17);
      oval(ink,-.596,.084,.322,.093,.107);oval(cream,-.623,.133,.375,.031,.031);
      oval('#ffbc6c',-.198,-.196,.266,.195,.09,.056,-.48);
      moving.add(fin);
      move=(t,lit)=>fin.rotation.z=lit?.23*Math.sin(t*5):0;
    }else if(id==='blossom'){
      for(const s of [-1,1])oval('#71b99f',s*.58,-.37,.14,.23,.51,.085,-s*.92);
      flower(-.12,.12,.81,'#ff93ad');flower(.546,-.294,.39,'#ffe6e6');
      for(let i=0;i<5;i++)oval(cream,-.12+.28*Math.sin(i*tau/5),.12+.28*Math.cos(i*tau/5),.325,.045,.047);
      move=(t,lit)=>{for(const petal of petals)petal.rotation.x=lit?.48*Math.sin(t*8+petal.position.x*3):0;};
    }else if(id==='postal'){
      if(!pin){
        face('#77baa4',[[-.67,-.36],[-.32,.71],[.04,-.36]],.16);
        face(cream,[[-.51,.17],[-.32,.71],[-.14,.17],[-.31,.26]],.21);
        oval('#fffbef',0,-.53,.161,.699,.169);
      }
      const w=pin?.86:.51,h=w*.65,cx=pin?0:.19,cy=pin?0:-.138;
      if(pin){
        // Give the letter a folded edge and a fastening against the fur.
        part(new THREE.BoxGeometry(1.68,1.08,.10),'#8c302d',0,0,.204);
        part(new THREE.BoxGeometry(.84,.27,.21),gold,0,0,.052);
      }
      face('#bb3a36',[[cx-w,cy+h],[cx+w,cy+h],[cx+w,cy-h],[cx-w,cy-h]],.253);
      face(cream,[[cx-w*.91,cy+h*.89],[cx+w*.91,cy+h*.89],[cx,cy-h*.28]],.309);
      oval(gold,cx,cy,.368,w*.18,w*.18);
      if(lamp){
        const snow=Array.from({length:16},(_,i)=>oval(cream,.741*Math.sin(i*3.54),.46,.41,.042,.042));
        snow.forEach(m=>moving.add(m));
        move=(t,lit,age)=>snow.forEach((flake,i)=>{
          const span=Math.sqrt(.78-flake.position.x**2);
          flake.position.y=span*(1-2*((i*.427+Math.min(5,age)*(.25+i*.013))%1));
        });
      }
    }else if(id==='fizz'){
      oval('#fff4bd',-.06,.03,.125,.756,.756,.095);
      oval('#ffc634',-.06,.03,.18,.64,.64);
      for(let j=0;j<8;j++)cord(cream,[[-.06,.03],[-.06+.65*Math.sin(j*tau/8),.03+.65*Math.cos(j*tau/8)]],.243,.029);
      oval('#7bd485',.45,.53,.269,.158,.397,.067,-.92);
      const bubbles=[.58,.77,.61].map((x,i)=>oval('#d8ffff',x,-.49+.21*i,.26,.115-i*.018,.115-i*.018));
      bubbles.forEach(m=>moving.add(m));
      move=(t,lit)=>bubbles.forEach((b,i)=>b.position.y=-.49+.21*i+(lit?.1*Math.sin(t*4+i):0));
    }else if(id==='harvest'){
      oval('#95b278',.075,.602,.01,.104,.282,.099,-.49);
      for(const s of [-1,1,0])oval(s?'#ef6924':'#ff9536',.42*s,-.095,s?.09:.19,.465,.659,.155,-s*.212);
      for(const x of [-.35,.35])face(ink,[[x-.145,-.079],[x,.174],[x+.145,-.079]],.36);
      cord(ink,[[-.42,-.244],[-.211,-.406],[0,-.304],[.204,-.406],[.42,-.244]],.367,.058);
    }else if(id==='roast'){
      oval(gold,.478,-.05,.067,.381,.349);oval(base,.478,-.05,.124,.265,.219);
      oval('#efbf7d',0,-.541,.086,.869,.121);
      oval('#f8dbac',-.116,-.109,.19,.605,.48,.125);
      oval('#79422e',-.116,.212,.315,.585,.14);
      oval(cream,-.116,.215,.370,.331,.072);
      for(const x of [-.285,.02])cord(cream,[[x,.431],[x+.087,.636],[x,.84]],.181,.042);
      oval('#92522e',-.12,-.18,.313,.14,.204,.059,-.64);
      cord(gold,[[-.206,-.302],[-.08,-.17],[-.029,-.043]],.371,.022);
    }else{
      for(let j=-2;j<=2;j++){
        const x=j*.225;
        petals.push(cord(j%2?'#ffafce':'#82f7e3',[[x,.07],[x+.077,-.255],[x,-.446],[x+.05,-.82+j*j*.083]],.153,.044));
      }
      oval('#52dacc',0,.229,.15,.77,.596,.172);
      oval('#b7fff2',0,.039,.258,.781,.175);
      oval(cream,-.291,.526,.31,.16,.073,.03,.56);
      for(const x of [-.274,.274])oval(base,x,.232,.36,.057,.084);
      move=(t,lit)=>petals.forEach((m,i)=>m.rotation.z=lit?.14*Math.sin(t*3+i*.65):0);
    }
    if(lamp||mode==='phones'||(pin&&id==='lantern')){
      for(const petal of petals)moving.add(petal);
      g.userData.move=move;
    }else moving.clear();
    bake(g,moving);
    return g;
  }
  function charm(id){
    const group=new THREE.Group(),d=Editions.designs[id];
    const pin=enamel(group,id,.14,0,0,.051,'pin');
    const drop=new THREE.Group();group.add(drop);drop.position.set(-.069,-.037,.04);
    if(id==='postal'){
      group.userData.back=pin.position.z+.253*pin.scale.z;
      drop.position.z=group.userData.back-.005;
    }
    function bead(c,y,r,h){
      const m=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),K.flat(c));m.scale.set(r,h,r);m.position.y=y;drop.add(m);
    }
    bead(gold,-.066,.006,.073);bead(d.accent,-.131,.025,.026);bead(gold,-.169,.013,.014);
    if(id==='lantern')bead('#ff5e35',-.214,.026,.049);
    group.userData.swing=(t,turn,lift=0)=>{
      // The chain passes in front of the temple arm, leaving the enamel
      // pin seated on the hair. The little weight can still swing freely.
      drop.rotation.x=-.67*lift;
      drop.rotation.z=Math.sin(t*4)*.086-turn*.61;
      pin.userData.move?.(t,true);
    };
    return group;
  }
  // A small translucent disc inside the silhouette's picking bounds. The
  // lamp glow must never intercept a click meant for the animal or its cup.
  function halo(parent,d){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
    const ctx=canvas.getContext('2d'),glow=ctx.createRadialGradient(48,48,0,48,48,48);
    glow.addColorStop(0,cream);glow.addColorStop(.57,d.accent+'99');glow.addColorStop(1,d.accent+'00');
    ctx.fillStyle=glow;ctx.fillRect(0,0,96,96);
    const light=new THREE.Mesh(new THREE.PlaneGeometry(1.01,1.01),
      new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.58}));
    light.position.set(0,.609,-.105);light.rotation.x=-.18;
    light.raycast=()=>{};parent.add(light);return light;
  }
  function stand(g,id){
    const d=Editions.designs[id];
    function post(color,y,r,h,bottom=r){
      const m=new THREE.Mesh(new THREE.CylinderGeometry(r,bottom,h,32),K.flat(color));m.position.y=y;g.add(m);return m;
    }
    post(d.case,.051,.327,.102,.364);post(gold,.12,.305,.04,.338);post(d.case,.156,.26,.04,.303);
    post(gold,.287,.041,.244);post(d.accent,.229,.078,.094,.093);
    const seal=new THREE.Mesh(new THREE.BoxGeometry(.107,.092,.012),K.flat(gold));
    seal.position.set(0,.059,.347);seal.rotation.x=-.3;g.add(seal);
    for(const [x,y,r] of [[0,-.01,.021],[-.03,.009,.009],[0,.023,.01],[.03,.009,.009]]){
      const dot=new THREE.Mesh(new THREE.CircleGeometry(r,10),K.flat(d.case));
      dot.position.set(x,y,.008);seal.add(dot);
    }
    bake(g,new Set());
    const icon=enamel(g,id,.369,0,.609,0,'decor');
    icon.rotation.x=-.18;
    if(id==='postal'){
      const glass=new THREE.Mesh(new THREE.SphereGeometry(.401,32,24),new THREE.MeshBasicMaterial({color:'#ddffff',transparent:true,opacity:.14,depthWrite:false}));
      glass.position.y=.609;g.add(glass);
    }
    const glow=id==='postal'?null:halo(g,d);
    const tint=new Map();icon.traverse(m=>{if(m.material)tint.set(m.material,m.material.color.clone());});
    const night=()=>{const hour=new Date().getHours();return hour>=18||hour<6;};
    let automatic=id==='moon',age=6,check=0;
    function light(on){
      g.userData.lit=on;
      if(glow)glow.visible=on;
      for(const [mat,color] of tint)mat.color.copy(color).multiplyScalar(on?1:.54);
      icon.userData.move(0,on,age);
    }
    light(!automatic||night());
    g.userData.activate=()=>{automatic=false;age=0;light(id==='postal'||!g.userData.lit);};
    g.userData.advance=(t,dt)=>{
      if(automatic&&t>=check){check=t+30;light(night());}
      if(id==='postal'&&age>=5)return;
      age+=dt;icon.userData.move(t,g.userData.lit,age);
      if(id==='postal')icon.rotation.z=Math.sin(age*11)*.19*Math.exp(-age*2);
      if(id==='lagoon'||id==='lantern')icon.position.y=.609+(g.userData.lit?.031*Math.sin(t*2):0);
    };
  }
  return {border,enamel,charm,stand};
})();
